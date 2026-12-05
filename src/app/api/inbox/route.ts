import { inboxResponse } from "@/features/scheduler";
import { withObservability } from "@/lib/observability";

export const GET = withObservability("inbox.list", (request) =>
  inboxResponse(request),
);
