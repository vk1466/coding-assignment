import type { ChannelNotifier, DeliveryMessage } from "@/core/channel-notifier";
import { metrics } from "@/lib/observability";

import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";

/** Web delivery writes the workspace inbox and marks the job sent. */
export class WebInboxNotifier implements ChannelNotifier {
  constructor(private readonly messages: ScheduledMessageRepository) {}

  async deliver(message: DeliveryMessage, body: string): Promise<void> {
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
