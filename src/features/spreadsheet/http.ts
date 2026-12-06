import "server-only";

import { z } from "zod";

import {
  WorkspaceAccessError,
  WorkspaceCookieRequiredError,
} from "@/core/workspace";
import { getRequestContext, logger } from "@/lib/observability";
import {
  applyWorkspaceCookie,
  resolveMutableWorkspace,
} from "@/lib/workspace/resolve-workspace";

import { SpreadsheetUserError } from "./errors";
import {
  contentLengthError,
  fileTooLargeMessage,
  SPREADSHEET_EXTENSION,
  SPREADSHEET_LIMITS,
} from "./limits";
import { SAMPLE_SALES_CSV, SAMPLE_SALES_FILE_NAME } from "./sample-sales";
import { getSpreadsheetService } from "./spreadsheet-factory";

const UploadNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(255)
  .regex(SPREADSHEET_EXTENSION);

function requestId(): string {
  return getRequestContext()?.requestId ?? "unknown";
}

function userErrorResponse(error: unknown, id: string): Response | null {
  if (
    error instanceof SpreadsheetUserError ||
    error instanceof WorkspaceAccessError
  ) {
    return Response.json(
      { error: error.message, requestId: id },
      { status: error.status },
    );
  }
  if (error instanceof WorkspaceCookieRequiredError) {
    return Response.json(
      { error: "Workspace session is missing.", requestId: id },
      { status: 400 },
    );
  }
  return null;
}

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
    throw new SpreadsheetUserError("The file is empty.", 400);
  }
  if (value.size > SPREADSHEET_LIMITS.maxBytes) {
    throw new SpreadsheetUserError(fileTooLargeMessage(value.size), 400);
  }
  const name = value.name.split(/[/\\]/u).pop()?.trim() ?? "";
  if (!UploadNameSchema.safeParse(name).success) {
    throw new SpreadsheetUserError("Upload a .csv or .xlsx file.", 400);
  }
  const bytes = new Uint8Array(await value.arrayBuffer());
  if (bytes.byteLength === 0) {
    throw new SpreadsheetUserError("The file is empty.", 400);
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

export async function uploadSpreadsheetResponse(
  request: Request,
): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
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
    return await applyWorkspaceCookie(Response.json({ spreadsheet }), cookieId);
  } catch (error) {
    const response = userErrorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function listSpreadsheetsResponse(
  request: Request,
): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    const spreadsheets = await getSpreadsheetService().listSpreadsheets(
      workspace.id,
    );
    return await applyWorkspaceCookie(
      Response.json({ spreadsheets }),
      cookieId,
    );
  } catch (error) {
    const response = userErrorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function deleteSpreadsheetResponse(
  request: Request,
  spreadsheetId: string,
): Promise<Response> {
  const id = requestId();
  const parsedId = z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .safeParse(spreadsheetId);
  if (!parsedId.success) {
    return Response.json(
      { error: "Spreadsheet not found.", requestId: id },
      { status: 404 },
    );
  }
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    await getSpreadsheetService().deleteSpreadsheet(
      workspace.id,
      parsedId.data,
    );
    logger.info("spreadsheet.deleted", {
      workspaceId: workspace.id,
      spreadsheetId: parsedId.data,
    });
    return await applyWorkspaceCookie(
      new Response(null, { status: 204 }),
      cookieId,
    );
  } catch (error) {
    const response = userErrorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function previewSheetResponse(
  request: Request,
  sheetId: string,
): Promise<Response> {
  const id = requestId();
  const parsedId = z
    .string()
    .regex(/^[A-Za-z0-9_-]{1,64}$/)
    .safeParse(sheetId);
  if (!parsedId.success) {
    return Response.json(
      { error: "Sheet not found.", requestId: id },
      { status: 404 },
    );
  }
  const rawLimit = new URL(request.url).searchParams.get("limit");
  const parsedLimit = z.coerce
    .number()
    .int()
    .min(1)
    .max(SPREADSHEET_LIMITS.previewMax)
    .safeParse(rawLimit ?? String(SPREADSHEET_LIMITS.previewDefault));
  if (!parsedLimit.success) {
    return Response.json(
      {
        error: `Preview limit must be between 1 and ${String(SPREADSHEET_LIMITS.previewMax)}.`,
        requestId: id,
      },
      { status: 400 },
    );
  }

  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
    const preview = await getSpreadsheetService().getSheetPreview(
      workspace.id,
      parsedId.data,
      parsedLimit.data,
    );
    return await applyWorkspaceCookie(Response.json({ preview }), cookieId);
  } catch (error) {
    const response = userErrorResponse(error, id);
    if (response) return response;
    throw error;
  }
}

export async function loadSampleSpreadsheetResponse(
  request: Request,
): Promise<Response> {
  const id = requestId();
  try {
    const { workspace, cookieId } = await resolveMutableWorkspace(request);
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
    return await applyWorkspaceCookie(Response.json({ spreadsheet }), cookieId);
  } catch (error) {
    const response = userErrorResponse(error, id);
    if (response) return response;
    throw error;
  }
}
