import { eq } from "drizzle-orm";
import { z } from "zod";

import { getDb, teamsConversations } from "@/lib/clients/neon";

import {
  type TeamsConversationLink,
  type TeamsConversationRepository,
  TeamsConversationTargetSchema,
} from "../types";

const RowSchema = TeamsConversationTargetSchema.extend({
  workspaceId: z.string().min(1),
  linkedAt: z.date(),
});

function toLink(row: unknown): TeamsConversationLink {
  const parsed = RowSchema.safeParse(row);
  if (!parsed.success) {
    throw new Error("Stored Teams conversation link is invalid.");
  }
  return parsed.data;
}

export class DrizzleTeamsConversationRepository implements TeamsConversationRepository {
  async findByConversationId(
    conversationId: string,
  ): Promise<TeamsConversationLink | null> {
    const rows = await getDb()
      .select()
      .from(teamsConversations)
      .where(eq(teamsConversations.conversationId, conversationId))
      .limit(1);
    const row = rows[0];
    return row ? toLink(row) : null;
  }

  async link(link: TeamsConversationLink): Promise<void> {
    await getDb()
      .insert(teamsConversations)
      .values({
        conversationId: link.conversationId,
        workspaceId: link.workspaceId,
        serviceUrl: link.serviceUrl,
        tenantId: link.tenantId,
        botId: link.botId,
        linkedAt: link.linkedAt,
      })
      .onConflictDoUpdate({
        target: teamsConversations.conversationId,
        set: {
          workspaceId: link.workspaceId,
          serviceUrl: link.serviceUrl,
          tenantId: link.tenantId,
          botId: link.botId,
          linkedAt: link.linkedAt,
        },
      });
  }

  async unlink(conversationId: string): Promise<boolean> {
    const rows = await getDb()
      .delete(teamsConversations)
      .where(eq(teamsConversations.conversationId, conversationId))
      .returning({ conversationId: teamsConversations.conversationId });
    return rows.length > 0;
  }
}
