import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  gateway,
  type LanguageModelUsage,
  type ModelMessage,
  stepCountIs,
  type StopCondition,
  streamText,
  type ToolSet,
  toUIMessageStream,
  type UIMessage,
} from "ai";

import { env } from "@/lib/config/env";
import {
  logger,
  metrics,
  type MetricTags,
  withSpan,
} from "@/lib/observability";

export type StreamTextResponse = ReturnType<typeof streamText>;

/**
 * Minimal, channel-agnostic AI client surface. Features and the core chat
 * agent depend on this interface — never on `ai` or `@ai-sdk/*` directly.
 */
export interface StreamTextOptions {
  /** Either channel-neutral model messages or AI SDK UI messages. */
  messages: ModelMessage[] | UIMessage[];
  /** System prompt / instructions. */
  instructions?: string;
  /** Request-scoped id for log/metric correlation. */
  requestId?: string;
  /** Pluggable tool registry (empty by default). */
  tools?: ToolSet;
  /** Optional model override; defaults to env.AI_MODEL. */
  model?: string;
  /** Abort signal to cancel the upstream model call. */
  abortSignal?: AbortSignal;
}

export interface AiGatewayClient {
  /** Streaming chat completion. Returns the AI SDK stream result. */
  streamText(options: StreamTextOptions): Promise<StreamTextResponse>;
}

function toModelMessages(
  messages: ModelMessage[] | UIMessage[],
): Promise<ModelMessage[]> | ModelMessage[] {
  const first = messages[0];
  if (!first) return [];
  // UIMessage carries a `parts` array; ModelMessage carries `content`.
  if ("parts" in first) {
    return convertToModelMessages(messages as UIMessage[]);
  }
  return messages as ModelMessage[];
}

function activeTools(tools: ToolSet | undefined): ToolSet | undefined {
  if (!tools || Object.keys(tools).length === 0) return undefined;
  return tools;
}

/** listSheets, query, one retry, then the answer, with a little room. */
const TOOL_LOOP_STEPS = 8;
const toolLoopStop: StopCondition<ToolSet> = stepCountIs(TOOL_LOOP_STEPS);

function recordTokenUsage(
  usage: LanguageModelUsage | undefined,
  tags: MetricTags,
): void {
  if (!usage) return;
  if (typeof usage.inputTokens === "number") {
    metrics.gauge("ai.tokens.input", usage.inputTokens, tags);
  }
  if (typeof usage.outputTokens === "number") {
    metrics.gauge("ai.tokens.output", usage.outputTokens, tags);
  }
  if (typeof usage.totalTokens === "number") {
    metrics.gauge("ai.tokens.total", usage.totalTokens, tags);
  }
}

class AiSdkGatewayClient implements AiGatewayClient {
  async streamText(options: StreamTextOptions): Promise<StreamTextResponse> {
    const modelId = options.model ?? env.AI_MODEL;
    const tags: MetricTags = { model: modelId };
    const started = Date.now();

    return withSpan(
      "ai.stream_text",
      { "ai.model": modelId, "ai.request_id": options.requestId ?? "" },
      async () => {
        metrics.increment("ai.requests", 1, tags);
        let settled = false;

        const finish = (
          usage: LanguageModelUsage | undefined,
          finishReason: string | undefined,
        ): void => {
          if (settled) return;
          settled = true;
          const durationMs = Date.now() - started;
          metrics.timing("ai.latency_ms", durationMs, tags);
          recordTokenUsage(usage, tags);
          logger.info("ai.stream_finish", {
            model: modelId,
            requestId: options.requestId,
            durationMs,
            finishReason,
            usage: usage
              ? {
                  inputTokens: usage.inputTokens,
                  outputTokens: usage.outputTokens,
                  totalTokens: usage.totalTokens,
                }
              : undefined,
          });
        };

        try {
          const modelMessages = await toModelMessages(options.messages);
          const tools = activeTools(options.tools);

          return streamText({
            model: gateway(modelId),
            instructions: options.instructions,
            messages: modelMessages,
            ...(tools ? { tools, stopWhen: toolLoopStop } : {}),
            ...(options.abortSignal
              ? { abortSignal: options.abortSignal }
              : {}),
            onError: ({ error }) => {
              const err =
                error instanceof Error ? error : new Error(String(error));
              logger.error("ai.stream_error", {
                model: modelId,
                requestId: options.requestId,
                error: { name: err.name, message: err.message },
              });
              metrics.increment("ai.errors", 1, tags);
              finish(undefined, "error");
            },
            onAbort: () => {
              finish(undefined, "abort");
            },
            onEnd: (event) => {
              finish(event.usage, event.finishReason);
            },
          });
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          logger.error("ai.stream_error", {
            model: modelId,
            requestId: options.requestId,
            error: { name: error.name, message: error.message },
          });
          metrics.increment("ai.errors", 1, tags);
          finish(undefined, "error");
          throw err;
        }
      },
    );
  }
}

/** Turn a model stream into the UI message stream response `useChat` expects. */
export function toUiMessageStreamResponse(
  result: StreamTextResponse,
  headers?: HeadersInit,
): Response {
  return createUIMessageStreamResponse({
    ...(headers ? { headers } : {}),
    stream: toUIMessageStream({ stream: result.stream }),
  });
}

let instance: AiGatewayClient | undefined;

/**
 * Lazy singleton AI Gateway client. Authentication is resolved by the
 * gateway provider from env: a non-empty AI_GATEWAY_API_KEY takes precedence,
 * otherwise VERCEL_OIDC_TOKEN (injected on Vercel, or pulled locally via
 * `vercel env pull`).
 */
export function getAiGatewayClient(): AiGatewayClient {
  instance ??= new AiSdkGatewayClient();
  return instance;
}
