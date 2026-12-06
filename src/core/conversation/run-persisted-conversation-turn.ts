import type { StreamTextResponse } from "@/lib/clients/ai-gateway";

import type { Channel } from "../channels";
import { redactUserVisibleText } from "../public-error";
import { toolNoteFromResults } from "./tool-note";

export interface ConversationTurnMessage {
  role: "user" | "assistant";
  content: string;
}

/** Last turns of one channel conversation. The feature repository implements this. */
export interface ConversationHistoryPort {
  listRecent(
    channel: string,
    conversationId: string,
  ): Promise<readonly { role: "user" | "assistant"; content: string }[]>;
  append(message: {
    channel: string;
    conversationId: string;
    role: "user" | "assistant";
    content: string;
  }): Promise<void>;
}

async function toolNoteFromStream(
  stream: StreamTextResponse,
  summarizeOutput: (output: unknown) => string,
): Promise<string> {
  try {
    const results = await stream.toolResults;
    return toolNoteFromResults(results, summarizeOutput);
  } catch {
    return "";
  }
}

function promptForTurn(
  prior: readonly ConversationTurnMessage[],
  userText: string,
  regenerate: boolean,
): { messages: ConversationTurnMessage[]; appendUser: boolean } {
  if (!regenerate) {
    return {
      messages: [...prior, { role: "user", content: userText }],
      appendUser: true,
    };
  }
  const trimmed = [...prior];
  while (trimmed.at(-1)?.role === "assistant") trimmed.pop();
  const last = trimmed.at(-1);
  if (last?.role === "user" && last.content === userText) {
    return { messages: trimmed, appendUser: false };
  }
  return {
    messages: [...prior, { role: "user", content: userText }],
    appendUser: true,
  };
}

/**
 * Loads the channel conversation, calls the agent with that list, and stores
 * the reply plus a short tool note. `stored` resolves to the text the channel
 * shows. Web can stream `reply.stream` before awaiting `stored`.
 */
export async function runPersistedConversationTurn<
  T extends { stream: StreamTextResponse },
>(input: {
  history: ConversationHistoryPort;
  channel: Channel;
  conversationId: string;
  userText: string;
  /** Stored when the model reply is empty. Teams uses the request-id failure. */
  fallbackText?: string;
  /** Regenerate answers the latest stored user turn again. */
  regenerate?: boolean;
  summarizeOutput: (output: unknown) => string;
  respond: (messages: ConversationTurnMessage[]) => Promise<T>;
}): Promise<{ reply: T; stored: Promise<string> }> {
  const prior = await input.history.listRecent(
    input.channel,
    input.conversationId,
  );
  const prompt = promptForTurn(
    prior.map((message) => ({ role: message.role, content: message.content })),
    input.userText,
    input.regenerate === true,
  );
  if (prompt.appendUser) {
    await input.history.append({
      channel: input.channel,
      conversationId: input.conversationId,
      role: "user",
      content: input.userText,
    });
  }
  const reply = await input.respond(prompt.messages);
  const stored = (async () => {
    const text = redactUserVisibleText((await reply.stream.text).trim());
    const toolNote = await toolNoteFromStream(
      reply.stream,
      input.summarizeOutput,
    );
    const visible = text.length > 0 ? text : (input.fallbackText ?? "");
    const content = toolNote.length > 0 ? `${visible}\n\n${toolNote}` : visible;
    if (content.trim().length === 0) return visible;
    await input.history.append({
      channel: input.channel,
      conversationId: input.conversationId,
      role: "assistant",
      content,
    });
    return visible;
  })();
  return { reply, stored };
}
