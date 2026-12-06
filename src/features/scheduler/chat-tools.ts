import { z } from "zod";

import type { ChatChannel } from "@/core/chat-agent";
import { toPublicText } from "@/core/public-error";
import { defineChatTool, type ToolSet } from "@/lib/clients/ai-gateway";

import type { ScheduledMessageRepository } from "./data/scheduled-message-repository";
import { SchedulerUserError, ScheduleValidationError } from "./errors";
import { SCHEDULER_LIMITS } from "./limits";
import type { MessageScheduler } from "./message-scheduler";
import { formatInTimeZone, resolveRunAt } from "./schedule-time";
import type { DeliveryChannel, MessageKind, ScheduledMessage } from "./types";

const scheduleInput = z.object({
  when: z.string().trim().min(1).max(64),
  kind: z.enum(["text", "prompt"]),
  content: z.string().trim().min(1).max(SCHEDULER_LIMITS.maxContentChars),
});

function toolError(error: unknown): Error {
  if (
    error instanceof ScheduleValidationError ||
    error instanceof SchedulerUserError
  ) {
    return new Error(error.message);
  }
  return new Error("Could not update that scheduled message.");
}

function summarize(message: ScheduledMessage) {
  return {
    id: message.id,
    status: message.status,
    kind: message.kind,
    content: message.content,
    runAt: message.runAt,
    timeZone: message.timeZone,
    localTime: formatInTimeZone(new Date(message.runAt), message.timeZone),
    error: message.error
      ? toPublicText(message.error, "Could not send.")
      : null,
  };
}

export function createSchedulerChatTools(input: {
  workspaceId: string;
  channel: ChatChannel;
  timeZone: string | undefined;
  /** Conversation reference for Teams. Null on the web. */
  deliveryTarget?: Record<string, unknown> | null;
  scheduler: MessageScheduler;
  messages: ScheduledMessageRepository;
  now?: Date;
}) {
  const { workspaceId, scheduler, messages } = input;
  const channel: DeliveryChannel = input.channel;
  const now = input.now ?? new Date();

  return {
    scheduleMessage: defineChatTool({
      description:
        "Schedule a one-time message in this workspace. when is an ISO-8601 datetime (include an offset or Z, or a local time in the user's timezone). kind text sends content as written. kind prompt answers content from the spreadsheets when it is due. Returns localTime and timeZone to confirm to the user. Rejects the past and times more than 30 days away.",
      inputSchema: scheduleInput,
      execute: async ({ when, kind, content }) => {
        try {
          if (!input.timeZone) {
            throw new ScheduleValidationError(
              "A timezone is required. Ask the user for an IANA timezone such as America/Los_Angeles.",
            );
          }
          const runAt = resolveRunAt(when, input.timeZone, now);
          const saved = await scheduler.schedule({
            workspaceId,
            channel,
            target: input.deliveryTarget ?? null,
            kind: kind satisfies MessageKind,
            content,
            timeZone: input.timeZone,
            runAt,
          });
          return summarize(saved);
        } catch (error) {
          throw toolError(error);
        }
      },
    }),
    listScheduledMessages: defineChatTool({
      description:
        "List this workspace's upcoming scheduled messages and recent ones that failed to send. Each item includes id, localTime, timeZone, kind, and content.",
      inputSchema: z.object({}),
      execute: async () => {
        const rows = await messages.listOpen(workspaceId);
        return { messages: rows.map((row) => summarize(row)) };
      },
    }),
    cancelScheduledMessage: defineChatTool({
      description:
        "Cancel a scheduled message by id from listScheduledMessages. Only a message that has not been sent can be canceled.",
      inputSchema: z.object({ id: z.string().trim().min(1).max(64) }),
      execute: async ({ id }) => {
        try {
          const canceled = await scheduler.cancel(workspaceId, id);
          return summarize(canceled);
        } catch (error) {
          throw toolError(error);
        }
      },
    }),
  } satisfies ToolSet;
}
