import { metrics } from "@/lib/observability";

import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import type { DeliveryChannel, ScheduledMessage } from "./types";

/** Sends an already-rendered body on one channel. */
export interface ChannelNotifier {
  deliver(message: ScheduledMessage, body: string): Promise<void>;
}

export interface ChannelRegistry {
  forChannel(channel: DeliveryChannel): ChannelNotifier | undefined;
}

export function createChannelRegistry(input: {
  web: ChannelNotifier;
  teams: ChannelNotifier;
}): ChannelRegistry {
  const byChannel = new Map<DeliveryChannel, ChannelNotifier>([
    ["web", input.web],
    ["teams", input.teams],
  ]);
  return {
    forChannel(channel) {
      return byChannel.get(channel);
    },
  };
}

/** Web delivery writes the workspace inbox and marks the job sent. */
export class WebInboxNotifier implements ChannelNotifier {
  constructor(private readonly messages: ScheduledMessageRepository) {}

  async deliver(message: ScheduledMessage, body: string): Promise<void> {
    const saved = await this.messages.completeDelivery({
      workspaceId: message.workspaceId,
      messageId: message.id,
      body,
    });
    if (!saved) return;
    metrics.increment("scheduler.delivered", 1, {
      channel: message.channel,
      kind: message.kind,
    });
  }
}
