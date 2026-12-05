import {
  listSpreadsheetsResponse,
  uploadSpreadsheetResponse,
} from "@/features/spreadsheet";
import { withObservability } from "@/lib/observability";

export const maxDuration = 60;

export const GET = withObservability("spreadsheets.list", (request) =>
  listSpreadsheetsResponse(request),
);

export const POST = withObservability("spreadsheets.upload", (request) =>
  uploadSpreadsheetResponse(request),
);
