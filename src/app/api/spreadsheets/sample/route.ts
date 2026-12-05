import { loadSampleSpreadsheetResponse } from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export const maxDuration = 60;

export const POST = withObservability("spreadsheets.sample", (request) =>
  loadSampleSpreadsheetResponse(request),
);
