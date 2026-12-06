import { readApiError } from "@/lib/http/read-api-error";

import {
  type SheetPreview,
  SheetPreviewSchema,
  type SpreadsheetSummary,
  SpreadsheetSummarySchema,
} from "./types";

type RequestResult<Data> =
  { ok: true; data: Data } | { ok: false; error: string };

function field(body: unknown, key: string): unknown {
  return typeof body === "object" && body !== null && key in body
    ? (body as Record<string, unknown>)[key]
    : null;
}

/** Network failures throw; the caller shows its own message. */
export async function requestSpreadsheetUpload(
  file: File,
): Promise<RequestResult<SpreadsheetSummary>> {
  const body = new FormData();
  body.set("file", file);
  const response = await fetch("/api/spreadsheets", { method: "POST", body });
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not upload the file."),
    };
  }
  const payload: unknown = await response.json();
  const parsed = SpreadsheetSummarySchema.safeParse(
    field(payload, "spreadsheet"),
  );
  if (!parsed.success) {
    return {
      ok: false,
      error: "The upload finished, but the response could not be read.",
    };
  }
  return { ok: true, data: parsed.data };
}

/** Network failures throw; the caller shows its own message. */
export async function requestSpreadsheetDelete(
  spreadsheetId: string,
): Promise<{ ok: true } | { ok: false; error: string }> {
  const response = await fetch(
    `/api/spreadsheets/${encodeURIComponent(spreadsheetId)}`,
    { method: "DELETE" },
  );
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not delete the spreadsheet."),
    };
  }
  return { ok: true };
}

/** Network failures and aborts throw; the caller decides what to show. */
export async function requestSheetPreview(
  sheetId: string,
  signal: AbortSignal,
): Promise<RequestResult<SheetPreview>> {
  const response = await fetch(
    `/api/spreadsheets/sheets/${encodeURIComponent(sheetId)}/preview?limit=20`,
    { signal },
  );
  if (!response.ok) {
    return {
      ok: false,
      error: await readApiError(response, "Could not load the preview."),
    };
  }
  const body: unknown = await response.json();
  const parsed = SheetPreviewSchema.safeParse(field(body, "preview"));
  if (!parsed.success) {
    return { ok: false, error: "Could not read the preview." };
  }
  return { ok: true, data: parsed.data };
}
