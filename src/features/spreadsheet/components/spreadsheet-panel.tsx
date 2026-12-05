"use client";

import { useRouter } from "next/navigation";
import { type ReactNode, useState } from "react";

import { type SpreadsheetSummary, SpreadsheetSummarySchema } from "../types";
import { SheetPreviewDialog } from "./sheet-preview-dialog";
import { SpreadsheetList } from "./spreadsheet-list";
import { UploadDropzone } from "./upload-dropzone";
import { WorkspaceBar } from "./workspace-bar";

async function errorMessage(response: Response): Promise<string> {
  try {
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null)
      return "Something went wrong.";
    const error = "error" in body ? body.error : undefined;
    const requestId = "requestId" in body ? body.requestId : undefined;
    const message = typeof error === "string" ? error : "Something went wrong.";
    return typeof requestId === "string"
      ? `${message} Request ID: ${requestId}`
      : message;
  } catch {
    return "Something went wrong.";
  }
}

export function SpreadsheetPanel({
  workspaceId,
  initialSpreadsheets,
  actions,
}: {
  workspaceId: string;
  initialSpreadsheets: SpreadsheetSummary[];
  actions?: ReactNode;
}) {
  const [spreadsheets, setSpreadsheets] = useState(initialSpreadsheets);
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [previewSheetId, setPreviewSheetId] = useState<string | null>(null);
  const router = useRouter();

  async function upload(file: File): Promise<void> {
    setError(null);
    setUploading(true);
    try {
      const body = new FormData();
      body.set("file", file);
      const response = await fetch("/api/spreadsheets", {
        method: "POST",
        body,
      });
      if (!response.ok) {
        setError(await errorMessage(response));
        return;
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
        setError("The upload finished, but the response could not be read.");
        return;
      }
      setSpreadsheets((current) => [parsed.data, ...current]);
    } catch {
      setError("Could not upload the file.");
    } finally {
      setUploading(false);
    }
  }

  async function remove(spreadsheetId: string): Promise<void> {
    setError(null);
    setDeletingId(spreadsheetId);
    try {
      const response = await fetch(
        `/api/spreadsheets/${encodeURIComponent(spreadsheetId)}`,
        { method: "DELETE" },
      );
      if (!response.ok) {
        setError(await errorMessage(response));
        return;
      }
      setSpreadsheets((current) =>
        current.filter((file) => file.id !== spreadsheetId),
      );
    } catch {
      setError("Could not delete the spreadsheet.");
    } finally {
      setDeletingId(null);
    }
  }

  async function switchWorkspace(nextId: string): Promise<void> {
    setError(null);
    setSwitching(true);
    try {
      const response = await fetch("/api/workspace/switch", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ workspaceId: nextId }),
      });
      if (!response.ok) {
        setError(await errorMessage(response));
        return;
      }
      router.refresh();
    } catch {
      setError("Could not switch workspace.");
    } finally {
      setSwitching(false);
    }
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <WorkspaceBar
        workspaceId={workspaceId}
        pending={switching}
        onSwitch={switchWorkspace}
        actions={actions}
      />
      <UploadDropzone
        uploading={uploading}
        onFile={(file) => {
          void upload(file);
        }}
      />
      {error ? (
        <p role="alert" className="text-destructive px-3 pb-2 text-sm">
          {error}
        </p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SpreadsheetList
          spreadsheets={spreadsheets}
          deletingId={deletingId}
          onPreview={setPreviewSheetId}
          onDelete={(spreadsheetId) => {
            void remove(spreadsheetId);
          }}
        />
      </div>
      <SheetPreviewDialog
        sheetId={previewSheetId}
        onClose={() => {
          setPreviewSheetId(null);
        }}
      />
    </div>
  );
}
