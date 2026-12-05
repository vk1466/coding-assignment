"use client";

import { useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { readApiError } from "@/lib/http/read-api-error";

import { type SheetPreview, SheetPreviewSchema } from "../types";

function PreviewBody({ sheetId }: { sheetId: string }) {
  const [preview, setPreview] = useState<SheetPreview | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(
          `/api/spreadsheets/sheets/${encodeURIComponent(sheetId)}/preview?limit=20`,
          { signal: controller.signal },
        );
        if (!response.ok) {
          setError(await readApiError(response, "Could not load the preview."));
          return;
        }
        const body: unknown = await response.json();
        const parsed = SheetPreviewSchema.safeParse(
          typeof body === "object" && body !== null && "preview" in body
            ? body.preview
            : null,
        );
        if (!parsed.success) {
          setError("Could not read the preview.");
          return;
        }
        setPreview(parsed.data);
      } catch (caught) {
        if (caught instanceof DOMException && caught.name === "AbortError")
          return;
        setError("Could not load the preview.");
      }
    })();
    return () => {
      controller.abort();
    };
  }, [sheetId]);

  const columnCount = preview?.columns.length ?? 0;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{preview?.sheetName ?? "Sheet preview"}</DialogTitle>
        <DialogDescription>
          {preview
            ? `${preview.fileName} · first ${String(preview.rows.length)} of ${String(preview.rowCount)} rows`
            : "First 20 rows"}
        </DialogDescription>
      </DialogHeader>
      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {error}
        </p>
      ) : null}
      {!preview && !error ? (
        <p className="text-muted-foreground text-sm">Loading preview…</p>
      ) : null}
      {columnCount === 0 && preview ? (
        <p className="text-muted-foreground text-sm">
          This sheet has no columns.
        </p>
      ) : null}
      {columnCount > 0 && preview ? (
        <div className="max-h-[60vh] overflow-auto">
          {preview.rows.length === 0 ? (
            <p className="text-muted-foreground mb-2 text-sm">
              This sheet has no data rows.
            </p>
          ) : null}
          <Table>
            <TableHeader>
              <TableRow>
                {preview.columns.map((column, index) => (
                  <TableHead key={`${column.name}-${String(index)}`}>
                    {column.name.length > 0 ? column.name : "Column"}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {preview.rows.map((row, rowIndex) => (
                <TableRow key={rowIndex}>
                  {preview.columns.map((column, columnIndex) => (
                    <TableCell key={`${column.name}-${String(columnIndex)}`}>
                      {row[columnIndex] ?? ""}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      ) : null}
    </>
  );
}

export function SheetPreviewDialog({
  sheetId,
  onClose,
}: {
  sheetId: string | null;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={sheetId !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogContent className="sm:max-w-4xl">
        {sheetId ? <PreviewBody key={sheetId} sheetId={sheetId} /> : null}
        <div className="flex justify-end">
          <Button type="button" variant="outline" onClick={onClose}>
            Close
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
