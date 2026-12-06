import { createMemoryState } from "@chat-adapter/state-memory";
import {
  createTeamsAdapter,
  decodeThreadId,
  type TeamsAdapterConfig,
} from "@chat-adapter/teams";
import { postTeamsMessage } from "@chat-adapter/teams/api";
import {
  Chat,
  type Logger as ChatLogger,
  type Message,
  type Thread,
} from "chat";

import { env } from "@/lib/config/env";
import { logger } from "@/lib/observability";

import {
  type TeamsChatScope,
  teamsChatScope,
  type TeamsInboundFile,
  teamsInboundFiles,
} from "./teams-files";

/** Conversation reference stored on a Teams schedule and on the link row. */
export interface TeamsConversationAddress {
  serviceUrl: string;
  conversationId: string;
  tenantId: string;
  botId: string;
}

export interface TeamsReplySession {
  text: string;
  scope: TeamsChatScope;
  files: TeamsInboundFile[];
  userId?: string;
  target: TeamsConversationAddress;
  startTyping(): Promise<void>;
  postMarkdown(markdown: string): Promise<void>;
}

export type TeamsIncomingHandler = (
  session: TeamsReplySession,
) => Promise<void>;

export interface TeamsBotConfig {
  appId: string;
  appPassword: string;
  tenantId: string;
}

/**
 * The three Developer Portal values, mapped onto the adapter's app id,
 * client secret, and tenant. Null when any one is missing so the web app
 * still boots.
 */
export function readTeamsBotConfig(): TeamsBotConfig | null {
  const appId = env.TEAMS_BOT_APP_ID;
  const appPassword = env.TEAMS_BOT_APP_PASSWORD;
  const tenantId = env.TEAMS_BOT_TENANT_ID;
  if (!appId || !appPassword || !tenantId) return null;
  return { appId, appPassword, tenantId };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringField(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : undefined;
}

function addressFrom(
  threadId: string,
  raw: unknown,
  config: TeamsBotConfig,
): TeamsConversationAddress | null {
  let decoded: { conversationId: string; serviceUrl: string };
  try {
    decoded = decodeThreadId(threadId);
  } catch {
    return null;
  }
  if (!decoded.conversationId || !decoded.serviceUrl) return null;
  const activity = isRecord(raw) ? raw : {};
  const conversation = isRecord(activity.conversation)
    ? activity.conversation
    : {};
  const channelData = isRecord(activity.channelData)
    ? activity.channelData
    : {};
  const tenant = isRecord(channelData.tenant) ? channelData.tenant : {};
  const recipient = isRecord(activity.recipient) ? activity.recipient : {};
  return {
    serviceUrl: decoded.serviceUrl,
    conversationId: decoded.conversationId,
    tenantId:
      stringField(conversation.tenantId) ??
      stringField(tenant.id) ??
      config.tenantId,
    botId: stringField(recipient.id) ?? config.appId,
  };
}

function sdkLogger(): ChatLogger {
  const write = (level: "info" | "warn" | "error", message: string): void => {
    logger[level]("teams.sdk", { detail: message });
  };
  const bridge: ChatLogger = {
    child() {
      return bridge;
    },
    debug() {
      return undefined;
    },
    info(message) {
      write("info", message);
    },
    warn(message) {
      write("warn", message);
    },
    error(message) {
      write("error", message);
    },
  };
  return bridge;
}

async function onIncoming(
  handler: TeamsIncomingHandler,
  thread: Thread,
  message: Message,
): Promise<void> {
  if (message.author.isMe || message.author.isBot === true) return;
  const config = readTeamsBotConfig();
  if (!config) return;
  const target = addressFrom(thread.id, message.raw, config);
  if (!target) {
    logger.warn("teams.conversation.missing");
    return;
  }
  await handler({
    text: message.text,
    scope: teamsChatScope(thread.id, message.raw),
    files: teamsInboundFiles(message.raw),
    ...(message.author.userId === "unknown"
      ? {}
      : { userId: message.author.userId }),
    target,
    startTyping: () => thread.startTyping(),
    postMarkdown: async (markdown: string) => {
      const body = markdown.trim();
      if (!body) return;
      await thread.post({ markdown: body });
    },
  });
}

function buildChat(config: TeamsBotConfig, handler: TeamsIncomingHandler) {
  const created = new Chat({
    userName: "Bubblegum",
    logger: "silent",
    adapters: {
      teams: createTeamsAdapter({
        appId: config.appId,
        appPassword: config.appPassword,
        appTenantId: config.tenantId,
        appType: "SingleTenant",
        logger: sdkLogger(),
      } satisfies TeamsAdapterConfig),
    },
    state: createMemoryState(),
  });
  created.onDirectMessage((thread, message) =>
    onIncoming(handler, thread, message),
  );
  created.onNewMention((thread, message) =>
    onIncoming(handler, thread, message),
  );
  return created;
}

let chat: ReturnType<typeof buildChat> | undefined;

function getChat(
  config: TeamsBotConfig,
  handler: TeamsIncomingHandler,
): ReturnType<typeof buildChat> {
  chat ??= buildChat(config, handler);
  return chat;
}

/**
 * Bot Framework webhook. The adapter validates the inbound JWT and returns
 * 401 when the token is missing or rejected. Without credentials this returns
 * 401 before the adapter starts, so the rest of the app stays up.
 */
export async function receiveTeamsWebhook(
  request: Request,
  options: {
    onIncoming: TeamsIncomingHandler;
    waitUntil: (task: Promise<unknown>) => void;
  },
): Promise<Response> {
  const config = readTeamsBotConfig();
  if (!config) return new Response(null, { status: 401 });
  return getChat(config, options.onIncoming).webhooks.teams(request, {
    waitUntil: options.waitUntil,
  });
}

/** Proactive Teams post from a stored conversation reference. */
export async function sendTeamsMarkdown(
  target: TeamsConversationAddress,
  markdown: string,
): Promise<void> {
  const config = readTeamsBotConfig();
  if (!config) {
    throw new Error("Teams bot credentials are not configured.");
  }
  const body = markdown.trim();
  if (!body) {
    throw new Error("Teams message body is empty.");
  }
  await postTeamsMessage({
    credentials: {
      appId: config.appId,
      appPassword: config.appPassword,
      tenantId: config.tenantId,
    },
    conversationId: target.conversationId,
    serviceUrl: target.serviceUrl,
    markdownText: body,
  });
}
