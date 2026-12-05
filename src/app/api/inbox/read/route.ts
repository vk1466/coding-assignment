import { markInboxReadResponse } from "@/features/scheduler";
import { withObservability } from "@/lib/observability";

export const POST = withObservability("inbox.read", (request) =>
  markInboxReadResponse(request),
);
