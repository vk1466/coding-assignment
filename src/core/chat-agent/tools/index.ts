import type { ToolSet } from "@/lib/clients/ai-gateway";

import type { ChatContext, ChatToolFactory } from "../chat-agent";

const factories: ChatToolFactory[] = [];

/** Features register a factory. Tools are built per request with ChatContext. */
export function registerChatToolFactory(factory: ChatToolFactory): void {
  if (!factories.includes(factory)) factories.push(factory);
}

export function createRegisteredChatTools(context: ChatContext): ToolSet {
  const tools: ToolSet = {};
  for (const factory of factories) {
    Object.assign(tools, factory(context));
  }
  return tools;
}
