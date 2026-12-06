import "server-only";

import { after } from "next/server";

import { getChatAgent } from "@/core/chat-agent";
import { registerSchedulerChatTools } from "@/features/scheduler";
import {
  listWorkspaceSheetNames,
  registerSpreadsheetChatTools,
} from "@/features/spreadsheet";
import { getWorkspaceRepository } from "@/features/workspace";
import {
  receiveTeamsWebhook,
  setTeamsIncomingHandler,
  type TeamsReplySession,
} from "@/lib/clients/teams";
import { getRequestContext, logger, metrics } from "@/lib/observability";

import { resolveTeamsTurn } from "./resolve-teams-turn";
import { getTeamsConversationRepository } from "./teams-factory";

registerSpreadsheetChatTools();
registerSchedulerChatTools();

function requestId(): string {
  return getRequestContext()?.requestId ?? crypto.randomUUID();
}

function failureReply(id: string): string {
  return `Something went wrong while answering. Request id: ${id}`;
}

async function handleIncoming(session: TeamsReplySession): Promise<void> {
  const id = requestId();
  const links = getTeamsConversationRepository();
  const existing = await links.findByConversationId(
    session.target.conversationId,
  );
  const turn = await resolveTeamsTurn({
    text: session.text,
    hasFiles: session.hasFiles,
    existing,
    conversation: session.target,
    workspaces: getWorkspaceRepository(),
    sheetNames: listWorkspaceSheetNames,
    links,
  });
  logger.info("teams.message", {
    requestId: id,
    action: turn.action,
    linked: Boolean(existing) || turn.action === "agent",
  });
  metrics.increment("teams.messages", 1, { action: turn.action });

  if (turn.action === "ignore") return;
  if (turn.action === "reply") {
    await session.postMarkdown(turn.text);
    return;
  }

  try {
    await session.startTyping();
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.warn("teams.typing.failed", {
      requestId: id,
      error: { message: detail },
    });
  }

  try {
    const result = await getChatAgent().respond({
      messages: [{ role: "user", content: turn.text }],
      context: {
        requestId: id,
        channel: "teams",
        workspaceId: turn.workspaceId,
        deliveryTarget: { ...session.target },
        ...(session.userId ? { userId: session.userId } : {}),
      },
    });
    const text = (await result.stream.text).trim();
    await session.postMarkdown(text || failureReply(id));
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("teams.agent.failed", {
      requestId: id,
      error: { message: detail },
    });
    try {
      await session.postMarkdown(failureReply(id));
    } catch (postError) {
      const postDetail =
        postError instanceof Error ? postError.message : "unknown";
      logger.error("teams.reply.failed", {
        requestId: id,
        error: { message: postDetail },
      });
    }
  }
}

/** JWT-authenticated Teams webhook. Business logic stays out of the route. */
export function handleTeamsWebhook(request: Request): Promise<Response> {
  setTeamsIncomingHandler((session) => handleIncoming(session));
  return receiveTeamsWebhook(request, (task) => {
    after(() => task);
  });
}
