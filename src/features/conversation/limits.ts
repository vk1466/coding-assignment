/** Turns kept for one channel conversation. Older rows are deleted on append. */
export const CONVERSATION_HISTORY_LIMIT = 20;

/** Stored text cap so one long answer cannot dominate the next prompt. */
export const CONVERSATION_MESSAGE_CHARS = 8_000;

export function storedConversationContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error("Conversation message is empty.");
  }
  if (trimmed.length <= CONVERSATION_MESSAGE_CHARS) return trimmed;
  return `${trimmed.slice(0, CONVERSATION_MESSAGE_CHARS - 1)}…`;
}
