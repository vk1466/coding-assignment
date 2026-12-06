import { describe, expect, it, vi } from "vitest";

import { acceptTeamsUpload } from "@/features/teams/accept-teams-upload";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "@/features/teams/types";

const NOW = new Date("2026-12-05T20:00:00.000Z");

const conversation: TeamsConversationTarget = {
  serviceUrl: "https://smba.trafficmanager.net/teams/",
  conversationId: "a:personal",
  tenantId: "tenant-1",
  botId: "28:bot",
};

class MemoryLinks implements TeamsConversationRepository {
  row: TeamsConversationLink | null = null;

  findByConversationId(): Promise<TeamsConversationLink | null> {
    return Promise.resolve(this.row);
  }

  link(link: TeamsConversationLink): Promise<void> {
    this.row = link;
    return Promise.resolve();
  }

  unlink(): Promise<boolean> {
    const had = this.row !== null;
    this.row = null;
    return Promise.resolve(had);
  }
}

function userError(message: string): Error {
  const error = new Error(message);
  error.name = "SpreadsheetUserError";
  return error;
}

const csvFile = {
  name: "sales.csv",
  contentType: "text/csv",
  downloadUrl: "https://files.example/sales.csv",
};

describe("acceptTeamsUpload", () => {
  it("maps a personal csv attachment onto the upload service", async () => {
    const teamsConversations = new MemoryLinks();
    const existing: TeamsConversationLink = {
      ...conversation,
      workspaceId: "workspace-1",
      linkedAt: NOW,
    };
    teamsConversations.row = existing;
    const bytes = new TextEncoder().encode("region,amount\nNorth,10\n");
    const download = vi.fn(() => Promise.resolve(bytes));
    const upload = vi.fn(() =>
      Promise.resolve({
        fileName: "sales.csv",
        sheets: [{ sheetName: "sales", rowCount: 1, columnCount: 2 }],
      }),
    );

    const text = await acceptTeamsUpload({
      scope: "personal",
      files: [csvFile],
      existing,
      conversation,
      teamsConversations,
      createWorkspace: () => Promise.reject(new Error("should not create")),
      download,
      upload,
      now: NOW,
    });

    expect(download).toHaveBeenCalledWith({
      downloadUrl: "https://files.example/sales.csv",
    });
    expect(upload).toHaveBeenCalledWith({
      workspaceId: "workspace-1",
      fileName: "sales.csv",
      bytes,
      contentType: "text/csv",
    });
    expect(text).toContain("Uploaded sales.csv.");
    expect(text).toContain("sales: 1 rows, 2 columns");
    expect(teamsConversations.row).toBe(existing);
  });

  it("creates a workspace when the chat is not linked, then uploads", async () => {
    const teamsConversations = new MemoryLinks();
    const createWorkspace = vi.fn(() =>
      Promise.resolve({ id: "created-workspace" }),
    );
    const upload = vi.fn(() =>
      Promise.resolve({
        fileName: "sales.csv",
        sheets: [{ sheetName: "sales", rowCount: 4, columnCount: 3 }],
      }),
    );

    const text = await acceptTeamsUpload({
      scope: "personal",
      files: [csvFile],
      existing: null,
      conversation,
      teamsConversations,
      createWorkspace,
      download: () => Promise.resolve(new Uint8Array([1])),
      upload,
      now: NOW,
    });

    expect(createWorkspace).toHaveBeenCalledOnce();
    expect(teamsConversations.row).toMatchObject({
      ...conversation,
      workspaceId: "created-workspace",
      linkedAt: NOW,
    });
    expect(upload).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: "created-workspace" }),
    );
    expect(text).toContain("Created a workspace.");
    expect(text).toContain("Workspace id: created-workspace");
    expect(text).toContain("/w/created-workspace");
    expect(text).toContain("sales: 4 rows, 3 columns");
  });

  it("returns the upload service error and skips non-csv and group files", async () => {
    const teamsConversations = new MemoryLinks();
    const download = vi.fn(() => Promise.resolve(new Uint8Array([1])));
    const upload = vi.fn(() =>
      Promise.reject(userError("Sheet has 51 columns; max is 50")),
    );
    const linked: TeamsConversationLink = {
      ...conversation,
      workspaceId: "workspace-1",
      linkedAt: NOW,
    };

    const rejected = await acceptTeamsUpload({
      scope: "personal",
      files: [csvFile],
      existing: linked,
      conversation,
      teamsConversations,
      createWorkspace: () => Promise.reject(new Error("should not create")),
      download,
      upload,
      now: NOW,
    });
    expect(rejected).toBe("Sheet has 51 columns; max is 50");

    const other = await acceptTeamsUpload({
      scope: "personal",
      files: [
        {
          name: "notes.txt",
          contentType: "text/plain",
          downloadUrl: "https://files.example/notes.txt",
        },
      ],
      existing: linked,
      conversation,
      teamsConversations,
      createWorkspace: () => Promise.reject(new Error("should not create")),
      download,
      upload,
      now: NOW,
    });
    expect(other).toContain(".csv");
    expect(download).toHaveBeenCalledOnce();

    const group = await acceptTeamsUpload({
      scope: "group",
      files: [csvFile],
      existing: linked,
      conversation,
      teamsConversations,
      createWorkspace: () => Promise.reject(new Error("should not create")),
      download,
      upload,
      now: NOW,
    });
    expect(group).toContain("1:1 chat");
    expect(group).toContain("/w/workspace-1");
    expect(upload).toHaveBeenCalledOnce();
  });

  it("does not create a workspace when the download reports a limit error", async () => {
    const teamsConversations = new MemoryLinks();
    const createWorkspace = vi.fn(() =>
      Promise.resolve({ id: "should-not-exist" }),
    );
    const text = await acceptTeamsUpload({
      scope: "personal",
      files: [csvFile],
      existing: null,
      conversation,
      teamsConversations,
      createWorkspace,
      download: () => Promise.reject(userError("File is 5 MB; max is 4 MB")),
      upload: () => Promise.reject(new Error("upload should not run")),
      now: NOW,
    });
    expect(text).toBe("File is 5 MB; max is 4 MB");
    expect(createWorkspace).not.toHaveBeenCalled();
    expect(teamsConversations.row).toBeNull();
  });
});
