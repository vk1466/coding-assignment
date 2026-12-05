import "server-only";

import { type ChatContext, registerChatToolFactory } from "@/core/chat-agent";

import { createSpreadsheetChatTools } from "./chat-tools";
import { getSpreadsheetService } from "./spreadsheet-factory";

function spreadsheetChatToolFactory(context: ChatContext) {
  return createSpreadsheetChatTools({
    workspaceId: context.workspaceId,
    spreadsheets: getSpreadsheetService(),
  });
}

/** Idempotent. The web chat route calls this; a Teams route should too. */
export function registerSpreadsheetChatTools(): void {
  registerChatToolFactory(spreadsheetChatToolFactory);
}
