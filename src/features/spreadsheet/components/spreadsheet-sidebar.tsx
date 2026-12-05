import { redirect } from "next/navigation";
import type { ReactElement } from "react";

import { WorkspaceCookieRequiredError } from "@/core/workspace";
import { resolvePageWorkspace } from "@/lib/workspace/resolve-workspace";

import { getSpreadsheetStore } from "../storage/get-spreadsheet-store";
import { SpreadsheetPanel } from "./spreadsheet-panel";

export async function SpreadsheetSidebar(): Promise<ReactElement> {
  let workspaceId: string;
  try {
    const workspace = await resolvePageWorkspace();
    workspaceId = workspace.id;
  } catch (error) {
    if (error instanceof WorkspaceCookieRequiredError) {
      redirect("/api/workspace/bootstrap");
    }
    throw error;
  }

  const spreadsheets =
    await getSpreadsheetStore().listSpreadsheets(workspaceId);

  return (
    <aside className="bg-sidebar text-sidebar-foreground flex max-h-[42vh] min-h-0 w-full shrink-0 flex-col border-b md:h-full md:max-h-none md:w-80 md:border-r md:border-b-0">
      <SpreadsheetPanel
        key={workspaceId}
        workspaceId={workspaceId}
        initialSpreadsheets={spreadsheets}
      />
    </aside>
  );
}
