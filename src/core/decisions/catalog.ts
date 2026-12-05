import type { DecisionSheet } from "./types";

type SheetCatalogLoader = (workspaceId: string) => Promise<DecisionSheet[]>;

let sheetCatalogLoader: SheetCatalogLoader | undefined;

/** Spreadsheet feature registers this. Missing registration means no sheets. */
export function registerDecisionSheetCatalog(loader: SheetCatalogLoader): void {
  sheetCatalogLoader = loader;
}

export function loadDecisionSheetCatalog(
  workspaceId: string,
): Promise<DecisionSheet[]> {
  if (!sheetCatalogLoader) return Promise.resolve([]);
  return sheetCatalogLoader(workspaceId);
}
