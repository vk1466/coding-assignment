import type { Channel } from "@/core/channels";
import {
  buildTurnSnapshot,
  DECISION_TIMEOUT_MS,
  type DecisionBadge,
  decisionBadgeFor,
  decisionHints,
  type DecisionMaker,
  type IntentDecision,
  type ToolSelection,
  toolSelectionFor,
} from "@/core/decisions";
import type {
  AiGatewayClient,
  ModelMessage,
  StreamTextResponse,
  ToolSet,
  UIMessage,
} from "@/lib/clients/ai-gateway";
import { logger } from "@/lib/observability";

export type ChatChannel = Channel;

export interface ChatContext {
  requestId: string;
  channel: ChatChannel;
  workspaceId: string;
  userId?: string;
  /** IANA zone from the client, used to resolve scheduled times. */
  timeZone?: string;
  /** Scheduled prompt runs must not schedule more messages. */
  source?: "chat" | "schedule";
  /**
   * Where a scheduled message from this turn is delivered.
   * The web channel leaves this unset. Teams passes a conversation reference.
   */
  deliveryTarget?: Record<string, unknown> | null;
}

export interface ChatRequest {
  messages: ModelMessage[] | UIMessage[];
  context: ChatContext;
  /** Cancels the in-flight model call (web "Stop" button). */
  abortSignal?: AbortSignal;
}

/**
 * Channel-agnostic chat agent. Does not know whether it is answering on the
 * web or in Teams — the channel feature is responsible for wiring up
 * transport + persistence and calling `respond`.
 */
export interface ChatAgentResult {
  stream: StreamTextResponse;
  /** Present when Jev gated the turn. The channel attaches it to the assistant message. */
  decision: DecisionBadge | null;
}

export interface ChatAgent {
  respond(request: ChatRequest): Promise<ChatAgentResult>;
}

export type ChatToolFactory = (context: ChatContext) => ToolSet;

export type ChatToolGroup = "spreadsheet" | "scheduler";

/** `"all"` keeps every registered tool. An empty list gives the model none. */
export type ChatToolGroups = readonly ChatToolGroup[] | "all";

export type ChatToolBuilder = (
  context: ChatContext,
  groups: ChatToolGroups,
) => ToolSet;

/** Shown instead of a model turn when the workspace has no sheet to query. */
export const EMPTY_WORKSPACE_REPLY =
  "Upload a CSV or Excel file first. After that, I can answer questions about the sheet or schedule a one-time message.";

export interface ChatAgentConfig {
  aiClient: AiGatewayClient;
  /** A function is called per request so the clock and timezone stay current. */
  systemPrompt: string | ((context: ChatContext) => string);
  /** Built per request so tools can close over workspaceId. */
  createTools?: ChatToolBuilder;
  /** When omitted, the turn is not gated. */
  decisions?: DecisionMaker;
}

function baseInstructions(
  systemPrompt: ChatAgentConfig["systemPrompt"],
  context: ChatContext,
): string {
  return typeof systemPrompt === "function"
    ? systemPrompt(context)
    : systemPrompt;
}

function withHints(base: string, hints: readonly string[]): string {
  if (hints.length === 0) return base;
  return `${base}\n\n${hints.join("\n")}`;
}

function asksAboutSheets(intent: IntentDecision): boolean {
  return (
    !intent.passThrough &&
    intent.sheets.length === 0 &&
    (intent.intent === "spreadsheet_question" || intent.intent === "unclear")
  );
}

function toToolGroups(selection: ToolSelection): ChatToolGroups {
  if (selection === "all") return "all";
  if (selection === "spreadsheet") return ["spreadsheet"];
  if (selection === "scheduler") return ["scheduler"];
  return [];
}

