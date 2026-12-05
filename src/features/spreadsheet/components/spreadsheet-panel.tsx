"use client";

import { useRouter } from "next/navigation";
import {
  type Dispatch,
  type ReactNode,
  type SetStateAction,
  useState,
} from "react";

import { readApiError } from "@/lib/http/read-api-error";

import { uploadFileError } from "../limits";
import { type SpreadsheetSummary, SpreadsheetSummarySchema } from "../types";
import { SheetPreviewDialog } from "./sheet-preview-dialog";
import { SpreadsheetList } from "./spreadsheet-list";
import { UploadDropzone } from "./upload-dropzone";
import { WorkspaceBar } from "./workspace-bar";

export function SpreadsheetPanel({
  workspaceId,
  spreadsheets,
  onSpreadsheetsChange,
  samplePending = false,
  sampleError = null,
  onLoadSample,
  onDismissSampleError,
  actions,
}: {
  workspaceId: string;
  spreadsheets: SpreadsheetSummary[];
  onSpreadsheetsChange: Dispatch<SetStateAction<SpreadsheetSummary[]>>;
  samplePending?: boolean;
  sampleError?: string | null;
  onLoadSample?: () => void;
  onDismissSampleError?: () => void;
  actions?: ReactNode;
}) {
  const [error, setError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [switching, setSwitching] = useState(false);
  const [previewSheetId, setPreviewSheetId] = useState<string | null>(null);
  const router = useRouter();

  async function upload(file: File): Promise<void> {
    onDismissSampleError?.();
    const rejected = uploadFileError(file);
    if (rejected) {
      setError(rejected);
      return;
    }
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
        setError(await readApiError(response, "Could not upload the file."));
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
      onSpreadsheetsChange((current) => [parsed.data, ...current]);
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
        setError(
          await readApiError(response, "Could not delete the spreadsheet."),
        );
        return;
      }
      onSpreadsheetsChange((current) =>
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
        setError(await readApiError(response, "Could not switch workspace."));
        return;
      }
      router.refresh();
    } catch {
      setError("Could not switch workspace.");
    } finally {
      setSwitching(false);
    }
  }

  const alertMessage = error ?? sampleError;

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
      {alertMessage ? (
        <p role="alert" className="text-destructive px-3 pb-2 text-sm">
          {alertMessage}
        </p>
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto">
        <SpreadsheetList
          spreadsheets={spreadsheets}
          deletingId={deletingId}
          samplePending={samplePending}
          onLoadSample={onLoadSample}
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
