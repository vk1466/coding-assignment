import { isWorkspaceId, workspaceIdFromInput } from "@/core/workspace";

import { parseTeamsCommand } from "./commands";
import {
  filesMessage,
  freshWorkspaceMessage,
  helpMessage,
  invalidOpenMessage,
  openedWorkspaceMessage,
  type TeamsListedSheet,
  unlinkedMessage,
} from "./teams-replies";
import type {
  TeamsConversationLink,
  TeamsConversationRepository,
  TeamsConversationTarget,
} from "./types";

export type TeamsCommandName = "new" | "files" | "open" | "help";

export type TeamsCommandOutcome = "ok" | "invalid" | "unlinked";

export type TeamsTurnResult =
  | { action: "ignore" }
  | {
      action: "reply";
      text: string;
      command?: { name: TeamsCommandName; outcome: TeamsCommandOutcome };
    }
  | { action: "agent"; workspaceId: string; text: string };

export interface TeamsTurnInput {
  text: string;
  existing: TeamsConversationLink | null;
  conversation: TeamsConversationTarget;
  workspaces: {
    findById(id: string): Promise<{ id: string } | null>;
  };
  sheets(workspaceId: string): Promise<TeamsListedSheet[]>;
  teamsConversations: TeamsConversationRepository;
  createWorkspace: () => Promise<{ id: string }>;
  now?: Date;
}

function reply(
  text: string,
  name: TeamsCommandName,
  outcome: TeamsCommandOutcome,
): TeamsTurnResult {
  return { action: "reply", text, command: { name, outcome } };
}

/** Commands run before the agent. Anything else is a normal question. */
export async function resolveTeamsTurn(
  input: TeamsTurnInput,
): Promise<TeamsTurnResult> {
  const command = parseTeamsCommand(input.text);
  if (command.type === "new") {
    const previousId = input.existing?.workspaceId ?? null;
    const created = await input.createWorkspace();
    await input.teamsConversations.link({
      ...input.conversation,
      workspaceId: created.id,
      linkedAt: input.now ?? new Date(),
    });
    return reply(freshWorkspaceMessage(created.id, previousId), "new", "ok");
  }

  if (command.type === "files") {
    if (!input.existing) {
      return reply(unlinkedMessage(), "files", "unlinked");
    }
    const sheets = await input.sheets(input.existing.workspaceId);
    return reply(filesMessage(sheets), "files", "ok");
  }

  if (command.type === "open") {
    const id = workspaceIdFromInput(command.link);
    if (!isWorkspaceId(id)) {
      return reply(invalidOpenMessage(), "open", "invalid");
    }
    const workspace = await input.workspaces.findById(id);
    if (!workspace) {
      return reply(invalidOpenMessage(), "open", "invalid");
    }
    await input.teamsConversations.link({
      ...input.conversation,
      workspaceId: id,
      linkedAt: input.now ?? new Date(),
    });
    const sheets = await input.sheets(id);
    return reply(openedWorkspaceMessage(sheets), "open", "ok");
  }

  if (command.type === "help") {
    return reply(helpMessage(), "help", "ok");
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
