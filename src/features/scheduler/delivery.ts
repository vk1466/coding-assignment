import { logger, metrics } from "@/lib/observability";

import type { ChannelRegistry } from "./channel-notifier";
import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import type { ScheduledPromptRunner } from "./run-scheduled-prompt";
import type { ScheduledMessage } from "./types";

const FAILED_PROMPT = "The scheduled question could not be answered.";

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
  });
}

/**
 * Called when a durable sleep ends. Leaves canceled and already-sent jobs
 * alone. Prompt failures are stored on the row and are not delivered.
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
    await deps.messages.markFailed(
      workspaceId,
      messageId,
      "This channel cannot deliver messages yet.",
    );
    metrics.increment("scheduler.failed", 1, { channel: message.channel });
    logger.info("scheduler.deliver.no_channel", {
      messageId,
      workspaceId,
      channel: message.channel,
    });
    return;
  }

  let body: string;
  try {
    body = await renderBody(message, deps.prompts);
  } catch (error) {
    const detail = error instanceof Error ? error.message : FAILED_PROMPT;
    logger.error("scheduler.prompt.failed", {
      messageId,
      workspaceId,
      requestId: `schedule:${messageId}`,
      error: { message: detail },
    });
    await deps.messages.markFailed(workspaceId, messageId, FAILED_PROMPT);
    metrics.increment("scheduler.failed", 1, { channel: message.channel });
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

  await notifier.deliver(fresh, body);
  logger.info("scheduler.deliver.done", {
    messageId,
    workspaceId,
    channel: fresh.channel,
    kind: fresh.kind,
  });
}
