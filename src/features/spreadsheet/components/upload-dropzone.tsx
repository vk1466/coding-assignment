"use client";

import { Upload } from "lucide-react";
import { useRef, useState } from "react";

import { Button } from "@/components/ui/button";

import { uploadLimitHint } from "../upload-validation";

export function UploadDropzone({
  uploading,
  onFile,
}: {
  uploading: boolean;
  onFile: (file: File) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);

  function take(list: FileList | null): void {
    const file = list?.[0];
    if (!file || uploading) return;
    onFile(file);
    if (inputRef.current) inputRef.current.value = "";
  }

  return (
    <div className="px-3 py-3">
      <div
        className={`flex flex-col items-center gap-2 rounded-lg border border-dashed px-3 py-4 text-center text-sm ${dragging ? "bg-muted" : "bg-background"}`}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => {
          setDragging(false);
        }}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          take(event.dataTransfer.files);
        }}
      >
        <Upload />
        <span>Drop a CSV or Excel file</span>
        <span className="text-muted-foreground text-xs">
          {uploadLimitHint()}
        </span>
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={uploading}
          onClick={() => {
            inputRef.current?.click();
          }}
        >
          {uploading ? "Uploading…" : "Browse"}
        </Button>
        <input
          ref={inputRef}
          type="file"
          accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
          className="sr-only"
          onChange={(event) => {
            take(event.currentTarget.files);
          }}
        />
      </div>
    </div>
  );
}
