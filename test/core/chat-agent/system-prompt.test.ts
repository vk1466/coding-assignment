import { describe, expect, it } from "vitest";

import { buildSystemPrompt } from "@/core/chat-agent/system-prompt";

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
    expect(prompt).toContain("Request id: req-1");
  });

  it("states unsupported work, honesty, and cross-sheet queries", () => {
    const prompt = buildSystemPrompt(
      {
        requestId: "req-honesty",
        channel: "web",
        workspaceId: "ws-1",
        timeZone: "UTC",
      },
      new Date("2026-12-05T20:00:00.000Z"),
    );

    expect(prompt).toContain("cannot do that yet");
    expect(prompt).toContain("recurring schedules");
    expect(prompt).toContain("one-time message");
    expect(prompt).toContain("workspace inbox");
    expect(prompt).toContain(
      "Do not claim a message was sent to Microsoft Teams",
    );
    expect(prompt).toContain("writing spreadsheet data");
    expect(prompt).toContain("CSV");
    expect(prompt).toContain("XLSX");
    expect(prompt).toContain("keyword matching");
    expect(prompt).toContain("Meaning-based search is not");
    expect(prompt).toContain("internet or real-time data");
    expect(prompt).toContain("outside this workspace's sheets");
    expect(prompt).toContain("Check the data before you ask");
    expect(prompt).toContain("distinct values");
    expect(prompt).toContain("No column marks merchants as local");
    expect(prompt).toContain("at most one clarifying question");
    expect(prompt).toContain("lettered");
    expect(prompt).toContain('"option B"');
    expect(prompt).toContain("Do not ask the user to paste the options again");
    expect(prompt).toContain("only groceries");
    expect(prompt).toContain("After you answer, stop");
    expect(prompt).toContain("tomorrow morning");
    expect(prompt).toContain('"best"');
    expect(prompt).toContain("state that assumption in one line");
    expect(prompt).toContain("returns no rows");
    expect(prompt).toContain("sheets do not include it");
    expect(prompt).toContain("Do not assume a margin");
    expect(prompt).toContain("first 200 rows");
    expect(prompt).toContain("Never invent or estimate");
    expect(prompt).toContain("forecasting is not supported");
    expect(prompt).toContain("historical average or trend");
    expect(prompt).toContain("not a prediction");
    expect(prompt).toContain("Do not offer a partial version");
    expect(prompt).toContain("shorter essay");
    expect(prompt).toContain("Never stop after announcing a tool call");
    expect(prompt).toContain("try once more");
    expect(prompt).toContain("order_id");
    expect(prompt).toContain('not "Order ID"');
    expect(prompt).toContain("column name didn't match");
    expect(prompt).toContain("Request id: req-honesty");
    expect(prompt).toContain("JOIN or UNION");
    expect(prompt).toContain(
      "Do not ask the user to confirm a read-only query",
    );
    expect(prompt).toContain("Do not ask them to confirm first");
    expect(prompt).toContain(
      "Never call system or version functions, and never mention tools, SQL, queries, rejected attempts, internal table names or errors in the answer. Refer to data by sheet and column header names.",
    );
    expect(prompt).not.toContain("select version()");
    expect(prompt).not.toContain("denylist");
    expect(prompt).not.toContain("Tell the user it was refused");
  });

  it("tells a Teams reply that schedules come back to the conversation", () => {
    const prompt = buildSystemPrompt({
      requestId: "req-teams",
      channel: "teams",
      workspaceId: "ws-1",
    });
    expect(prompt).toContain("This reply is in Microsoft Teams");
    expect(prompt).toContain("delivered back to this conversation");
    expect(prompt).toContain("CSV sent in a personal chat");
    expect(prompt).toContain("Group chats and channels upload on the website");
    expect(prompt).toContain("new starts a fresh workspace");
    expect(prompt).toContain("open followed by a share link");
    expect(prompt).toContain("files lists the sheets");
    expect(prompt).toContain("Do not say you cannot create a workspace");
    expect(prompt).not.toContain("File uploads are not accepted");
    expect(prompt).not.toContain("workspace inbox");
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
