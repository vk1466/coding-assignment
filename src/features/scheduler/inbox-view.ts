import { z } from "zod";

import type { DeliveredMessage, ScheduledMessage } from "./types";

export const inboxSnapshotSchema = z.object({
  unreadCount: z.number().int().nonnegative(),
  delivered: z.array(
    z.object({
      id: z.string(),
      body: z.string(),
      createdAt: z.string(),
      readAt: z.string().nullable(),
    }),
  ),
  upcoming: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["text", "prompt"]),
      content: z.string(),
      runAt: z.string(),
      timeZone: z.string(),
      status: z.enum(["scheduled", "failed"]),
      error: z.string().nullable(),
    }),
  ),
});

export type InboxView = z.infer<typeof inboxSnapshotSchema>;

export function toInboxView(input: {
  unreadCount: number;
  delivered: DeliveredMessage[];
  upcoming: ScheduledMessage[];
}): InboxView {
  const scheduled = input.upcoming
    .filter((message) => message.status === "scheduled")
    .sort((left, right) => left.runAt.localeCompare(right.runAt));
  const failed = input.upcoming.filter(
    (message) => message.status === "failed",
  );
  return {
    unreadCount: input.unreadCount,
    delivered: input.delivered.map((message) => ({
      id: message.id,
      body: message.body,
      createdAt: message.createdAt,
      readAt: message.readAt,
    })),
    upcoming: [...scheduled, ...failed].map((message) => ({
      id: message.id,
      kind: message.kind,
      content: message.content,
      runAt: message.runAt,
      timeZone: message.timeZone,
      status: message.status === "failed" ? "failed" : "scheduled",
      error: message.error,
    })),
  };
}
