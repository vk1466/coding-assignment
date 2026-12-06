import { type Channel, CHANNELS } from "@/core/channels";

export const DELIVERY_CHANNELS = CHANNELS;
export type DeliveryChannel = Channel;

export const MESSAGE_KINDS = ["text", "prompt"] as const;
export type MessageKind = (typeof MESSAGE_KINDS)[number];

export const SCHEDULE_STATUSES = [
  "scheduled",
  "sent",
  "canceled",
  "failed",
] as const;
export type ScheduleStatus = (typeof SCHEDULE_STATUSES)[number];

/**
 * One-time job. `target` is null on the web. Teams stores a conversation
 * reference: serviceUrl, conversationId, tenantId, and botId. A recurrence
 * rule would sit beside `runAt`.
 */
export interface ScheduleJob {
  workspaceId: string;
  channel: DeliveryChannel;
  target: Record<string, unknown> | null;
  kind: MessageKind;
  content: string;
  timeZone: string;
  runAt: Date;
}

export interface ScheduledMessage {
  id: string;
  workspaceId: string;
  channel: DeliveryChannel;
  target: Record<string, unknown> | null;
  kind: MessageKind;
  content: string;
  timeZone: string;
  runAt: string;
  status: ScheduleStatus;
  sentAt: string | null;
  error: string | null;
  createdAt: string;
}

export interface DeliveredMessage {
  id: string;
  workspaceId: string;
  scheduledMessageId: string;
  body: string;
  createdAt: string;
  readAt: string | null;
}

export interface InboxSnapshot {
  unreadCount: number;
  delivered: DeliveredMessage[];
  upcoming: ScheduledMessage[];
}
