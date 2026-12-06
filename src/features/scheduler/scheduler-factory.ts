import "server-only";

import { createChannelRegistry, WebInboxNotifier } from "./channel-notifier";
import { DrizzleDeliveredMessageRepository } from "./data/delivered-message-repository";
import { DrizzleScheduledMessageRepository } from "./data/scheduled-message-repository";
import type { DeliveryDeps } from "./delivery";
import { deliverDueScheduledMessageWith } from "./delivery";
import {
  type MessageScheduler,
  WorkflowMessageScheduler,
} from "./message-scheduler";
import { ChatAgentPromptRunner } from "./run-scheduled-prompt";
import { WorkflowDeliveryStarter } from "./scheduled-delivery-starter";

let messages: DrizzleScheduledMessageRepository | undefined;
let delivered: DrizzleDeliveredMessageRepository | undefined;
let scheduler: MessageScheduler | undefined;

export function getScheduledMessageRepository(): DrizzleScheduledMessageRepository {
  messages ??= new DrizzleScheduledMessageRepository();
  return messages;
}

export function getDeliveredMessageRepository(): DrizzleDeliveredMessageRepository {
  delivered ??= new DrizzleDeliveredMessageRepository();
  return delivered;
}

export function getMessageScheduler(): MessageScheduler {
  scheduler ??= new WorkflowMessageScheduler(
    getScheduledMessageRepository(),
    new WorkflowDeliveryStarter(),
  );
  return scheduler;
}

async function deliveryDeps(): Promise<DeliveryDeps> {
  const scheduled = getScheduledMessageRepository();
  const { createTeamsNotifier } = await import("@/features/teams");
  return {
    messages: scheduled,
    prompts: new ChatAgentPromptRunner(),
    notifiers: createChannelRegistry({
      web: new WebInboxNotifier(scheduled),
      teams: createTeamsNotifier(scheduled),
    }),
  };
}

/** Workflow step entry. Checks status, renders the body, then notifies. */
export async function deliverDueScheduledMessage(
  messageId: string,
  workspaceId: string,
): Promise<void> {
  await deliverDueScheduledMessageWith(
    messageId,
    workspaceId,
    await deliveryDeps(),
  );
}
