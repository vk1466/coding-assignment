import { getChatAgent } from "@/core/chat-agent";
import { parseChatRequestBody } from "@/features/chat";
import { registerSchedulerChatTools } from "@/features/scheduler";
import { registerSpreadsheetChatTools } from "@/features/spreadsheet";
import { toUiMessageStreamResponse } from "@/lib/clients/ai-gateway";
import { jsonError, readJsonBody } from "@/lib/http/route-responses";
import { REQUEST_ID_HEADER, withObservability } from "@/lib/observability";
import { withWorkspace } from "@/lib/workspace/with-workspace";

registerSpreadsheetChatTools();
registerSchedulerChatTools();

export const maxDuration = 60;

export const POST = withObservability("chat", async (request) => {
  const json = await readJsonBody(request);
  if (!json.ok) return json.response;

  const parsed = parseChatRequestBody(json.body);
  if (!parsed.ok) return jsonError("Invalid chat request", 400);

  return withWorkspace(request, async ({ workspace, requestId }) => {
    const result = await getChatAgent().respond({
      messages: parsed.messages,
      context: {
        requestId,
        channel: "web",
        workspaceId: workspace.id,
        ...(parsed.timeZone ? { timeZone: parsed.timeZone } : {}),
      },
      abortSignal: request.signal,
    });

    return toUiMessageStreamResponse(
      result.stream,
      { [REQUEST_ID_HEADER]: requestId },
      result.decision ? { decision: result.decision } : undefined,
    );
  });
});
