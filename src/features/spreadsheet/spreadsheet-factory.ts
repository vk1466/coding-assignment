import "server-only";

import { DrizzleSpreadsheetRepository } from "./data/spreadsheet-repository";
import { SpreadsheetService } from "./spreadsheet-service";

let service: SpreadsheetService | undefined;

export function getSpreadsheetService(): SpreadsheetService {
  service ??= new SpreadsheetService(new DrizzleSpreadsheetRepository());
  return service;
}

/** Sheet names for a workspace, in catalog order. */
export async function listWorkspaceSheetNames(
  workspaceId: string,
): Promise<string[]> {
  const entries = await getSpreadsheetService().listSheetCatalog(workspaceId);
  return entries.map((entry) => entry.sheetName);
}
