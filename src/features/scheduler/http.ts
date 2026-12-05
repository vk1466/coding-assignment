import "server-only";

import { WorkspaceAccessError } from "@/core/workspace";
import { getRequestContext } from "@/lib/observability";
import {
  applyWorkspaceCookie,
  resolveMutableWorkspace,
} from "@/lib/workspace/resolve-workspace";

import { SchedulerUserError } from "./errors";
import { toInboxView } from "./inbox-view";
import {
  getDeliveredMessageRepository,
  getMessageScheduler,
  getScheduledMessageRepository,
} from "./scheduler-factory";

function requestId(): string {
  return getRequestContext()?.requestId ?? "unknown";
}

function errorResponse(error: unknown, id: string): Response | null {
  if (
    error instanceof SchedulerUserError ||
    error instanceof WorkspaceAccessError
  ) {
    return Response.json(
      { error: error.message, requestId: id },
      { status: error.status },
    );
  }
  return null;
}

function json(
  body: unknown,
  cookieId: string | null,
  status = 200,
): Promise<Response> {
  return applyWorkspaceCookie(
    Response.json(body, {
      status,
      headers: { "cache-control": "no-store" },
    }),
    cookieId,
  );
}

export async function inboxResponse(request: Request): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    const [delivered, upcoming, unreadCount] = await Promise.all([
      getDeliveredMessageRepository().listRecent(workspace.id),
      getScheduledMessageRepository().listOpen(workspace.id),
      getDeliveredMessageRepository().unreadCount(workspace.id),
    ]);
    return await json(
      toInboxView({ unreadCount, delivered, upcoming }),
      cookieId,
    );
  } catch (error) {
    const response = errorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function markInboxReadResponse(
  request: Request,
): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    await getDeliveredMessageRepository().markRead(workspace.id);
    return await json({ unreadCount: 0 }, cookieId);
  } catch (error) {
    const response = errorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function cancelScheduledMessageResponse(
  request: Request,
  messageId: string,
): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    const canceled = await getMessageScheduler().cancel(
      workspace.id,
      messageId,
    );
    return await json({ id: canceled.id, status: canceled.status }, cookieId);
  } catch (error) {
    const response = errorResponse(error, id);
    if (response) return response;
    throw error;
  }
}
