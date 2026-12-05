import { cancelScheduledMessageResponse } from "@/features/scheduler";
import { withObservability } from "@/lib/observability";

export function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> },
): Promise<Response> {
  return Promise.resolve(
    withObservability("schedules.cancel", async (observed) => {
      const { id } = await context.params;
      return cancelScheduledMessageResponse(observed, id);
    })(request),
  );
}
