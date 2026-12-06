import { CONVERSATION_MESSAGE_CHARS } from "./limits";

/** Trims and caps a message before it is stored. Rejects an empty one. */
export function storedConversationContent(content: string): string {
  const trimmed = content.trim();
  if (trimmed.length === 0) {
    throw new Error("Conversation message is empty.");
  }
  if (trimmed.length <= CONVERSATION_MESSAGE_CHARS) return trimmed;
  return `${trimmed.slice(0, CONVERSATION_MESSAGE_CHARS - 1)}…`;
}
