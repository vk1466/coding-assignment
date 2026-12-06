import { registerOTel } from "@vercel/otel";

import { env } from "@/lib/config/env";

export async function register(): Promise<void> {
  registerOTel({ serviceName: env.APP_NAME });
  if (process.env.NEXT_RUNTIME === "nodejs") {
    // Wires tools and channels for entry points with no route file of ours
    // (the Workflow step that delivers scheduled messages).
    await import("@/app/wiring");
  }
}
