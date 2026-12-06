import { readApiError } from "@/lib/http/read-api-error";

import { inboxSnapshotSchema, type InboxView } from "./inbox-view";

type RequestResult<Data> =
  { ok: true; data: Data } | { ok: false; error: string };

/** Network failures throw; the caller shows its own message. */
export async function requestInbox(): Promise<RequestResult<InboxView>> {
  const response = await fetch("/api/inbox", { cache: "no-store" });
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not load scheduled messages."),
    };
  }
  const parsed = inboxSnapshotSchema.safeParse(await response.json());
  if (!parsed.success) {
    return { ok: false, error: "Could not load scheduled messages." };
  }
  return { ok: true, data: parsed.data };
}

export function requestMarkInboxRead(): Promise<Response> {
  return fetch("/api/inbox/read", { method: "POST" });
}

/** Network failures throw; the caller shows its own message. */
export async function requestCancelScheduledMessage(
  id: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const response = await fetch(`/api/schedules/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not cancel that message."),
    };
  }
  return { ok: true };
}
