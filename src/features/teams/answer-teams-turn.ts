import type { ChatAgent, ChatContext } from "@/core/chat-agent";
import { runPersistedConversationTurn } from "@/core/conversation";
import type { ConversationHistoryRepository } from "@/features/conversation";
import { summarizeToolOutput } from "@/features/spreadsheet";

/**
 * Teams transport calls this. History, the agent call, and tool notes live in
 * the shared conversation service.
 */
export async function answerTeamsTurn(input: {
  conversationId: string;
  userText: string;
  context: ChatContext;
  history: ConversationHistoryRepository;
  respond: ChatAgent["respond"];
  fallbackText: string;
}): Promise<string> {
  const turn = await runPersistedConversationTurn({
    history: input.history,
    channel: "teams",
    conversationId: input.conversationId,
    userText: input.userText,
    fallbackText: input.fallbackText,
    summarizeOutput: summarizeToolOutput,
    respond: (messages) =>
      input.respond({
        messages,
        context: input.context,
      }),
  });
  return turn.stored;
}
