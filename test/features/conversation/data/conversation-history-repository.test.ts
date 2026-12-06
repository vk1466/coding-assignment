import { describe, expect, it } from "vitest";

import { MemoryConversationHistoryRepository } from "@/features/conversation/data/memory-conversation-history-repository";
import { CONVERSATION_HISTORY_LIMIT } from "@/features/conversation/limits";

function at(minute: number): Date {
  return new Date(Date.UTC(2026, 11, 5, 20, minute, 0));
}

describe("conversation history repository", () => {
  it("returns messages oldest first and drops anything past the limit", async () => {
    const history = new MemoryConversationHistoryRepository();
    const total = CONVERSATION_HISTORY_LIMIT + 5;
    for (let index = 0; index < total; index += 1) {
      await history.append({
        channel: "teams",
        conversationId: "conv-1",
        role: index % 2 === 0 ? "user" : "assistant",
        content: `message ${String(index)}`,
        createdAt: at(index),
      });
    }

    const recent = await history.listRecent("teams", "conv-1");
    expect(recent).toHaveLength(CONVERSATION_HISTORY_LIMIT);
    expect(recent[0]?.content).toBe("message 5");
    expect(recent.at(-1)?.content).toBe(`message ${String(total - 1)}`);
    expect(recent.map((message) => message.createdAt.getTime())).toEqual(
      [...recent]
        .map((message) => message.createdAt.getTime())
        .sort((left, right) => left - right),
    );
    expect(history.messages).toHaveLength(CONVERSATION_HISTORY_LIMIT);
  });

  it("does not trim a different channel or conversation", async () => {
    const history = new MemoryConversationHistoryRepository();
    await history.append({
      channel: "web",
      conversationId: "conv-1",
      role: "user",
      content: "web stays",
      createdAt: at(0),
    });
    await history.append({
      channel: "teams",
      conversationId: "other",
      role: "user",
      content: "other stays",
      createdAt: at(1),
    });
    for (let index = 0; index < CONVERSATION_HISTORY_LIMIT; index += 1) {
      await history.append({
        channel: "teams",
        conversationId: "conv-1",
        role: "user",
        content: `kept ${String(index)}`,
        createdAt: at(index + 2),
      });
    }

    expect(
      (await history.listRecent("web", "conv-1")).map((m) => m.content),
    ).toEqual(["web stays"]);
    expect(
      (await history.listRecent("teams", "other")).map((m) => m.content),
    ).toEqual(["other stays"]);
    expect(await history.listRecent("teams", "conv-1")).toHaveLength(
      CONVERSATION_HISTORY_LIMIT,
    );
  });
});
