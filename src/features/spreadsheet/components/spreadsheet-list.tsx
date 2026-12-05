"use client";

import { Button } from "@/components/ui/button";

import type { SpreadsheetSummary } from "../types";

export function SpreadsheetList({
  spreadsheets,
  deletingId,
  samplePending = false,
  onLoadSample,
  onPreview,
  onDelete,
}: {
  spreadsheets: SpreadsheetSummary[];
  deletingId: string | null;
  samplePending?: boolean;
  onLoadSample?: () => void;
  onPreview: (sheetId: string) => void;
  onDelete: (spreadsheetId: string) => void;
}) {
  if (spreadsheets.length === 0) {
    return (
      <div className="flex flex-col items-start gap-2 px-3 py-2">
        <p className="text-muted-foreground text-sm">No spreadsheets yet.</p>
        {onLoadSample ? (
          <Button
            type="button"
            size="sm"
            disabled={samplePending}
            onClick={onLoadSample}
          >
            {samplePending ? "Loading sample…" : "Try sample data"}
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <ul className="flex flex-col gap-3 px-3 py-2">
      {spreadsheets.map((file) => (
        <li key={file.id} className="rounded-lg border px-3 py-2">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="truncate text-sm font-medium">{file.fileName}</p>
              <p className="text-muted-foreground text-xs">
                {new Date(file.uploadedAt).toLocaleString()}
              </p>
            </div>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={deletingId === file.id}
              aria-label={`Delete ${file.fileName}`}
              onClick={() => {
                onDelete(file.id);
              }}
            >
              {deletingId === file.id ? "Deleting…" : "Delete"}
            </Button>
          </div>
          <ul className="mt-2 flex flex-col gap-1">
            {file.sheets.map((sheet) => (
              <li
                key={sheet.id}
                className="flex items-center justify-between gap-2 text-sm"
              >
                <span className="min-w-0 truncate">
                  {sheet.sheetName}
                  <span className="text-muted-foreground">
                    {" "}
                    · {sheet.rowCount.toLocaleString("en-US")} rows ·{" "}
                    {sheet.columnCount.toLocaleString("en-US")} columns
                  </span>
                </span>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    onPreview(sheet.id);
                  }}
                >
                  Preview
                </Button>
              </li>
            ))}
          </ul>
        </li>
      ))}
    </ul>
  );
}
