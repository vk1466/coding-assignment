import "server-only";

import { redirect } from "next/navigation";
import { type ReactElement } from "react";

import { WorkspaceCookieRequiredError } from "@/core/workspace";
import { InboxBell } from "@/features/scheduler";
import { resolvePageWorkspace } from "@/lib/workspace/resolve-workspace";

import { HomeScreen } from "./components/home-screen";
import { getSpreadsheetService } from "./spreadsheet-factory";

export async function WorkspaceHome(): Promise<ReactElement> {
  let workspaceId: string;
  try {
    workspaceId = (await resolvePageWorkspace()).id;
  } catch (error) {
    if (error instanceof WorkspaceCookieRequiredError) {
      redirect("/api/workspace/bootstrap");
    }
    throw error;
  }

  const spreadsheets =
    await getSpreadsheetService().listSpreadsheets(workspaceId);

  return (
    <HomeScreen
      key={workspaceId}
      title="Bubblegum"
      workspaceId={workspaceId}
      initialSpreadsheets={spreadsheets}
      inbox={<InboxBell />}
    />
  );
}
