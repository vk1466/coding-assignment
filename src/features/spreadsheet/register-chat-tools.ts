import "server-only";

import { type ChatContext, registerChatToolFactory } from "@/core/chat-agent";
import { registerDecisionSheetCatalog } from "@/core/decisions";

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
  registerChatToolFactory(spreadsheetChatToolFactory, "spreadsheet");
  registerDecisionSheetCatalog(async (workspaceId) => {
    const entries = await getSpreadsheetService().listSheetCatalog(workspaceId);
    return entries.map((entry) => ({
      sheetName: entry.sheetName,
      rowCount: entry.rowCount,
      columns: entry.columns.map((column) => ({
        name: column.name,
        type: column.type,
      })),
    }));
  });
}
