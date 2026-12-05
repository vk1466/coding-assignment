import { Suspense } from "react";

import { ChatPanel } from "@/features/chat";
import { InboxBell } from "@/features/scheduler";
import { SpreadsheetSidebar } from "@/features/spreadsheet";
import { env } from "@/lib/config/env";

function SidebarFallback() {
  return (
    <aside className="text-muted-foreground flex max-h-[42vh] w-full items-center justify-center border-b text-sm md:h-full md:max-h-none md:w-80 md:border-r md:border-b-0">
      Loading workspace…
    </aside>
  );
}

export default function Home() {
  return (
    <main className="flex h-dvh min-h-0 flex-col md:flex-row">
      <Suspense fallback={<SidebarFallback />}>
        <SpreadsheetSidebar actions={<InboxBell />} />
      </Suspense>
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <Suspense
          fallback={
            <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
              Loading chat…
            </div>
          }
        >
          <ChatPanel appName={env.APP_NAME} />
        </Suspense>
      </div>
    </main>
  );
}
