import { and, asc, desc, eq } from "drizzle-orm";
import { nanoid } from "nanoid";
import { z } from "zod";

import {
  deliveredMessages,
  getDb,
  scheduledMessages,
} from "@/lib/clients/neon";

import { SCHEDULER_LIMITS } from "../limits";
import {
  DELIVERY_CHANNELS,
  MESSAGE_KINDS,
  SCHEDULE_STATUSES,
  type ScheduledMessage,
  type ScheduleJob,
} from "../types";

const RowSchema = z.object({
  id: z.string(),
  workspaceId: z.string(),
  channel: z.enum(DELIVERY_CHANNELS),
  target: z.unknown(),
  kind: z.enum(MESSAGE_KINDS),
  content: z.string(),
  timeZone: z.string(),
  runAt: z.date(),
  status: z.enum(SCHEDULE_STATUSES),
  sentAt: z.date().nullable(),
  error: z.string().nullable(),
  createdAt: z.date(),
});

function targetOf(value: unknown): Record<string, unknown> | null {
  if (value === null) return null;
  if (typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Stored scheduled message target is invalid.");
  }
  const target: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(value)) {
    target[key] = entry;
  }
  return target;
}

function toMessage(row: unknown): ScheduledMessage {
  const parsed = RowSchema.safeParse(row);
  if (!parsed.success) {
    throw new Error("Stored scheduled message is invalid.");
  }
  const data = parsed.data;
  return {
    id: data.id,
    workspaceId: data.workspaceId,
    channel: data.channel,
    target: targetOf(data.target),
    kind: data.kind,
    content: data.content,
    timeZone: data.timeZone,
    runAt: data.runAt.toISOString(),
    status: data.status,
    sentAt: data.sentAt ? data.sentAt.toISOString() : null,
    error: data.error,
    createdAt: data.createdAt.toISOString(),
  };
}

export interface ScheduledMessageRepository {
  insert(job: ScheduleJob): Promise<ScheduledMessage>;
  findInWorkspace(
    workspaceId: string,
    id: string,
  ): Promise<ScheduledMessage | null>;
  /** Scheduled jobs, soonest first, then recent failures. */
  listOpen(workspaceId: string): Promise<ScheduledMessage[]>;
  /** Only a scheduled row changes. Returns false when the id is missing or already left `scheduled`. */
  cancel(workspaceId: string, id: string): Promise<boolean>;
  markFailed(workspaceId: string, id: string, error: string): Promise<boolean>;
  /**
   * Marks a scheduled row failed and writes one inbox note.
   * Returns false when the row is missing or no longer scheduled.
   */
  failWithNotice(input: {
    workspaceId: string;
    messageId: string;
    error: string;
    notice: string;
  }): Promise<boolean>;
  /**
   * Marks the job sent and writes the inbox row in one transaction.
   * A canceled or already-sent job returns false and writes nothing.
   */
  completeDelivery(input: {
    workspaceId: string;
    messageId: string;
    body: string;
  }): Promise<boolean>;
}

export class DrizzleScheduledMessageRepository implements ScheduledMessageRepository {
  async insert(job: ScheduleJob): Promise<ScheduledMessage> {
    const row = {
      id: nanoid(),
      workspaceId: job.workspaceId,
      channel: job.channel,
      target: job.target,
      kind: job.kind,
      content: job.content,
      timeZone: job.timeZone,
      runAt: job.runAt,
      status: "scheduled" as const,
      sentAt: null,
      error: null,
      createdAt: new Date(),
    };
    await getDb().insert(scheduledMessages).values(row);
    return toMessage(row);
  }

  async findInWorkspace(
    workspaceId: string,
    id: string,
  ): Promise<ScheduledMessage | null> {
    const rows = await getDb()
      .select()
      .from(scheduledMessages)
      .where(
        and(
          eq(scheduledMessages.id, id),
          eq(scheduledMessages.workspaceId, workspaceId),
        ),
      )
      .limit(1);
    const row = rows[0];
    return row ? toMessage(row) : null;
  }

