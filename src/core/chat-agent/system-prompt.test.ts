import { describe, expect, it } from "vitest";

import { buildSystemPrompt } from "./system-prompt";

describe("buildSystemPrompt", () => {
  it("includes the current time, timezone, and scheduling instructions", () => {
    const prompt = buildSystemPrompt(
      {
        requestId: "req-1",
        channel: "web",
        workspaceId: "ws-1",
        timeZone: "America/Los_Angeles",
      },
      new Date("2026-12-05T20:00:00.000Z"),
    );
    expect(prompt).toContain("America/Los_Angeles");
    expect(prompt).toContain("2026-12-05T20:00:00.000Z");
    expect(prompt).toContain("scheduleMessage");
    expect(prompt).toContain("one-time");
  });

  it("tells a scheduled run not to schedule another message", () => {
    const prompt = buildSystemPrompt({
      requestId: "req-2",
      channel: "web",
      workspaceId: "ws-1",
      timeZone: "UTC",
      source: "schedule",
    });
    expect(prompt).toContain("Do not schedule another message");
  });
});
