import { getChatAgent } from "@/core/chat-agent";
import { WorkspaceAccessError } from "@/core/workspace";
import { parseChatRequestBody } from "@/features/chat";
import { registerSchedulerChatTools } from "@/features/scheduler";
import { registerSpreadsheetChatTools } from "@/features/spreadsheet";
import { toUiMessageStreamResponse } from "@/lib/clients/ai-gateway";
import { getRequestContext, withObservability } from "@/lib/observability";
import {
  applyWorkspaceCookie,
  resolveMutableWorkspace,
} from "@/lib/workspace/resolve-workspace";

registerSpreadsheetChatTools();
registerSchedulerChatTools();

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

  let workspaceId: string;
  let cookieId: string | null;
  try {
    const resolved = await resolveMutableWorkspace(request);
    workspaceId = resolved.workspace.id;
    cookieId = resolved.cookieId;
  } catch (error) {
    if (error instanceof WorkspaceAccessError) {
      return Response.json(
        { error: error.message, requestId },
        { status: error.status },
      );
    }
    throw error;
  }

  const result = await getChatAgent().respond({
    messages: parsed.messages,
    context: {
      requestId,
      channel: "web",
      workspaceId,
      ...(parsed.timeZone ? { timeZone: parsed.timeZone } : {}),
    },
    abortSignal: request.signal,
  });

  return applyWorkspaceCookie(
    toUiMessageStreamResponse(
      result.stream,
      { "x-request-id": requestId },
      result.decision ? { decision: result.decision } : undefined,
    ),
    cookieId,
  );
});
