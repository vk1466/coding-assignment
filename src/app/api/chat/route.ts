import "@/app/wiring";

import { after } from "next/server";

import { getChatAgent } from "@/core/chat-agent";
import { runPersistedConversationTurn } from "@/core/conversation";
import { parseChatRequestBody } from "@/features/chat";
import { getConversationHistoryRepository } from "@/features/conversation";
import { summarizeToolOutput } from "@/features/spreadsheet";
import { withWorkspace } from "@/features/workspace";
import { toUiMessageStreamResponse } from "@/lib/clients/ai-gateway";
import { jsonError, readJsonBody } from "@/lib/http/route-responses";
import {
  errorDetail,
  logger,
  REQUEST_ID_HEADER,
  withObservability,
} from "@/lib/observability";

export const maxDuration = 60;

export const POST = withObservability("chat", async (request) => {
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;

  const parsed = await parseChatRequestBody(json.body);
  if (!parsed.ok) return jsonError("Invalid chat request", 400);

  return withWorkspace(request, async ({ workspace, requestId }) => {
    const context = {
      requestId,
      channel: "web" as const,
      workspaceId: workspace.id,
      ...(parsed.timeZone ? { timeZone: parsed.timeZone } : {}),
    };
    const agent = getChatAgent();
    if (parsed.userText.length === 0) {
      const result = await agent.respond({
        messages: parsed.messages,
        context,
        abortSignal: request.signal,
      });
      return toUiMessageStreamResponse(
        result.stream,
        { [REQUEST_ID_HEADER]: requestId },
        result.decision ? { decision: result.decision } : undefined,
      );
    }

    const turn = await runPersistedConversationTurn({
      history: getConversationHistoryRepository(),
      channel: "web",
      conversationId: workspace.id,
      userText: parsed.userText,
      regenerate: parsed.regenerate,
      summarizeOutput: summarizeToolOutput,
      respond: (messages) =>
        agent.respond({
          messages,
          context,
          abortSignal: request.signal,
        }),
    });
    after(() =>
      turn.stored.catch((error: unknown) => {
        logger.error("chat.history.failed", {
          requestId,
          error: { message: errorDetail(error) },
        });
      }),
    );
    return toUiMessageStreamResponse(
      turn.reply.stream,
      { [REQUEST_ID_HEADER]: requestId },
      turn.reply.decision ? { decision: turn.reply.decision } : undefined,
    );
  });
});
