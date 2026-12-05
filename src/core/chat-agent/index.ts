import { getAiGatewayClient } from "@/lib/clients/ai-gateway";

import { type ChatAgent, createChatAgent } from "./chat-agent";
import { SYSTEM_PROMPT } from "./system-prompt";
import { chatAgentTools } from "./tools";

export {
  type ChatAgent,
  type ChatChannel,
  type ChatContext,
  type ChatRequest,
  createChatAgent,
} from "./chat-agent";
export { SYSTEM_PROMPT } from "./system-prompt";
export { chatAgentTools } from "./tools";

let instance: ChatAgent | undefined;

/**
 * Default chat agent wired to the AI Gateway client, canonical system
 * prompt, and the (currently empty) tool registry. One lazy singleton so
 * routes and channel features share the same instance.
 */
export function getChatAgent(): ChatAgent {
  instance ??= createChatAgent({
    aiClient: getAiGatewayClient(),
    systemPrompt: SYSTEM_PROMPT,
    tools: chatAgentTools,
  });
  return instance;
}
