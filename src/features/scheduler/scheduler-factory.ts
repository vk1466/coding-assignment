import "server-only";

import type { ChannelRegistry } from "./channel-notifier";
import {
  type DeliveredMessageRepository,
  DrizzleDeliveredMessageRepository,
} from "./data/delivered-message-repository";
import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import { DrizzleScheduledMessageRepository } from "./data/scheduled-message-repository";
import type { DeliveryDeps } from "./delivery";
import { deliverDueScheduledMessageWith } from "./delivery";
import {
  type MessageScheduler,
  WorkflowMessageScheduler,
} from "./message-scheduler";
import { ChatAgentPromptRunner } from "./run-scheduled-prompt";
import { WorkflowDeliveryStarter } from "./scheduled-delivery-starter";

let messages: ScheduledMessageRepository | undefined;
let delivered: DeliveredMessageRepository | undefined;
let scheduler: MessageScheduler | undefined;

export function getScheduledMessageRepository(): ScheduledMessageRepository {
  messages ??= new DrizzleScheduledMessageRepository();
  return messages;
}

export function getDeliveredMessageRepository(): DeliveredMessageRepository {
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

type ChannelRegistryFactory = (
  messages: ScheduledMessageRepository,
) => ChannelRegistry;

let channelRegistryFactory: ChannelRegistryFactory | undefined;

/** The composition root supplies the channel notifiers. See `app/wiring.ts`. */
export function registerChannelRegistry(factory: ChannelRegistryFactory): void {
  channelRegistryFactory = factory;
}

function deliveryDeps(): DeliveryDeps {
  if (!channelRegistryFactory) {
    throw new Error(
      "Scheduled delivery channels are not wired. Load @/app/wiring first.",
    );
  }
  const scheduled = getScheduledMessageRepository();
  return {
    messages: scheduled,
    prompts: new ChatAgentPromptRunner(),
    notifiers: channelRegistryFactory(scheduled),
  };
}

/** Workflow step entry. Checks status, renders the body, then notifies. */
export async function deliverDueScheduledMessage(
  messageId: string,
  workspaceId: string,
): Promise<void> {
  await deliverDueScheduledMessageWith(messageId, workspaceId, deliveryDeps());
}
