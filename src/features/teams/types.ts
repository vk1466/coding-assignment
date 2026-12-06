import { z } from "zod";

export const TeamsConversationTargetSchema = z.object({
  serviceUrl: z.string().trim().min(1).max(500),
  conversationId: z.string().trim().min(1).max(500),
  tenantId: z.string().trim().min(1).max(100),
  botId: z.string().trim().min(1).max(200),
});

export type TeamsConversationTarget = z.infer<
  typeof TeamsConversationTargetSchema
>;

export interface TeamsConversationLink extends TeamsConversationTarget {
  workspaceId: string;
  linkedAt: Date;
}

export interface TeamsConversationRepository {
  findByConversationId(
    conversationId: string,
  ): Promise<TeamsConversationLink | null>;
  link(link: TeamsConversationLink): Promise<void>;
  unlink(conversationId: string): Promise<boolean>;
}
