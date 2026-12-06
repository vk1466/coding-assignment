import { trace } from "@opentelemetry/api";
import {
  convertToModelMessages,
  createUIMessageStreamResponse,
  experimental_decide,
  type Experimental_DecisionModel,
  type Experimental_DecisionQuestion,
  type Experimental_DecisionResult,
  type Experimental_DecisionState,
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

import { createLeakScrubber, scrubClientData } from "@/core/public-error";
import { env } from "@/lib/config/env";
import {
  logger,
  metrics,
  type MetricTags,
  withSpan,
} from "@/lib/observability";
import { isRecord } from "@/lib/type-guards";

import { fixedTextModel } from "./fixed-text-model";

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

export interface DecideOptions<
  QUESTIONS extends Record<string, Experimental_DecisionQuestion>,
> {
  state: Experimental_DecisionState | Readonly<Record<string, unknown>>;
  questions: QUESTIONS;
  requestId?: string;
  abortSignal?: AbortSignal;
  /** Overrides the gateway decision model. Tests pass the AI SDK mock. */
  model?: Experimental_DecisionModel;
  /** Transient retries. Chat decisions pass 0 so a failure can fall through. */
  maxRetries?: number;
}

export interface FixedTextOptions {
  text: string;
  requestId?: string;
}

export interface AiGatewayClient {
  /** Streaming chat completion. Returns the AI SDK stream result. */
  streamText(options: StreamTextOptions): Promise<StreamTextResponse>;
  /** Streams one fixed reply without calling a model provider. */
  streamFixedText(options: FixedTextOptions): Promise<StreamTextResponse>;
  /** One decision call. Questions in `questions` are answered together. */
  decide<QUESTIONS extends Record<string, Experimental_DecisionQuestion>>(
    options: DecideOptions<QUESTIONS>,
  ): Promise<Experimental_DecisionResult<QUESTIONS>>;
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

function decisionLabel(answers: unknown): string {
  if (!isRecord(answers)) return "none";
  const intent = answers.intent;
  if (
    isRecord(intent) &&
    intent.type === "choice" &&
    typeof intent.choice === "string"
  ) {
    return intent.choice;
  }
  for (const answer of Object.values(answers)) {
    if (
      isRecord(answer) &&
      answer.type === "choice" &&
      typeof answer.choice === "string"
    ) {
      return answer.choice;
    }
  }
  return "none";
}

function decisionConfidence(providerMetadata: unknown): number | undefined {
  if (!isRecord(providerMetadata) || !isRecord(providerMetadata.typesafe)) {
    return undefined;
  }
  const confidence = providerMetadata.typesafe.confidence;
  if (!isRecord(confidence)) return undefined;
  const named = confidence.intent;
  if (typeof named === "number" && Number.isFinite(named)) return named;
  for (const value of Object.values(confidence)) {
    if (typeof value === "number" && Number.isFinite(value)) return value;
  }
  return undefined;
}

class AiSdkGatewayClient implements AiGatewayClient {
  async decide<QUESTIONS extends Record<string, Experimental_DecisionQuestion>>(
    options: DecideOptions<QUESTIONS>,
  ): Promise<Experimental_DecisionResult<QUESTIONS>> {
    const modelId =
      typeof options.model === "string"
        ? options.model
        : (options.model?.modelId ?? env.DECISION_MODEL);
    const tags: MetricTags = { model: modelId };
    const started = Date.now();

    return withSpan(
      "ai.decide",
      { "ai.model": modelId, "ai.request_id": options.requestId ?? "" },
      async () => {
        metrics.increment("ai.decision.requests", 1, tags);
        try {
          const result = await experimental_decide({
            model: options.model ?? gateway.decisionModel(env.DECISION_MODEL),
            state: options.state as Experimental_DecisionState,
            questions: options.questions,
            maxRetries: options.maxRetries,
            ...(options.abortSignal
              ? { abortSignal: options.abortSignal }
              : {}),
          });
          const durationMs = Date.now() - started;
          const label = decisionLabel(result.answers);
          const confidence = decisionConfidence(result.providerMetadata);
          const decisionTags: MetricTags = { ...tags, decision: label };
          metrics.timing("ai.decision.latency_ms", durationMs, decisionTags);
          if (confidence !== undefined) {
            metrics.gauge("ai.decision.confidence", confidence, decisionTags);
          }
          trace.getActiveSpan()?.setAttribute("ai.decision", label);
          if (confidence !== undefined) {
            trace
              .getActiveSpan()
              ?.setAttribute("ai.decision.confidence", confidence);
          }
          logger.info("ai.decide", {
            model: modelId,
            requestId: options.requestId,
            durationMs,
            decision: label,
            confidence,
          });
          return result;
        } catch (err) {
          const error = err instanceof Error ? err : new Error(String(err));
          logger.warn("ai.decide_error", {
            model: modelId,
            requestId: options.requestId,
            durationMs: Date.now() - started,
            error: { name: error.name, message: error.message },
          });
          metrics.increment("ai.decision.errors", 1, tags);
          throw err;
        }
      },
    );
  }

  streamFixedText(options: FixedTextOptions): Promise<StreamTextResponse> {
    return Promise.resolve(
      streamText({
        model: fixedTextModel(options.text),
        messages: [{ role: "user", content: options.text }],
      }),
    );
  }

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

function chunkId(chunk: Record<string, unknown>, fallback: string): string {
  const id = chunk.id ?? chunk.toolCallId;
  return typeof id === "string" && id.length > 0 ? id : fallback;
}

/**
 * The model already consumed the original tool results. This copy is what
 * the browser receives, without guard text or internal table names.
 */
function redactUiStream<T>(stream: ReadableStream<T>): ReadableStream<T> {
  const textScrubbers = new Map<
    string,
    ReturnType<typeof createLeakScrubber>
  >();
  const toolScrubbers = new Map<
    string,
    ReturnType<typeof createLeakScrubber>
  >();
  const scrubberFor = (
    group: Map<string, ReturnType<typeof createLeakScrubber>>,
    id: string,
  ): ReturnType<typeof createLeakScrubber> => {
    const existing = group.get(id);
    if (existing) return existing;
    const created = createLeakScrubber();
    group.set(id, created);
    return created;
  };
  return stream.pipeThrough(
    new TransformStream<T, T>({
      transform(chunk, controller) {
        if (!isRecord(chunk) || typeof chunk.type !== "string") {
          controller.enqueue(chunk);
          return;
        }
        if (
          chunk.type === "tool-input-delta" &&
          typeof chunk.inputTextDelta === "string"
        ) {
          const next = scrubberFor(toolScrubbers, chunkId(chunk, "tool")).push(
            chunk.inputTextDelta,
          );
          if (next.length > 0) {
            controller.enqueue({ ...chunk, inputTextDelta: next });
          }
          return;
        }
        if (chunk.type === "tool-input-available") {
          const scrubber = toolScrubbers.get(chunkId(chunk, "tool"));
          const flushed = scrubber?.flush() ?? "";
          toolScrubbers.delete(chunkId(chunk, "tool"));
          if (flushed.length > 0) {
            controller.enqueue({
              type: "tool-input-delta",
              toolCallId: chunk.toolCallId,
              inputTextDelta: flushed,
            } as T);
          }
          controller.enqueue(scrubClientData(chunk) as T);
          return;
        }
        if (chunk.type === "text-delta" && typeof chunk.delta === "string") {
          const next = scrubberFor(textScrubbers, chunkId(chunk, "text")).push(
            chunk.delta,
          );
          if (next.length > 0) {
            controller.enqueue({ ...chunk, delta: next });
          }
          return;
        }
        if (chunk.type === "text-end") {
          const id = chunkId(chunk, "text");
          const flushed = textScrubbers.get(id)?.flush() ?? "";
          textScrubbers.delete(id);
          if (flushed.length > 0) {
            controller.enqueue({ type: "text-delta", id, delta: flushed } as T);
          }
          controller.enqueue(chunk);
          return;
        }
        controller.enqueue(scrubClientData(chunk) as T);
      },
    }),
  );
}

/** Turn a model stream into the UI message stream response `useChat` expects. */
export function toUiMessageStreamResponse(
  result: StreamTextResponse,
  headers?: HeadersInit,
  messageMetadata?: Record<string, unknown>,
): Response {
  return createUIMessageStreamResponse({
    ...(headers ? { headers } : {}),
    stream: redactUiStream(
      toUIMessageStream({
        stream: result.stream,
        ...(messageMetadata
          ? {
              messageMetadata: ({ part }) =>
                part.type === "start" || part.type === "finish"
                  ? messageMetadata
                  : undefined,
            }
          : {}),
      }),
    ),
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
