import { nanoid } from "nanoid";

import { SCHEDULER_LIMITS } from "../limits";
import type { DeliveredMessage, ScheduledMessage, ScheduleJob } from "../types";
import type { DeliveredMessageRepository } from "./delivered-message-repository";
import type { ScheduledMessageRepository } from "./scheduled-message-repository";

/**
 * In-memory stand-in for tests. Status changes follow the same rule as the
 * Drizzle updates: only a `scheduled` row can be canceled, failed, or sent.
 */
export class MemorySchedulerRepository
  implements ScheduledMessageRepository, DeliveredMessageRepository
{
  readonly scheduled: ScheduledMessage[] = [];
  readonly delivered: DeliveredMessage[] = [];

  insert(job: ScheduleJob): Promise<ScheduledMessage> {
    const message: ScheduledMessage = {
      id: nanoid(),
      workspaceId: job.workspaceId,
      channel: job.channel,
      target: job.target,
      kind: job.kind,
      content: job.content,
      timeZone: job.timeZone,
      runAt: job.runAt.toISOString(),
      status: "scheduled",
      sentAt: null,
      error: null,
      createdAt: new Date().toISOString(),
    };
    this.scheduled.push(message);
    return Promise.resolve(message);
  }

  findInWorkspace(
    workspaceId: string,
    id: string,
  ): Promise<ScheduledMessage | null> {
    return Promise.resolve(
      this.scheduled.find(
        (message) => message.id === id && message.workspaceId === workspaceId,
      ) ?? null,
    );
  }

  listOpen(workspaceId: string): Promise<ScheduledMessage[]> {
    const rows = this.scheduled.filter(
      (message) =>
        message.workspaceId === workspaceId &&
        (message.status === "scheduled" || message.status === "failed"),
    );
    const scheduled = rows
      .filter((message) => message.status === "scheduled")
      .sort((left, right) => left.runAt.localeCompare(right.runAt));
    const failed = rows
      .filter((message) => message.status === "failed")
      .sort((left, right) => right.createdAt.localeCompare(left.createdAt));
    return Promise.resolve(
      [...scheduled, ...failed].slice(0, SCHEDULER_LIMITS.upcomingLimit),
    );
  }

  cancel(workspaceId: string, id: string): Promise<boolean> {
    const message = this.scheduled.find(
      (item) => item.id === id && item.workspaceId === workspaceId,
    );
    if (message?.status !== "scheduled") return Promise.resolve(false);
    message.status = "canceled";
    return Promise.resolve(true);
  }

  markFailed(workspaceId: string, id: string, error: string): Promise<boolean> {
    const message = this.scheduled.find(
      (item) => item.id === id && item.workspaceId === workspaceId,
    );
    if (message?.status !== "scheduled") return Promise.resolve(false);
    message.status = "failed";
    message.error = error.slice(0, 500);
    return Promise.resolve(true);
  }

  failWithNotice(input: {
    workspaceId: string;
    messageId: string;
    error: string;
    notice: string;
  }): Promise<boolean> {
    const message = this.scheduled.find(
      (item) =>
        item.id === input.messageId && item.workspaceId === input.workspaceId,
    );
    if (message?.status !== "scheduled") return Promise.resolve(false);
    const error = input.error.replace(/\s+/g, " ").trim().slice(0, 500);
    const notice = input.notice.replace(/\s+/g, " ").trim().slice(0, 2_000);
    message.status = "failed";
    message.error = error || "Could not send.";
    this.delivered.push({
      id: nanoid(),
      workspaceId: input.workspaceId,
      scheduledMessageId: input.messageId,
      body: notice || message.error,
      createdAt: new Date().toISOString(),
      readAt: null,
    });
    return Promise.resolve(true);
  }

  completeDelivery(input: {
    workspaceId: string;
    messageId: string;
    body: string;
  }): Promise<boolean> {
    const message = this.scheduled.find(
      (item) =>
        item.id === input.messageId && item.workspaceId === input.workspaceId,
    );
    if (message?.status !== "scheduled") return Promise.resolve(false);
    const now = new Date().toISOString();
    message.status = "sent";
    message.sentAt = now;
    message.error = null;
    this.delivered.push({
      id: nanoid(),
      workspaceId: input.workspaceId,
      scheduledMessageId: input.messageId,
      body: input.body,
      createdAt: now,
      readAt: null,
    });
    return Promise.resolve(true);
  }

  listRecent(workspaceId: string): Promise<DeliveredMessage[]> {
    return Promise.resolve(
      this.delivered
        .filter((message) => message.workspaceId === workspaceId)
        .slice(0, SCHEDULER_LIMITS.deliveredLimit),
    );
  }

  unreadCount(workspaceId: string): Promise<number> {
    return Promise.resolve(
      this.delivered.filter(
        (message) =>
          message.workspaceId === workspaceId && message.readAt === null,
      ).length,
    );
  }

  markRead(workspaceId: string): Promise<void> {
    const now = new Date().toISOString();
    for (const message of this.delivered) {
      if (message.workspaceId === workspaceId && message.readAt === null) {
        message.readAt = now;
      }
    }
    return Promise.resolve();
  }
}
