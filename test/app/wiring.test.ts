import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/clients/neon", () => ({}));

import { createRegisteredChatTools } from "@/core/chat-agent";

describe("app wiring", () => {
  it("registers the spreadsheet and scheduler chat tools", async () => {
    await import("@/app/wiring");
    const tools = createRegisteredChatTools({
      requestId: "r",
      channel: "web",
      workspaceId: "ws",
    });
    expect(Object.keys(tools)).toEqual(
      expect.arrayContaining(["listSheets", "querySheets", "scheduleMessage"]),
    );
  });
});
