import type { SheetCatalogEntry } from "./types";

const UNDEFINED_COLUMN = /column\s+"[^"]+"\s+does not exist|undefined column/i;

function columnHint(catalog: readonly SheetCatalogEntry[]): string {
  const parts = catalog.flatMap((entry) => {
    if (entry.columns.length === 0) return [];
    const columns = entry.columns
      .map(
        (column) =>
          `${column.sqlName} (header '${column.name.replace(/'/g, "''")}')`,
      )
      .join(", ");
    return [`${entry.sheetName}: ${columns}`];
  });
  if (parts.length === 0) return "";
  return `Valid SQL columns: ${parts.join("; ")}.`;
}

/** Model-facing query failure. Users never see this string. */
export function withModelQueryError(
  message: string,
  catalog: readonly SheetCatalogEntry[],
): string {
  const base = message.replace(/\s+/g, " ").trim();
  const hint = UNDEFINED_COLUMN.test(base) ? columnHint(catalog) : "";
  const detail = hint.length > 0 ? `${base} ${hint}` : base;
  return `${detail} Do not state numbers from this rejected query.`;
}

export function isUndefinedColumnError(message: string): boolean {
  return UNDEFINED_COLUMN.test(message);
}
