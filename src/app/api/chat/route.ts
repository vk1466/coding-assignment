import { getChatAgent } from "@/core/chat-agent";
import { parseChatRequestBody } from "@/features/chat";
import { toUiMessageStreamResponse } from "@/lib/clients/ai-gateway";
import { getRequestContext, withObservability } from "@/lib/observability";

export const maxDuration = 60;

function currentRequestId(): string {
  return getRequestContext()?.requestId ?? "unknown";
}

export const POST = withObservability("chat", async (request) => {
  const requestId = currentRequestId();

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json(
      { error: "Invalid JSON body", requestId },
      { status: 400 },
    );
  }

  const parsed = parseChatRequestBody(body);
  if (!parsed.ok) {
    return Response.json(
      { error: "Invalid chat request", requestId },
      { status: 400 },
    );
  }

  const result = await getChatAgent().respond({
    messages: parsed.messages,
    context: { requestId, channel: "web" },
    abortSignal: request.signal,
  });

  return toUiMessageStreamResponse(result, { "x-request-id": requestId });
});
