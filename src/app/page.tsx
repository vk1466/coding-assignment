import { Suspense } from "react";

import { ChatPanel } from "@/features/chat";
import { env } from "@/lib/config/env";

export default function Home() {
  return (
    <main className="flex h-dvh min-h-0 flex-col">
      <Suspense
        fallback={
          <div className="text-muted-foreground flex flex-1 items-center justify-center text-sm">
            Loading chat…
          </div>
        }
      >
        <ChatPanel appName={env.APP_NAME} />
      </Suspense>
    </main>
  );
}
