import type { ChatAgent, ChatContext } from "@/core/chat-agent";
import {
  type ConversationHistoryRepository,
  runWithConversationHistory,
  toolNoteFromResults,
} from "@/features/conversation";
import { summarizeToolOutput } from "@/features/spreadsheet";
import type { StreamTextResponse } from "@/lib/clients/ai-gateway";

async function noteFromStream(stream: StreamTextResponse): Promise<string> {
  try {
    const results = await stream.toolResults;
    return toolNoteFromResults(results, summarizeToolOutput);
  } catch {
    return "";
  }
}

/**
 * Loads this Teams conversation's recent turns, calls the shared agent with
 * that list, and stores the reply. The webhook only supplies transport.
 */
export async function answerTeamsTurn(input: {
  conversationId: string;
  userText: string;
  context: ChatContext;
  history: ConversationHistoryRepository;
  respond: ChatAgent["respond"];
  fallbackText: string;
}): Promise<string> {
  return runWithConversationHistory({
    history: input.history,
    channel: "teams",
    conversationId: input.conversationId,
    userText: input.userText,
    respond: async (messages) => {
      const result = await input.respond({
        messages,
        context: input.context,
      });
      const text = (await result.stream.text).trim();
      const toolNote = await noteFromStream(result.stream);
      return {
        text: text.length > 0 ? text : input.fallbackText,
        ...(toolNote.length > 0 ? { toolNote } : {}),
      };
    },
  });
}
