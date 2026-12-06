import "server-only";

import { withWorkspace } from "@/lib/workspace/with-workspace";

import { toInboxView } from "./inbox-view";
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
  messageId: string,
): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    const canceled = await getMessageScheduler().cancel(
      workspace.id,
      messageId,
    );
    return noStoreJson({ id: canceled.id, status: canceled.status });
  });
}
