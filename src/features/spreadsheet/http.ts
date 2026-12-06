import "server-only";

import { z } from "zod";

import { withWorkspace } from "@/features/workspace";
import { baseFileName } from "@/lib/file-name";
import { jsonError } from "@/lib/http/route-responses";
import { logger } from "@/lib/observability";

import { SpreadsheetUserError } from "./errors";
import { SPREADSHEET_EXTENSION, SPREADSHEET_LIMITS } from "./limits";
import { SAMPLE_SALES_CSV, SAMPLE_SALES_FILE_NAME } from "./sample-sales";
import { getSpreadsheetService } from "./spreadsheet-factory";
import {
  contentLengthError,
  EMPTY_FILE_MESSAGE,
  fileTooLargeMessage,
  INVALID_EXTENSION_MESSAGE,
} from "./upload-validation";

const UploadNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(SPREADSHEET_EXTENSION);

const RouteIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

function rejectOversizedBody(request: Request): void {
  const message = contentLengthError(request.headers.get("content-length"));
  if (message) throw new SpreadsheetUserError(message, 400);
}

function contentTypeFor(name: string, type: string): string {
  const trimmed = type.trim();
  if (trimmed.length > 0 && trimmed.length <= 200) return trimmed;
  if (name.toLowerCase().endsWith(".csv")) return "text/csv";
  return "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
}

async function readUpload(request: Request): Promise<{
  fileName: string;
  bytes: Uint8Array;
  contentType: string;
}> {
  rejectOversizedBody(request);
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    throw new SpreadsheetUserError("Upload a CSV or Excel file.", 400);
  }
  const value = form.get("file");
  if (!(value instanceof File)) {
    throw new SpreadsheetUserError("Choose a CSV or Excel file.", 400);
  }
  if (value.size === 0) {
    throw new SpreadsheetUserError(EMPTY_FILE_MESSAGE, 400);
  }
  if (value.size > SPREADSHEET_LIMITS.maxBytes) {
    throw new SpreadsheetUserError(fileTooLargeMessage(value.size), 400);
  }
  const name = baseFileName(value.name);
  if (!UploadNameSchema.safeParse(name).success) {
    throw new SpreadsheetUserError(INVALID_EXTENSION_MESSAGE, 400);
  }
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new SpreadsheetUserError(EMPTY_FILE_MESSAGE, 400);
  }
  if (bytes.byteLength > SPREADSHEET_LIMITS.maxBytes) {
    throw new SpreadsheetUserError(fileTooLargeMessage(bytes.byteLength), 400);
  }
  return {
    fileName: name,
    bytes,
    contentType: contentTypeFor(name, value.type),
  };
}

export function uploadSpreadsheetResponse(request: Request): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    const file = await readUpload(request);
    const spreadsheet = await getSpreadsheetService().upload({
      workspaceId: workspace.id,
      fileName: file.fileName,
      bytes: file.bytes,
      contentType: file.contentType,
    });
    logger.info("spreadsheet.saved", {
      workspaceId: workspace.id,
      spreadsheetId: spreadsheet.id,
      sheetCount: spreadsheet.sheets.length,
      rowCount: spreadsheet.sheets.reduce(
        (sum, sheet) => sum + sheet.rowCount,
        0,
      ),
    });
    return Response.json({ spreadsheet });
  });
}

export function listSpreadsheetsResponse(request: Request): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    const spreadsheets = await getSpreadsheetService().listSpreadsheets(
      workspace.id,
    );
    return Response.json({ spreadsheets });
  });
}

export function deleteSpreadsheetResponse(
  request: Request,
  spreadsheetId: string,
): Promise<Response> {
  const parsedId = RouteIdSchema.safeParse(spreadsheetId);
  if (!parsedId.success) {
    return Promise.resolve(jsonError("Spreadsheet not found.", 404));
  }
  return withWorkspace(request, async ({ workspace }) => {
    await getSpreadsheetService().deleteSpreadsheet(
      workspace.id,
      parsedId.data,
    );
    logger.info("spreadsheet.deleted", {
      workspaceId: workspace.id,
      spreadsheetId: parsedId.data,
    });
    return new Response(null, { status: 204 });
  });
}

export function previewSheetResponse(
  request: Request,
  sheetId: string,
): Promise<Response> {
  const parsedId = RouteIdSchema.safeParse(sheetId);
  if (!parsedId.success) {
    return Promise.resolve(jsonError("Sheet not found.", 404));
  }
  const rawLimit = new URL(request.url).searchParams.get("limit");
  const parsedLimit = z.coerce
    .number()
    .int()
    .min(1)
    .max(SPREADSHEET_LIMITS.previewMax)
    .safeParse(rawLimit ?? String(SPREADSHEET_LIMITS.previewDefault));
  if (!parsedLimit.success) {
    return Promise.resolve(
      jsonError(
        `Preview limit must be between 1 and ${String(SPREADSHEET_LIMITS.previewMax)}.`,
        400,
      ),
    );
  }
  return withWorkspace(request, async ({ workspace }) => {
    const preview = await getSpreadsheetService().getSheetPreview(
      workspace.id,
      parsedId.data,
      parsedLimit.data,
    );
    return Response.json({ preview });
  });
}

export function loadSampleSpreadsheetResponse(
  request: Request,
): Promise<Response> {
  return withWorkspace(request, async ({ workspace }) => {
    const spreadsheet = await getSpreadsheetService().upload({
      workspaceId: workspace.id,
      fileName: SAMPLE_SALES_FILE_NAME,
      bytes: new TextEncoder().encode(SAMPLE_SALES_CSV),
      contentType: "text/csv",
    });
    logger.info("spreadsheet.sample_loaded", {
      workspaceId: workspace.id,
      spreadsheetId: spreadsheet.id,
    });
    return Response.json({ spreadsheet });
  });
}
