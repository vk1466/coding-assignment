import { sleep } from "@/lib/clients/workflow/durable";

/** Recorded once so a replay does not recompute the wait. */
async function remainingDelayMs(runAtIso: string): Promise<number> {
  "use step";
  const remaining = new Date(runAtIso).getTime() - Date.now();
  return await Promise.resolve(remaining > 0 ? remaining : 0);
}

/**
 * Durable one-time delivery. Sleeps until `runAt`, then runs the step.
 * The step checks the row first so a canceled job does not send.
 */
export async function scheduledMessageWorkflow(
  messageId: string,
  workspaceId: string,
  runAtIso: string,
): Promise<void> {
  "use workflow";
  const remainingMs = await remainingDelayMs(runAtIso);
  if (remainingMs > 0) {
    await sleep(remainingMs);
  }
  await deliverScheduledMessageStep(messageId, workspaceId);
}

async function deliverScheduledMessageStep(
  messageId: string,
  workspaceId: string,
): Promise<void> {
  "use step";
  const { deliverDueScheduledMessage } = await import("./scheduler-factory");
  await deliverDueScheduledMessage(messageId, workspaceId);
}
