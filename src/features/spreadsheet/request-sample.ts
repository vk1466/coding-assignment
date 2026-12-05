import { readApiError } from "@/lib/http/read-api-error";

import { type SpreadsheetSummary, SpreadsheetSummarySchema } from "./types";

export async function requestSampleSpreadsheet(): Promise<
  { ok: true; spreadsheet: SpreadsheetSummary } | { ok: false; error: string }
> {
  try {
    const response = await fetch("/api/spreadsheets/sample", {
      method: "POST",
    });
    if (!response.ok) {
      return {
        ok: false,
        error: await readApiError(response, "Could not load the sample."),
      };
    }
    const payload: unknown = await response.json();
    const parsed = SpreadsheetSummarySchema.safeParse(
      typeof payload === "object" &&
        payload !== null &&
        "spreadsheet" in payload
        ? payload.spreadsheet
        : null,
    );
    if (!parsed.success) {
      return {
        ok: false,
        error: "The sample loaded, but the response could not be read.",
      };
    }
    return { ok: true, spreadsheet: parsed.data };
  } catch {
    return { ok: false, error: "Could not load the sample spreadsheet." };
  }
}
