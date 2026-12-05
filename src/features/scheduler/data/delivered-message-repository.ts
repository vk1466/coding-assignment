import { and, count, desc, eq, isNull } from "drizzle-orm";

import { deliveredMessages, getDb } from "@/lib/clients/neon";

import { SCHEDULER_LIMITS } from "../limits";
import type { DeliveredMessage } from "../types";

function toDelivered(row: {
  id: string;
  workspaceId: string;
  scheduledMessageId: string;
  body: string;
  createdAt: Date;
  readAt: Date | null;
}): DeliveredMessage {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    scheduledMessageId: row.scheduledMessageId,
    body: row.body,
    createdAt: row.createdAt.toISOString(),
    readAt: row.readAt ? row.readAt.toISOString() : null,
  };
}

export interface DeliveredMessageRepository {
  listRecent(workspaceId: string): Promise<DeliveredMessage[]>;
  unreadCount(workspaceId: string): Promise<number>;
  markRead(workspaceId: string): Promise<void>;
}

export class DrizzleDeliveredMessageRepository implements DeliveredMessageRepository {
  async listRecent(workspaceId: string): Promise<DeliveredMessage[]> {
    const rows = await getDb()
      .select()
      .from(deliveredMessages)
      .where(eq(deliveredMessages.workspaceId, workspaceId))
      .orderBy(desc(deliveredMessages.createdAt))
      .limit(SCHEDULER_LIMITS.deliveredLimit);
    return rows.map((row) => toDelivered(row));
  }

  async unreadCount(workspaceId: string): Promise<number> {
    const rows = await getDb()
      .select({ value: count() })
      .from(deliveredMessages)
      .where(
        and(
          eq(deliveredMessages.workspaceId, workspaceId),
          isNull(deliveredMessages.readAt),
        ),
      );
    return rows[0]?.value ?? 0;
  }

  async markRead(workspaceId: string): Promise<void> {
    await getDb()
      .update(deliveredMessages)
      .set({ readAt: new Date() })
      .where(
        and(
          eq(deliveredMessages.workspaceId, workspaceId),
          isNull(deliveredMessages.readAt),
        ),
      );
  }
}
