import "server-only";

import { type ChatContext, registerChatToolFactory } from "@/core/chat-agent";
import type { DecisionSheet } from "@/core/decisions";

import { createSpreadsheetChatTools } from "./chat-tools";
import { getSpreadsheetService } from "./spreadsheet-factory";

function spreadsheetChatToolFactory(context: ChatContext) {
  return createSpreadsheetChatTools({
    workspaceId: context.workspaceId,
    spreadsheets: getSpreadsheetService(),
  });
}

/** Idempotent. Called from the composition root (`app/wiring.ts`). */
export function registerSpreadsheetChatTools(): void {
  registerChatToolFactory(spreadsheetChatToolFactory, "spreadsheet");
}

/** Sheet catalog for the decision gate. Registered by the composition root. */
export async function loadDecisionSheets(
  workspaceId: string,
): Promise<DecisionSheet[]> {
  const entries = await getSpreadsheetService().listSheetCatalog(workspaceId);
  return entries.map((entry) => ({
    sheetName: entry.sheetName,
    rowCount: entry.rowCount,
    columns: entry.columns.map((column) => ({
      name: column.name,
      type: column.type,
    })),
  }));
}
