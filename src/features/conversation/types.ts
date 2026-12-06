export type ConversationRole = "user" | "assistant";

export interface ConversationMessage {
  id: string;
  channel: string;
  conversationId: string;
  role: ConversationRole;
  content: string;
  createdAt: Date;
}

export interface AppendConversationMessage {
  channel: string;
  conversationId: string;
  role: ConversationRole;
  content: string;
  /** Tests pin the clock. Production uses the current time. */
  createdAt?: Date;
}

/**
 * Last turns of one channel conversation. Callers depend on this interface.
 * The Drizzle implementation is wired in the feature factory.
 */
export interface ConversationHistoryRepository {
  /** Oldest first. At most the retained limit. */
  listRecent(
    channel: string,
    conversationId: string,
  ): Promise<ConversationMessage[]>;
  /** Inserts one message and drops anything older than the retained limit. */
  append(message: AppendConversationMessage): Promise<void>;
}
