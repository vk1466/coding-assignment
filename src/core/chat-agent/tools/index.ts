import type { ToolSet } from "@/lib/clients/ai-gateway";

import type {
  ChatContext,
  ChatToolFactory,
  ChatToolGroup,
  ChatToolGroups,
} from "../chat-agent";

interface RegisteredFactory {
  factory: ChatToolFactory;
  group: ChatToolGroup;
}

const factories: RegisteredFactory[] = [];

/** Features register a factory. Tools are built per request with ChatContext. */
export function registerChatToolFactory(
  factory: ChatToolFactory,
  group: ChatToolGroup,
): void {
  if (!factories.some((entry) => entry.factory === factory)) {
    factories.push({ factory, group });
  }
}

export function createRegisteredChatTools(
  context: ChatContext,
  groups: ChatToolGroups = "all",
): ToolSet {
  const tools: ToolSet = {};
  for (const entry of factories) {
    if (groups !== "all" && !groups.includes(entry.group)) continue;
    Object.assign(tools, entry.factory(context));
  }
  return tools;
}
