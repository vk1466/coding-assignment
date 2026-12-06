import { afterEach, describe, expect, it, vi } from "vitest";

import {
  downloadTeamsFile,
  teamsChatScope,
  TeamsFileDownloadError,
  TeamsFileTooLargeError,
  teamsInboundFiles,
} from "@/lib/clients/teams/teams-files";

const FILE_DOWNLOAD = "application/vnd.microsoft.teams.file.download.info";

describe("teams file adapter", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("reads a personal file.download.info attachment and ignores cards", () => {
    const files = teamsInboundFiles({
      attachments: [
        {
          contentType: "application/vnd.microsoft.card.adaptive",
          content: { type: "AdaptiveCard" },
        },
        {
          contentType: FILE_DOWNLOAD,
          name: "folder/sales.csv",
          content: {
            downloadUrl: "https://files.example/sales.csv",
            fileType: "csv",
          },
        },
      ],
    });
    expect(files).toEqual([
      {
        name: "sales.csv",
        contentType: "text/csv",
        downloadUrl: "https://files.example/sales.csv",
      },
    ]);
  });

  it("treats channels and 19: conversations as group chats", () => {
    expect(
      teamsChatScope("nope", {
        conversation: { conversationType: "personal" },
      }),
    ).toBe("personal");
    expect(
      teamsChatScope("nope", { conversation: { conversationType: "channel" } }),
    ).toBe("group");
    expect(
      teamsChatScope("nope", { conversation: { id: "19:abc@thread.tacv2" } }),
    ).toBe("group");
    expect(
      teamsChatScope("nope", { conversation: { id: "a:1personal" } }),
    ).toBe("personal");
  });

  it("stops a download once the body passes the byte cap", async () => {
    const chunk = new Uint8Array(8);
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        controller.enqueue(chunk);
        controller.enqueue(chunk);
        controller.close();
      },
    });
    const fetchMock = vi.fn(() => Promise.resolve(new Response(stream)));
    vi.stubGlobal("fetch", fetchMock);

    await expect(
      downloadTeamsFile({
        downloadUrl: "https://files.example/sales.csv",
        maxBytes: 10,
      }),
    ).rejects.toBeInstanceOf(TeamsFileTooLargeError);
    expect(fetchMock).toHaveBeenCalledOnce();
  });

  it("refuses a download url that is not public https", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    await expect(
      downloadTeamsFile({
        downloadUrl: "https://127.0.0.1/sales.csv",
        maxBytes: 100,
      }),
    ).rejects.toBeInstanceOf(TeamsFileDownloadError);
    await expect(
      downloadTeamsFile({
        downloadUrl: "http://files.example/sales.csv",
        maxBytes: 100,
      }),
    ).rejects.toBeInstanceOf(TeamsFileDownloadError);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
