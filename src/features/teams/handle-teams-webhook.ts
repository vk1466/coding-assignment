import "server-only";

import { after } from "next/server";

import { getChatAgent } from "@/core/chat-agent";
import { getConversationHistoryRepository } from "@/features/conversation";
import { registerSchedulerChatTools } from "@/features/scheduler";
import {
  fileTooLargeMessage,
  getSpreadsheetService,
  listWorkspaceSheetNames,
  registerSpreadsheetChatTools,
  SPREADSHEET_LIMITS,
  SpreadsheetUserError,
} from "@/features/spreadsheet";
import { createWorkspace, getWorkspaceRepository } from "@/features/workspace";
import {
  downloadTeamsFile,
  receiveTeamsWebhook,
  setTeamsIncomingHandler,
  TeamsFileTooLargeError,
  type TeamsReplySession,
} from "@/lib/clients/teams";
import { getRequestContext, logger, metrics } from "@/lib/observability";

import { acceptTeamsUpload } from "./accept-teams-upload";
import { answerTeamsTurn } from "./answer-teams-turn";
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

async function postFailure(
  session: TeamsReplySession,
  id: string,
): Promise<void> {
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

async function openWorkspace(): Promise<{ id: string }> {
  return createWorkspace(getWorkspaceRepository());
}

async function downloadUpload(file: {
  downloadUrl: string;
}): Promise<Uint8Array> {
  try {
    return await downloadTeamsFile({
      downloadUrl: file.downloadUrl,
      maxBytes: SPREADSHEET_LIMITS.maxBytes,
    });
  } catch (error) {
    if (error instanceof TeamsFileTooLargeError) {
      throw new SpreadsheetUserError(
        fileTooLargeMessage(error.byteLength),
        400,
      );
    }
    throw error;
  }
}

async function handleIncoming(session: TeamsReplySession): Promise<void> {
  const id = requestId();
  const links = getTeamsConversationRepository();
  const existing = await links.findByConversationId(
    session.target.conversationId,
  );
  if (session.files.length > 0) {
    logger.info("teams.message", {
      requestId: id,
      action: "upload",
      linked: Boolean(existing),
      scope: session.scope,
    });
    metrics.increment("teams.messages", 1, { action: "upload" });
    try {
      const text = await acceptTeamsUpload({
        scope: session.scope,
        files: session.files,
        existing,
        conversation: session.target,
        links,
        createWorkspace: openWorkspace,
        download: downloadUpload,
        upload: (file) => getSpreadsheetService().upload(file),
      });
      await session.postMarkdown(text);
    } catch (error) {
      const detail = error instanceof Error ? error.message : "unknown";
      logger.error("teams.upload.failed", {
        requestId: id,
        error: { message: detail },
      });
      await postFailure(session, id);
    }
    return;
  }
  let turn: Awaited<ReturnType<typeof resolveTeamsTurn>>;
  try {
    turn = await resolveTeamsTurn({
      text: session.text,
      existing,
      conversation: session.target,
      workspaces: getWorkspaceRepository(),
      sheetNames: listWorkspaceSheetNames,
      links,
      createWorkspace: openWorkspace,
    });
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("teams.command.failed", {
      requestId: id,
      error: { message: detail },
    });
    await postFailure(session, id);
    return;
  }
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
    const text = await answerTeamsTurn({
      conversationId: session.target.conversationId,
      userText: turn.text,
      context: {
        requestId: id,
        channel: "teams",
        workspaceId: turn.workspaceId,
        deliveryTarget: { ...session.target },
        ...(session.userId ? { userId: session.userId } : {}),
      },
      history: getConversationHistoryRepository(),
      respond: (request) => getChatAgent().respond(request),
      fallbackText: failureReply(id),
    });
    await session.postMarkdown(text);
  } catch (error) {
    const detail = error instanceof Error ? error.message : "unknown";
    logger.error("teams.agent.failed", {
      requestId: id,
      error: { message: detail },
    });
    await postFailure(session, id);
  }
}

/** JWT-authenticated Teams webhook. Business logic stays out of the route. */
export function handleTeamsWebhook(request: Request): Promise<Response> {
  setTeamsIncomingHandler((session) => handleIncoming(session));
  return receiveTeamsWebhook(request, (task) => {
    after(() => task);
  });
}