function withDeadline<T>(work: Promise<T>, signal: AbortSignal): Promise<T> {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (action: () => void): void => {
      if (settled) return;
      settled = true;
      signal.removeEventListener("abort", onAbort);
      action();
    };
    const onAbort = (): void => {
      const reason: unknown = signal.reason;
      finish(() => {
        reject(
          reason instanceof Error ? reason : new Error("Decision aborted"),
        );
      });
    };
    if (signal.aborted) onAbort();
    else signal.addEventListener("abort", onAbort, { once: true });
    work.then(
      (value) => {
        finish(() => {
          resolve(value);
        });
      },
      (error: unknown) => {
        finish(() => {
          reject(error instanceof Error ? error : new Error(String(error)));
        });
      },
    );
  });
}

export function createChatAgent(config: ChatAgentConfig): ChatAgent {
  const { aiClient, systemPrompt, createTools, decisions } = config;

  function stream(input: {
    messages: ModelMessage[] | UIMessage[];
    context: ChatContext;
    abortSignal?: AbortSignal;
    instructions: string;
    groups: ChatToolGroups;
    decision: DecisionBadge | null;
  }): Promise<ChatAgentResult> {
    return aiClient
      .streamText({
        messages: input.messages,
        instructions: input.instructions,
        requestId: input.context.requestId,
        tools: createTools?.(input.context, input.groups),
        ...(input.abortSignal ? { abortSignal: input.abortSignal } : {}),
      })
      .then((streamResult) => ({
        stream: streamResult,
        decision: input.decision,
      }));
  }

  return {
    async respond({ messages, context, abortSignal }) {
      const base = baseInstructions(systemPrompt, context);
      if (!decisions || context.source === "schedule") {
        return stream({
          messages,
          context,
          instructions: base,
          groups: "all",
          decision: null,
          ...(abortSignal ? { abortSignal } : {}),
        });
      }

      const snapshot = buildTurnSnapshot(messages);
      if (snapshot.latestUserMessage.length === 0) {
        return stream({
          messages,
          context,
          instructions: base,
          groups: "all",
          decision: null,
          ...(abortSignal ? { abortSignal } : {}),
        });
      }

      const timeout = AbortSignal.timeout(DECISION_TIMEOUT_MS);
      const signal = abortSignal
        ? AbortSignal.any([abortSignal, timeout])
        : timeout;
      const decisionInput = {
        requestId: context.requestId,
        workspaceId: context.workspaceId,
        latestUserMessage: snapshot.latestUserMessage,
        recentTurns: snapshot.recentTurns,
        abortSignal: signal,
      };
      try {
        const intent = await withDeadline(
          decisions.routeIntent(decisionInput),
          signal,
        );
        const answerability = intent.passThrough
          ? { applies: false as const }
          : await withDeadline(
              decisions.checkAnswerable(decisionInput),
              signal,
            );
        logger.info("decision.route", {
          requestId: context.requestId,
          intent: intent.passThrough ? "pass_through" : intent.intent,
          confidence: intent.confidence,
          answerability: answerability.applies
            ? answerability.status
            : "skipped",
        });
        const hasHistory = snapshot.recentTurns.length > 0;
        if (asksAboutSheets(intent)) {
          logger.info("chat.empty_workspace", {
            requestId: context.requestId,
            intent: intent.intent,
          });
          return {
            stream: await aiClient.streamFixedText({
              text: EMPTY_WORKSPACE_REPLY,
              requestId: context.requestId,
            }),
            decision: decisionBadgeFor(intent),
          };
        }
        return await stream({
          messages,
          context,
          instructions: withHints(
            base,
            decisionHints(intent, answerability, { hasHistory }),
          ),
          groups: toToolGroups(
            toolSelectionFor(intent, answerability, { hasHistory }),
          ),
          decision: decisionBadgeFor(intent),
          ...(abortSignal ? { abortSignal } : {}),
        });
      } catch (error) {
        if (abortSignal?.aborted) throw error;
        const reason = timeout.aborted
          ? "timeout"
          : error instanceof Error
            ? error.name
            : "error";
        logger.warn("decision.passthrough", {
          requestId: context.requestId,
          reason,
        });
        return stream({
          messages,
          context,
          instructions: base,
          groups: "all",
          decision: null,
          ...(abortSignal ? { abortSignal } : {}),
        });
      }
    },
  };
}
