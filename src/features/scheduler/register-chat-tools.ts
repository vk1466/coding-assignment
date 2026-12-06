import "server-only";

import { type ChatContext, registerChatToolFactory } from "@/core/chat-agent";

import { createSchedulerChatTools } from "./chat-tools";
import {
  getMessageScheduler,
  getScheduledMessageRepository,
} from "./scheduler-factory";

function schedulerChatToolFactory(context: ChatContext) {
  if (context.source === "schedule") return {};
  return createSchedulerChatTools({
    workspaceId: context.workspaceId,
    channel: context.channel,
    timeZone: context.timeZone,
    deliveryTarget: context.deliveryTarget ?? null,
    scheduler: getMessageScheduler(),
    messages: getScheduledMessageRepository(),
  });
}

/** Idempotent. The web chat route calls this; a Teams route should too. */
export function registerSchedulerChatTools(): void {
  registerChatToolFactory(schedulerChatToolFactory, "scheduler");
}
