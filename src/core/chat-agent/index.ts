import { createDecisionMaker } from "@/core/decisions/decision-maker-factory";
import { getAiGatewayClient } from "@/lib/clients/ai-gateway";

import { type ChatAgent, createChatAgent } from "./chat-agent";
import { buildSystemPrompt } from "./system-prompt";
import { createRegisteredChatTools } from "./tools";

export {
  type ChatAgent,
  type ChatChannel,
  type ChatContext,
  type ChatRequest,
  type ChatToolFactory,
  createChatAgent,
} from "./chat-agent";
export { buildSystemPrompt, SYSTEM_PROMPT } from "./system-prompt";
export { createRegisteredChatTools, registerChatToolFactory } from "./tools";

let instance: ChatAgent | undefined;

/**
 * Default chat agent wired to the AI Gateway client, canonical system
 * prompt, and tools registered by features. One lazy singleton so routes
 * and channel features share the same instance. Tools are built per request.
 */
export function getChatAgent(): ChatAgent {
  instance ??= createChatAgent({
    aiClient: getAiGatewayClient(),
    systemPrompt: (context) => buildSystemPrompt(context),
    createTools: createRegisteredChatTools,
    decisions: createDecisionMaker(getAiGatewayClient()),
  });
  return instance;
}
