import { isWorkspaceId, workspaceIdFromInput } from "@/core/workspace";

import { parseTeamsCommand } from "./commands";
import {
  invalidWorkspaceMessage,
  linkedMessage,
  linkUsageMessage,
  missingWorkspaceMessage,
  statusMessage,
  unlinkedAckMessage,
  unlinkedMessage,
  uploadMessage,
} from "./messages";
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
  hasFiles: boolean;
  existing: TeamsConversationLink | null;
  conversation: TeamsConversationTarget;
  workspaces: {
    findById(id: string): Promise<{ id: string } | null>;
  };
  sheetNames(workspaceId: string): Promise<string[]>;
  links: TeamsConversationRepository;
  now?: Date;
}

/** Commands, file replies, and whether this conversation may call the agent. */
export async function resolveTeamsTurn(
  input: TeamsTurnInput,
): Promise<TeamsTurnResult> {
  const workspaceId = input.existing?.workspaceId ?? null;
  if (input.hasFiles) {
    return { action: "reply", text: uploadMessage(workspaceId) };
  }

  const command = parseTeamsCommand(input.text);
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
    await input.links.link({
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
    await input.links.unlink(input.conversation.conversationId);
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
