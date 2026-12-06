import "server-only";

import { DrizzleConversationHistoryRepository } from "./data/conversation-history-repository";
import type { ConversationHistoryRepository } from "./types";

let history: ConversationHistoryRepository | undefined;

export function getConversationHistoryRepository(): ConversationHistoryRepository {
  history ??= new DrizzleConversationHistoryRepository();
  return history;
}
