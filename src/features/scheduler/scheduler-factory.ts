import "server-only";

import type { ChannelRegistry } from "@/core/channel-notifier";

import {
  type DeliveredMessageRepository,
  DrizzleDeliveredMessageRepository,
} from "./data/delivered-message-repository";
import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import { DrizzleScheduledMessageRepository } from "./data/scheduled-message-repository";
import type { DeliveryDeps } from "./delivery";
import { deliverDueScheduledMessageOrFail } from "./delivery";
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

/**
 * The workflow step runs in its own bundle, so a module-local registry set
 * from instrumentation is invisible there. globalThis is shared by both.
 */
const CHANNEL_REGISTRY_KEY = "bubblegum.scheduledChannelRegistry";

function registryHolder(): Record<string, ChannelRegistryFactory | undefined> {
  return globalThis as unknown as Record<
    string,
    ChannelRegistryFactory | undefined
  >;
}

/** The composition root supplies the channel notifiers. See `app/wiring.ts`. */
export function registerChannelRegistry(factory: ChannelRegistryFactory): void {
  registryHolder()[CHANNEL_REGISTRY_KEY] = factory;
}

function deliveryDeps(): DeliveryDeps {
  const factory = registryHolder()[CHANNEL_REGISTRY_KEY];
  if (!factory) {
    throw new Error(
      "Scheduled delivery channels are not wired. Load @/app/wiring first.",
    );
  }
  const scheduled = getScheduledMessageRepository();
  return {
    messages: scheduled,
    prompts: new ChatAgentPromptRunner(),
    notifiers: factory(scheduled),
  };
}

/**
 * Workflow step entry. Loads the composition root in this process, then
 * delivers. A throw marks the row failed instead of leaving it scheduled.
 */
export async function deliverDueScheduledMessage(
  messageId: string,
  workspaceId: string,
): Promise<void> {
  const messages = getScheduledMessageRepository();
  await deliverDueScheduledMessageOrFail(
    messageId,
    workspaceId,
    messages,
    async () => {
      const { wireApp } = await import("@/app/wiring");
      wireApp();
      return deliveryDeps();
    },
  );
}
