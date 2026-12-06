import { isWorkspaceId, workspaceIdFromInput } from "@/core/workspace";

import { parseTeamsCommand } from "./commands";
import {
  createdWorkspaceMessage,
  invalidWorkspaceMessage,
  linkedMessage,
  linkUsageMessage,
  missingWorkspaceMessage,
  statusMessage,
  unlinkedAckMessage,
  unlinkedMessage,
} from "./teams-replies";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "./types";

export type TeamsTurnResult =
  | { action: "ignore" }
  | { action: "reply"; text: string }
  | { action: "agent"; workspaceId: string; text: string };

export interface TeamsTurnInput {
  text: string;
  existing: TeamsConversationLink | null;
  conversation: TeamsConversationTarget;
  workspaces: {
    findById(id: string): Promise<{ id: string } | null>;
  };
  sheetNames(workspaceId: string): Promise<string[]>;
  teamsConversations: TeamsConversationRepository;
  createWorkspace: () => Promise<{ id: string }>;
  now?: Date;
}

/** Commands, and whether this conversation may call the agent. */
export async function resolveTeamsTurn(
  input: TeamsTurnInput,
): Promise<TeamsTurnResult> {
  const command = parseTeamsCommand(input.text);
  if (command.type === "new") {
    const created = await input.createWorkspace();
    await input.teamsConversations.link({
      ...input.conversation,
      workspaceId: created.id,
      linkedAt: input.now ?? new Date(),
    });
    return {
      action: "reply",
      text: createdWorkspaceMessage(
        created.id,
        input.existing?.workspaceId ?? null,
        command.name,
      ),
    };
  }

  if (command.type === "link") {
    if (!command.workspace) {
      return { action: "reply", text: linkUsageMessage() };
    }
    const id = workspaceIdFromInput(command.workspace);
    if (!isWorkspaceId(id)) {
      return { action: "reply", text: invalidWorkspaceMessage() };
    }
    const workspace = await input.workspaces.findById(id);
    if (!workspace) {
      return { action: "reply", text: missingWorkspaceMessage() };
    }
    await input.teamsConversations.link({
      ...input.conversation,
      workspaceId: id,
      linkedAt: input.now ?? new Date(),
    });
    const sheets = await input.sheetNames(id);
    return { action: "reply", text: linkedMessage(id, sheets) };
  }

  if (command.type === "unlink") {
    if (!input.existing) {
      return { action: "reply", text: unlinkedMessage() };
    }
    await input.teamsConversations.unlink(input.conversation.conversationId);
    return { action: "reply", text: unlinkedAckMessage() };
  }

  if (command.type === "help") {
    if (!input.existing) {
      return { action: "reply", text: unlinkedMessage() };
    }
    const sheets = await input.sheetNames(input.existing.workspaceId);
    return {
      action: "reply",
      text: statusMessage(input.existing.workspaceId, sheets),
    };
  }

  if (command.text.length === 0) {
    return input.existing
      ? { action: "ignore" }
      : { action: "reply", text: unlinkedMessage() };
  }

  if (!input.existing) {
    return { action: "reply", text: unlinkedMessage() };
  }

  return {
    action: "agent",
    workspaceId: input.existing.workspaceId,
    text: command.text,
  };
}
