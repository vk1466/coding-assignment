import "server-only";

import { start } from "workflow/api";

import { logger } from "@/lib/observability";

import { scheduledMessageWorkflow } from "./scheduled-message-workflow";

export interface ScheduledDeliveryStart {
  messageId: string;
  workspaceId: string;
  /** ISO-8601 instant. */
  runAt: string;
}

export interface WorkflowClient {
  startScheduledDelivery(
    input: ScheduledDeliveryStart,
  ): Promise<{ runId: string }>;
}

class VercelWorkflowClient implements WorkflowClient {
  async startScheduledDelivery(
    input: ScheduledDeliveryStart,
  ): Promise<{ runId: string }> {
    const run = await start(scheduledMessageWorkflow, [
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
    return { runId: run.runId };
  }
}

let instance: WorkflowClient | undefined;

/** Lazy singleton. Features depend on this, not on the Workflow SDK. */
export function getWorkflowClient(): WorkflowClient {
  instance ??= new VercelWorkflowClient();
  return instance;
}
