import * as XLSX from "xlsx";

export interface WorkbookRows {
  sheetNames: readonly string[];
  rows(sheetName: string): unknown[][];
}

function sheetRows(sheet: XLSX.WorkSheet): unknown[][] {
  const matrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    raw: true,
    defval: null,
    blankrows: false,
  });
  return matrix.map((row) => (Array.isArray(row) ? row : []));
}

function fromWorkbook(workbook: XLSX.WorkBook): WorkbookRows {
  return {
    sheetNames: workbook.SheetNames,
    rows(sheetName) {
      const sheet = workbook.Sheets[sheetName];
      if (!sheet) return [];
      return sheetRows(sheet);
    },
  };
}

/** CSV text the caller already decoded. Dates stay as Date objects. */
export function readWorkbookText(text: string): WorkbookRows {
  return fromWorkbook(XLSX.read(text, { type: "string", cellDates: true }));
}

/** Excel workbook bytes. Dates stay as Date objects. */
export function readWorkbookBytes(bytes: Uint8Array): WorkbookRows {
  return fromWorkbook(XLSX.read(bytes, { type: "array", cellDates: true }));
}

export type WorkbookCell = string | number | boolean | Date | null;

/** Builds an .xlsx file. Tests use this so they do not import SheetJS. */
export function workbookFileBytes(
  sheets: readonly {
    name: string;
    rows: readonly (readonly WorkbookCell[])[];
  }[],
): Uint8Array {
  const workbook = XLSX.utils.book_new();
  for (const sheet of sheets) {
    const rows = sheet.rows.map((row) => [...row]);
    XLSX.utils.book_append_sheet(
      workbook,
      XLSX.utils.aoa_to_sheet(rows),
      sheet.name,
    );
  }
  const written: unknown = XLSX.write(workbook, {
    type: "buffer",
    bookType: "xlsx",
  });
  if (written instanceof Uint8Array) return new Uint8Array(written);
  throw new Error("SheetJS did not return workbook bytes.");
}
