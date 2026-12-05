import type { ToolSet } from "@/lib/clients/ai-gateway";

/**
 * Tool registry for the chat agent. Empty for now — spreadsheet-query and
 * scheduler tools will land in later phases and register themselves here so
 * no other call-site needs to change.
 */
export const chatAgentTools: ToolSet = {};
