import type { ConversationHistoryRepository, ConversationRole } from "./types";

export interface ConversationTurnMessage {
  role: ConversationRole;
  content: string;
}

export interface ConversationReply {
  text: string;
  /** Stored after the reply. Not shown to the user again by this helper. */
  toolNote?: string;
}

/**
 * Loads the thread, appends the user turn, calls the agent with the full
 * list, and stores the assistant text. Channel features own transport.
 */
export async function runWithConversationHistory(input: {
  history: ConversationHistoryRepository;
  channel: string;
  conversationId: string;
  userText: string;
  respond: (messages: ConversationTurnMessage[]) => Promise<ConversationReply>;
}): Promise<string> {
  const prior = await input.history.listRecent(
    input.channel,
    input.conversationId,
  );
  const messages: ConversationTurnMessage[] = [
    ...prior.map((message) => ({
      role: message.role,
      content: message.content,
    })),
    { role: "user", content: input.userText },
  ];
  await input.history.append({
    channel: input.channel,
    conversationId: input.conversationId,
    role: "user",
    content: input.userText,
  });
  const reply = await input.respond(messages);
  const text = reply.text.trim();
  const toolNote = reply.toolNote?.trim() ?? "";
  const stored = toolNote.length > 0 ? `${text}\n\n${toolNote}` : text;
  await input.history.append({
    channel: input.channel,
    conversationId: input.conversationId,
    role: "assistant",
    content: stored,
  });
  return text;
}
