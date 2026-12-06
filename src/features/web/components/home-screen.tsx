"use client";

import { PanelLeft } from "lucide-react";
import { type ReactNode, useEffect, useRef, useState } from "react";

import { Button } from "@/components/ui/button";
import { ChatPanel } from "@/features/chat";
import {
  requestSampleSpreadsheet,
  SpreadsheetPanel,
  type SpreadsheetSummary,
} from "@/features/spreadsheet/client";
import { WorkspaceBar } from "@/features/workspace/client";
import { cn } from "@/lib/utils";

export function HomeScreen({
  title,
  workspaceId,
  initialSpreadsheets,
  inbox,
  notice = null,
}: {
  title: string;
  workspaceId: string;
  initialSpreadsheets: SpreadsheetSummary[];
  inbox: ReactNode;
  notice?: string | null;
}) {
  const [spreadsheets, setSpreadsheets] = useState(initialSpreadsheets);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [samplePending, setSamplePending] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const [workspaceError, setWorkspaceError] = useState<string | null>(null);
  const sampleLock = useRef(false);
  const hasSheets = spreadsheets.some((file) => file.sheets.length > 0);

  useEffect(() => {
    if (!drawerOpen) return;
    function onKey(event: KeyboardEvent): void {
      if (event.key === "Escape") setDrawerOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [drawerOpen]);

  async function loadSample(): Promise<void> {
    if (sampleLock.current) return;
    sampleLock.current = true;
    setSampleError(null);
    setSamplePending(true);
    try {
      const result = await requestSampleSpreadsheet();
      if (!result.ok) {
        setSampleError(result.error);
        return;
      }
      setSpreadsheets((current) => [result.spreadsheet, ...current]);
      setDrawerOpen(false);
    } catch {
      setSampleError("Could not load the sample spreadsheet.");
    } finally {
      sampleLock.current = false;
      setSamplePending(false);
    }
  }

  return (
    <main className="flex h-dvh min-h-0 flex-col">
      {notice ? (
        <p
          className="bg-muted text-foreground border-b px-4 py-2 text-sm"
          role="status"
        >
          {notice}
        </p>
      ) : null}
      <header className="flex items-center justify-between gap-3 border-b px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="md:hidden"
            aria-expanded={drawerOpen}
            aria-controls="workspace-sheets"
            onClick={() => {
              setDrawerOpen(true);
            }}
          >
            <PanelLeft />
            Sheets
          </Button>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-semibold tracking-tight">
              {title}
            </h1>
            <p className="text-muted-foreground hidden truncate text-xs sm:block">
              Ask about a spreadsheet or schedule a one-time message.
            </p>
          </div>
        </div>
        {inbox}
      </header>
      <div className="flex min-h-0 flex-1">
        {drawerOpen ? (
          <button
            type="button"
            className="fixed inset-0 z-40 bg-black/20 md:hidden"
            aria-label="Close sheets"
            onClick={() => {
              setDrawerOpen(false);
            }}
          />
        ) : null}
        <aside
          id="workspace-sheets"
          aria-label="Spreadsheets"
          className={cn(
            "bg-sidebar text-sidebar-foreground min-h-0 w-full flex-col md:flex md:h-full md:w-80 md:shrink-0 md:border-r",
            drawerOpen
              ? "max-md:fixed max-md:inset-y-0 max-md:left-0 max-md:z-50 max-md:flex max-md:w-[min(100%,20rem)] max-md:border-r max-md:shadow-xl"
              : "hidden",
          )}
        >
          <div className="flex items-center justify-between border-b px-3 py-2 md:hidden">
            <p className="text-sm font-medium">Sheets</p>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => {
                setDrawerOpen(false);
              }}
            >
              Close
            </Button>
          </div>
          <SpreadsheetPanel
            header={
              <WorkspaceBar
                workspaceId={workspaceId}
                onError={setWorkspaceError}
              />
            }
            externalError={workspaceError}
            spreadsheets={spreadsheets}
            onSpreadsheetsChange={setSpreadsheets}
            samplePending={samplePending}
            sampleError={sampleError}
            onLoadSample={() => {
              void loadSample();
            }}
            onDismissSampleError={() => {
              setSampleError(null);
              setWorkspaceError(null);
            }}
          />
        </aside>
        <ChatPanel
          hasSheets={hasSheets}
          samplePending={samplePending}
          sampleError={sampleError}
          onLoadSample={() => {
            void loadSample();
          }}
        />
      </div>
    </main>
  );
}
