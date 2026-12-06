import "server-only";

import { getWorkflowClient } from "@/lib/clients/workflow";
import { logger } from "@/lib/observability";

import { scheduledMessageWorkflow } from "./scheduled-message-workflow";

export interface ScheduledDeliveryStart {
  messageId: string;
  workspaceId: string;
  /** ISO-8601 instant. */
  runAt: string;
}

/** The seam the scheduler uses to queue a durable delivery. */
export interface ScheduledDeliveryStarter {
  startScheduledDelivery(
    input: ScheduledDeliveryStart,
  ): Promise<{ runId: string }>;
}

export class WorkflowDeliveryStarter implements ScheduledDeliveryStarter {
  async startScheduledDelivery(
    input: ScheduledDeliveryStart,
  ): Promise<{ runId: string }> {
    const run = await getWorkflowClient().start(scheduledMessageWorkflow, [
      input.messageId,
      input.workspaceId,
      input.runAt,
    ]);
    logger.info("workflow.schedule.start", {
      messageId: input.messageId,
      workspaceId: input.workspaceId,
      runId: run.runId,
      runAt: input.runAt,
    });
    return run;
  }
}
