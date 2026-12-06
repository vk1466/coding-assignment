import type { ChannelRegistry } from "@/core/channel-notifier";
import { errorDetail, logger, metrics } from "@/lib/observability";

import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import {
  deliveryFailureNotice,
  MISSING_CHANNEL_REASON,
  promptFailureNotice,
  scheduleFailureReason,
} from "./failure-notice";
import type { ScheduledPromptRunner } from "./run-scheduled-prompt";
import type { ScheduledMessage } from "./types";

export interface DeliveryDeps {
  messages: ScheduledMessageRepository;
  prompts: ScheduledPromptRunner;
  notifiers: ChannelRegistry;
}

async function renderBody(
  message: ScheduledMessage,
  prompts: ScheduledPromptRunner,
): Promise<string> {
  if (message.kind === "text") return message.content;
  return prompts.run({
    workspaceId: message.workspaceId,
    prompt: message.content,
    timeZone: message.timeZone,
    requestId: `schedule:${message.id}`,
    channel: message.channel,
  });
}

async function recordFailure(
  message: ScheduledMessage,
  deps: DeliveryDeps,
  reason: string,
  notice: string,
): Promise<void> {
  const recorded = await deps.messages.failWithNotice({
    workspaceId: message.workspaceId,
    messageId: message.id,
    error: reason,
    notice,
  });
  if (!recorded) {
    logger.info("scheduler.deliver.fail_skipped", {
      messageId: message.id,
      workspaceId: message.workspaceId,
    });
    return;
  }
  metrics.increment("scheduler.failed", 1, { channel: message.channel });
  logger.info("scheduler.deliver.failed", {
    messageId: message.id,
    workspaceId: message.workspaceId,
    channel: message.channel,
    kind: message.kind,
  });
}

/**
 * Loads delivery dependencies, then delivers. If wiring or delivery throws
 * before the row is updated, the schedule is marked failed and logged.
 */
export async function deliverDueScheduledMessageOrFail(
  messageId: string,
  workspaceId: string,
  messages: ScheduledMessageRepository,
  loadDeps: () => Promise<DeliveryDeps>,
): Promise<void> {
  try {
    const deps = await loadDeps();
    await deliverDueScheduledMessageWith(messageId, workspaceId, deps);
  } catch (error) {
    const detail = errorDetail(error);
    logger.error("scheduler.deliver.error", {
      messageId,
      workspaceId,
      requestId: `schedule:${messageId}`,
      error: { message: detail },
    });
    const reason = scheduleFailureReason(error);
    await messages.failWithNotice({
      workspaceId,
      messageId,
      error: reason,
      notice: deliveryFailureNotice(reason),
    });
  }
}

/**
 * Called when a durable sleep ends. Leaves canceled and already-sent jobs
 * alone. A failed prompt or delivery is marked failed and a short note is
 * written to the workspace inbox.
 */
export async function deliverDueScheduledMessageWith(
  messageId: string,
  workspaceId: string,
  deps: DeliveryDeps,
): Promise<void> {
  const message = await deps.messages.findInWorkspace(workspaceId, messageId);
  if (message?.status !== "scheduled") {
    logger.info("scheduler.deliver.skip", {
      messageId,
      workspaceId,
      status: message?.status ?? "missing",
    });
    return;
  }

  const notifier = deps.notifiers.forChannel(message.channel);
  if (!notifier) {
    await recordFailure(
      message,
      deps,
      MISSING_CHANNEL_REASON,
      deliveryFailureNotice(MISSING_CHANNEL_REASON),
    );
    return;
  }

  let body: string;
  try {
    body = await renderBody(message, deps.prompts);
  } catch (error) {
    const detail = errorDetail(error);
    logger.error("scheduler.prompt.failed", {
      messageId,
      workspaceId,
      requestId: `schedule:${messageId}`,
      error: { message: detail },
    });
    const reason = scheduleFailureReason(error);
    await recordFailure(message, deps, reason, promptFailureNotice(reason));
    return;
  }

  const fresh = await deps.messages.findInWorkspace(workspaceId, messageId);
  if (fresh?.status !== "scheduled") {
    logger.info("scheduler.deliver.skip", {
      messageId,
      workspaceId,
      status: fresh?.status ?? "missing",
    });
    return;
  }

  try {
    await notifier.deliver(fresh, body);
  } catch (error) {
    const detail = errorDetail(error);
    logger.error("scheduler.deliver.error", {
      messageId,
      workspaceId,
      requestId: `schedule:${messageId}`,
      error: { message: detail },
    });
    const reason = scheduleFailureReason(error);
    await recordFailure(fresh, deps, reason, deliveryFailureNotice(reason));
    return;
  }

  logger.info("scheduler.deliver.done", {
    messageId,
    workspaceId,
    channel: fresh.channel,
    kind: fresh.kind,
  });
}
