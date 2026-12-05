import { env } from "@/lib/config/env";
import { withObservability } from "@/lib/observability";

// Next 16 Cache Components disallows `dynamic = "force-dynamic"`; this handler
// is already request-time because withObservability reads `request.headers`.

interface HealthResponse {
  status: "ok";
  service: string;
  version: string;
  env: string;
  timestamp: string;
}

export const GET = withObservability("health", () => {
  const body: HealthResponse = {
    status: "ok",
    service: env.APP_NAME,
    version: env.VERCEL_GIT_COMMIT_SHA ?? "dev",
    env: env.VERCEL_ENV ?? env.NODE_ENV,
    timestamp: new Date().toISOString(),
  };
  return Response.json(body);
});
