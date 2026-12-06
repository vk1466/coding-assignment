import { switchWorkspaceResponse } from "@/features/workspace";
import { withObservability } from "@/lib/observability";

export const POST = withObservability("workspace.switch", (request) =>
  switchWorkspaceResponse(request),
);
