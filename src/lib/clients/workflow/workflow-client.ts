import "server-only";

import { start } from "workflow/api";

import { logger } from "@/lib/observability";

export interface WorkflowClient {
  /** Starts a durable workflow run. The caller owns the workflow definition. */
  start<Args extends unknown[], Result>(
    workflow: (...args: Args) => Promise<Result>,
    args: Args,
  ): Promise<{ runId: string }>;
}

class VercelWorkflowClient implements WorkflowClient {
  async start<Args extends unknown[], Result>(
    workflow: (...args: Args) => Promise<Result>,
    args: Args,
  ): Promise<{ runId: string }> {
    const run = await start(workflow, args);
    logger.info("workflow.start", {
      workflow: workflow.name,
      runId: run.runId,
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
