import { and, desc, eq, inArray } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";

import { conversationMessages, getDb } from "@/lib/clients/neon";

import { CONVERSATION_HISTORY_LIMIT } from "../limits";
import { storedConversationContent } from "../stored-content";
import type {
  AppendConversationMessage,
  ConversationHistoryRepository,
  ConversationMessage,
  ConversationRole,
} from "../types";

const RowSchema = z.object({
  id: z.string().min(1),
  channel: z.string().min(1),
  conversationId: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  content: z.string(),
  createdAt: z.date(),
});

function toMessage(row: unknown): ConversationMessage {
  const parsed = RowSchema.safeParse(row);
  if (!parsed.success) {
    throw new Error("Stored conversation message is invalid.");
  }
  return parsed.data;
}

export class DrizzleConversationHistoryRepository implements ConversationHistoryRepository {
  async listRecent(
    channel: string,
    conversationId: string,
  ): Promise<ConversationMessage[]> {
    const rows = await getDb()
      .select()
      .from(conversationMessages)
      .where(
        and(
          eq(conversationMessages.channel, channel),
          eq(conversationMessages.conversationId, conversationId),
        ),
      )
      .orderBy(
        desc(conversationMessages.createdAt),
        desc(conversationMessages.id),
      )
      .limit(CONVERSATION_HISTORY_LIMIT);
    return rows.reverse().map((row) => toMessage(row));
  }

  async append(message: AppendConversationMessage): Promise<void> {
    const content = storedConversationContent(message.content);
    const row = {
      id: nanoid(),
      channel: message.channel,
      conversationId: message.conversationId,
      role: message.role satisfies ConversationRole,
      content,
      createdAt: message.createdAt ?? new Date(),
    };
    const db = getDb();
    await db.transaction(async (tx) => {
      await tx.insert(conversationMessages).values(row);
      const existing = await tx
        .select({ id: conversationMessages.id })
        .from(conversationMessages)
        .where(
          and(
            eq(conversationMessages.channel, message.channel),
            eq(conversationMessages.conversationId, message.conversationId),
          ),
        )
        .orderBy(
          desc(conversationMessages.createdAt),
          desc(conversationMessages.id),
        );
      const extra = existing
        .slice(CONVERSATION_HISTORY_LIMIT)
        .map((item) => item.id);
      if (extra.length === 0) return;
      await tx
        .delete(conversationMessages)
        .where(inArray(conversationMessages.id, extra));
    });
  }
}