  async listOpen(workspaceId: string): Promise<ScheduledMessage[]> {
    const db = getDb();
    const limit = SCHEDULER_LIMITS.upcomingLimit;
    const [scheduled, failed] = await Promise.all([
      db
        .select()
        .from(scheduledMessages)
        .where(
          and(
            eq(scheduledMessages.workspaceId, workspaceId),
            eq(scheduledMessages.status, "scheduled"),
          ),
        )
        .orderBy(asc(scheduledMessages.runAt))
        .limit(limit),
      db
        .select()
        .from(scheduledMessages)
        .where(
          and(
            eq(scheduledMessages.workspaceId, workspaceId),
            eq(scheduledMessages.status, "failed"),
          ),
        )
        .orderBy(desc(scheduledMessages.createdAt))
        .limit(limit),
    ]);
    return [...scheduled, ...failed]
      .slice(0, limit)
      .map((row) => toMessage(row));
  }

  async cancel(workspaceId: string, id: string): Promise<boolean> {
    const rows = await getDb()
      .update(scheduledMessages)
      .set({ status: "canceled" })
      .where(
        and(
          eq(scheduledMessages.id, id),
          eq(scheduledMessages.workspaceId, workspaceId),
          eq(scheduledMessages.status, "scheduled"),
        ),
      )
      .returning({ id: scheduledMessages.id });
    return rows.length > 0;
  }

  async markFailed(
    workspaceId: string,
    id: string,
    error: string,
  ): Promise<boolean> {
    const rows = await getDb()
      .update(scheduledMessages)
      .set({ status: "failed", error: error.slice(0, 500) })
      .where(
        and(
          eq(scheduledMessages.id, id),
          eq(scheduledMessages.workspaceId, workspaceId),
          eq(scheduledMessages.status, "scheduled"),
        ),
      )
      .returning({ id: scheduledMessages.id });
    return rows.length > 0;
  }

  async failWithNotice(input: {
    workspaceId: string;
    messageId: string;
    error: string;
    notice: string;
  }): Promise<boolean> {
    const now = new Date();
    const error = input.error.replace(/\s+/g, " ").trim().slice(0, 500);
    const notice = input.notice.replace(/\s+/g, " ").trim().slice(0, 2_000);
    return await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(scheduledMessages)
        .set({
          status: "failed",
          error: error || "Could not send.",
        })
        .where(
          and(
            eq(scheduledMessages.id, input.messageId),
            eq(scheduledMessages.workspaceId, input.workspaceId),
            eq(scheduledMessages.status, "scheduled"),
          ),
        )
        .returning({ id: scheduledMessages.id });
      if (!updated[0]) return false;
      await tx.insert(deliveredMessages).values({
        id: nanoid(),
        workspaceId: input.workspaceId,
        scheduledMessageId: input.messageId,
        body: notice || error || "Could not send.",
        createdAt: now,
        readAt: null,
      });
      return true;
    });
  }

  async completeDelivery(input: {
    workspaceId: string;
    messageId: string;
    body: string;
  }): Promise<boolean> {
    const now = new Date();
    return await getDb().transaction(async (tx) => {
      const updated = await tx
        .update(scheduledMessages)
        .set({ status: "sent", sentAt: now, error: null })
        .where(
          and(
            eq(scheduledMessages.id, input.messageId),
            eq(scheduledMessages.workspaceId, input.workspaceId),
            eq(scheduledMessages.status, "scheduled"),
          ),
        )
        .returning({ id: scheduledMessages.id });
      if (!updated[0]) return false;
      await tx.insert(deliveredMessages).values({
        id: nanoid(),
        workspaceId: input.workspaceId,
        scheduledMessageId: input.messageId,
        body: input.body,
        createdAt: now,
        readAt: null,
      });
      return true;
    });
  }
}
