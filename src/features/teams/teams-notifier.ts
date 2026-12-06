import { logger, metrics } from "@/lib/observability";

import {
  type TeamsConversationTarget,
  TeamsConversationTargetSchema,
} from "./types";

export interface TeamsDeliveryRecord {
  completeDelivery(input: {
    workspaceId: string;
    messageId: string;
    body: string;
  }): Promise<boolean>;
}

export interface TeamsMessageSender {
  sendMarkdown(
    target: TeamsConversationTarget,
    markdown: string,
  ): Promise<void>;
}

interface TeamsDelivery {
  id: string;
  workspaceId: string;
  channel: string;
  kind: string;
  target: Record<string, unknown> | null;
}

/**
 * Posts a scheduled body into the Teams conversation stored on `target`,
 * then marks the job sent. A missing reference throws so the scheduler
 * writes the usual failure note.
 */
export class TeamsNotifier {
  constructor(
    private readonly messages: TeamsDeliveryRecord,
    private readonly sender: TeamsMessageSender,
  ) {}

  async deliver(message: TeamsDelivery, body: string): Promise<void> {
    const target = TeamsConversationTargetSchema.safeParse(message.target);
    if (!target.success) {
      throw new Error(
        "This Teams conversation reference is missing or invalid.",
      );
    }
    await this.sender.sendMarkdown(target.data, body);
    try {
      const saved = await this.messages.completeDelivery({
        workspaceId: message.workspaceId,
        messageId: message.id,
        body,
      });
      if (!saved) return;
      metrics.increment("scheduler.delivered", 1, {
        channel: "teams",
        kind: message.kind,
      });
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unknown";
      logger.error("teams.deliver.record_failed", {
        messageId: message.id,
        workspaceId: message.workspaceId,
        error: { message: detail },
      });
    }
  }
}
