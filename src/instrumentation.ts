import { registerOTel } from "@vercel/otel";

import { env } from "@/lib/config/env";

export function register(): void {
  registerOTel({ serviceName: env.APP_NAME });
}
