import { cancelScheduledMessageResponse } from "@/features/scheduler";
import { withObservability } from "@/lib/observability";

export const DELETE = withObservability<{ params: Promise<{ id: string }> }>(
  "schedules.cancel",
  async (request, { params }) => {
    const { id } = await params;
    return cancelScheduledMessageResponse(request, id);
  },
);
