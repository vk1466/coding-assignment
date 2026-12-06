import { nanoid } from "nanoid";

import { retainRecentMessages } from "../retain-recent";
import { storedConversationContent } from "../stored-content";
import type {
  AppendConversationMessage,
  ConversationHistoryRepository,
  ConversationMessage,
} from "../types";

/** In-memory stand-in. Trim and order match the Drizzle repository. */
export class MemoryConversationHistoryRepository implements ConversationHistoryRepository {
  readonly messages: ConversationMessage[] = [];

  listRecent(
    channel: string,
    conversationId: string,
  ): Promise<ConversationMessage[]> {
    return Promise.resolve(
      retainRecentMessages(this.thread(channel, conversationId)),
    );
  }

  append(message: AppendConversationMessage): Promise<void> {
    this.messages.push({
      id: nanoid(),
      channel: message.channel,
      conversationId: message.conversationId,
      role: message.role,
      content: storedConversationContent(message.content),
      createdAt: message.createdAt ?? new Date(),
    });
    const kept = new Set(
      retainRecentMessages(
        this.thread(message.channel, message.conversationId),
      ).map((item) => item.id),
    );
    for (let index = this.messages.length - 1; index >= 0; index -= 1) {
      const item = this.messages[index];
      if (!item) continue;
      if (
        item.channel === message.channel &&
        item.conversationId === message.conversationId &&
        !kept.has(item.id)
      ) {
        this.messages.splice(index, 1);
      }
    }
    return Promise.resolve();
  }

  private thread(
    channel: string,
    conversationId: string,
  ): ConversationMessage[] {
    return this.messages.filter(
      (item) =>
        item.channel === channel && item.conversationId === conversationId,
    );
  }
}
