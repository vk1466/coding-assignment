import { CONVERSATION_HISTORY_LIMIT } from "./limits";
import type { ConversationMessage } from "./types";

function byTimeThenId(
  left: ConversationMessage,
  right: ConversationMessage,
): number {
  const time = left.createdAt.getTime() - right.createdAt.getTime();
  if (time !== 0) return time;
  if (left.id < right.id) return -1;
  if (left.id > right.id) return 1;
  return 0;
}

/** Oldest first, last `limit` messages. */
export function retainRecentMessages(
  messages: readonly ConversationMessage[],
  limit: number = CONVERSATION_HISTORY_LIMIT,
): ConversationMessage[] {
  return [...messages].sort(byTimeThenId).slice(-limit);
}
