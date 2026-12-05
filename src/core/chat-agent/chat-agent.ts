import type {
  AiGatewayClient,
  ModelMessage,
  StreamTextResponse,
  ToolSet,
  UIMessage,
} from "@/lib/clients/ai-gateway";

export type ChatChannel = "web" | "teams";

export interface ChatContext {
  requestId: string;
  channel: ChatChannel;
  workspaceId: string;
  userId?: string;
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
export interface ChatAgent {
  respond(request: ChatRequest): Promise<StreamTextResponse>;
}

export type ChatToolFactory = (context: ChatContext) => ToolSet;

export interface ChatAgentConfig {
  aiClient: AiGatewayClient;
  systemPrompt: string;
  /** Built per request so tools can close over workspaceId. */
  createTools?: ChatToolFactory;
}

export function createChatAgent(config: ChatAgentConfig): ChatAgent {
  const { aiClient, systemPrompt, createTools } = config;

  return {
    respond({ messages, context, abortSignal }) {
      return aiClient.streamText({
        messages,
        instructions: systemPrompt,
        requestId: context.requestId,
        tools: createTools?.(context),
        ...(abortSignal ? { abortSignal } : {}),
      });
    },
  };
}
