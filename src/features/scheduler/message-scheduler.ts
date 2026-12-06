import { logger, metrics } from "@/lib/observability";

import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import { SchedulerUserError, ScheduleValidationError } from "./errors";
import { SCHEDULER_LIMITS } from "./limits";
import { resolveRunAt } from "./schedule-time";
import type { ScheduledDeliveryStarter } from "./scheduled-delivery-starter";
import type { ScheduledMessage, ScheduleJob } from "./types";

export interface MessageScheduler {
  schedule(job: ScheduleJob): Promise<ScheduledMessage>;
  cancel(workspaceId: string, id: string): Promise<ScheduledMessage>;
}

function safeStartError(error: unknown): { name: string; message: string } {
  if (error instanceof Error) {
    return { name: error.name, message: error.message };
  }
  return { name: "Error", message: "Workflow start failed." };
}

/**
 * Persists the job, then starts a durable sleep until `runAt`.
 * Cancel only flips the row; the workflow checks that status before sending.
 */
export class WorkflowMessageScheduler implements MessageScheduler {
  constructor(
    private readonly messages: ScheduledMessageRepository,
    private readonly workflows: ScheduledDeliveryStarter,
    private readonly now: () => Date = () => new Date(),
  ) {}

  async schedule(job: ScheduleJob): Promise<ScheduledMessage> {
    const content = job.content.trim();
    if (!content) {
      throw new ScheduleValidationError("Write the message to send.");
    }
    if (content.length > SCHEDULER_LIMITS.maxContentChars) {
      throw new ScheduleValidationError("That message is too long.");
    }
    const runAt = resolveRunAt(
      job.runAt.toISOString(),
      job.timeZone,
      this.now(),
    );
    const saved = await this.messages.insert({ ...job, content, runAt });
    try {
      await this.workflows.startScheduledDelivery({
        messageId: saved.id,
        workspaceId: saved.workspaceId,
        runAt: saved.runAt,
      });
    } catch (error) {
      logger.error("scheduler.start_failed", {
        messageId: saved.id,
        workspaceId: saved.workspaceId,
        error: safeStartError(error),
      });
      await this.messages.markFailed(
        saved.workspaceId,
        saved.id,
        "Could not start delivery.",
      );
      throw new SchedulerUserError(
        "Could not schedule that message. Try again.",
        500,
      );
    }
    metrics.increment("scheduler.scheduled", 1, {
      channel: saved.channel,
      kind: saved.kind,
    });
    logger.info("scheduler.scheduled", {
      messageId: saved.id,
      workspaceId: saved.workspaceId,
      runAt: saved.runAt,
      kind: saved.kind,
      channel: saved.channel,
    });
    return saved;
  }

  async cancel(workspaceId: string, id: string): Promise<ScheduledMessage> {
    const canceled = await this.messages.cancel(workspaceId, id);
    if (!canceled) {
      const existing = await this.messages.findInWorkspace(workspaceId, id);
      throw existing
        ? new SchedulerUserError("That message can no longer be canceled.", 409)
        : new SchedulerUserError("That scheduled message was not found.", 404);
    }
    const message = await this.messages.findInWorkspace(workspaceId, id);
    if (!message) {
      throw new SchedulerUserError(
        "That scheduled message was not found.",
        404,
      );
    }
    metrics.increment("scheduler.canceled", 1, { channel: message.channel });
    logger.info("scheduler.canceled", {
      messageId: id,
      workspaceId,
    });
    return message;
  }
}
