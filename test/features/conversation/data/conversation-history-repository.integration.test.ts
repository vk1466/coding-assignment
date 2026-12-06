import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { DrizzleConversationHistoryRepository } from "@/features/conversation/data/conversation-history-repository";
import { CONVERSATION_HISTORY_LIMIT } from "@/features/conversation/limits";

const hasDatabase = Boolean(process.env.DATABASE_URL);
const conversationId = `conv-history-${crypto.randomUUID()}`;

describe.skipIf(!hasDatabase)("Drizzle conversation history", () => {
  const history = new DrizzleConversationHistoryRepository();

  afterAll(async () => {
    const { conversationMessages, getDb } = await import("@/lib/clients/neon");
    const { eq } = await import("drizzle-orm");
    await getDb()
      .delete(conversationMessages)
      .where(eq(conversationMessages.conversationId, conversationId));
    await getDb()
      .delete(conversationMessages)
      .where(eq(conversationMessages.conversationId, "conv-history-trim-test"));
  });

  it("stores turns oldest first and trims to the limit", async () => {
    const total = CONVERSATION_HISTORY_LIMIT + 3;
    for (let index = 0; index < total; index += 1) {
      await history.append({
        channel: "teams",
        conversationId,
        role: index % 2 === 0 ? "user" : "assistant",
        content: `row ${String(index)}`,
        createdAt: new Date(Date.UTC(2026, 11, 5, 20, index, 0)),
      });
    }

    const recent = await history.listRecent("teams", conversationId);
    expect(recent).toHaveLength(CONVERSATION_HISTORY_LIMIT);
    expect(recent[0]?.content).toBe("row 3");
    expect(recent.at(-1)?.content).toBe(`row ${String(total - 1)}`);
    const times = recent.map((message) => message.createdAt.getTime());
    expect(times).toEqual([...times].sort((left, right) => left - right));
  }, 60_000);
});
