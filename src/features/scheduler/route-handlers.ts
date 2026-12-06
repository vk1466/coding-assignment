import "server-only";

import { withWorkspace } from "@/features/workspace";
import { jsonError } from "@/lib/http/route-responses";

import { toInboxView } from "./inbox-view";
import { parseScheduleId } from "./schedule-id";
import {
  getDeliveredMessageRepository,
  getMessageScheduler,
  getScheduledMessageRepository,
} from "./scheduler-factory";

function noStoreJson(body: unknown): Response {
  return Response.json(body, { headers: { "cache-control": "no-store" } });
}

export function inboxResponse(request: Request): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    const [delivered, upcoming, unreadCount] = await Promise.all([
      getDeliveredMessageRepository().listRecent(workspace.id),
      getScheduledMessageRepository().listOpen(workspace.id),
      getDeliveredMessageRepository().unreadCount(workspace.id),
    ]);
    return noStoreJson(toInboxView({ unreadCount, delivered, upcoming }));
  });
}

export function markInboxReadResponse(request: Request): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    await getDeliveredMessageRepository().markRead(workspace.id);
    return noStoreJson({ unreadCount: 0 });
  });
}

export function cancelScheduledMessageResponse(
  request: Request,
  rawMessageId: string,
): Promise<Response> {
  const messageId = parseScheduleId(rawMessageId);
  if (!messageId) {
    return Promise.resolve(jsonError("Invalid scheduled message id.", 400));
  }
  return withWorkspace(request, async ({ workspace }) => {
    const canceled = await getMessageScheduler().cancel(
      workspace.id,
      messageId,
    );
    return noStoreJson({ id: canceled.id, status: canceled.status });
  });
}
