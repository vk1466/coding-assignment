import { redirect } from "next/navigation";
import type { ReactElement, ReactNode } from "react";

import { WorkspaceCookieRequiredError } from "@/core/workspace";
import { resolvePageWorkspace } from "@/lib/workspace/resolve-workspace";

import { getSpreadsheetService } from "../spreadsheet-factory";
import { SpreadsheetPanel } from "./spreadsheet-panel";

export async function SpreadsheetSidebar({
  actions,
}: {
  actions?: ReactNode;
} = {}): Promise<ReactElement> {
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
    await getSpreadsheetService().listSpreadsheets(workspaceId);

  return (
    <aside className="bg-sidebar text-sidebar-foreground flex max-h-[42vh] min-h-0 w-full shrink-0 flex-col border-b md:h-full md:max-h-none md:w-80 md:border-r md:border-b-0">
      <SpreadsheetPanel
        key={workspaceId}
        workspaceId={workspaceId}
        initialSpreadsheets={spreadsheets}
        actions={actions}
      />
    </aside>
  );
}
