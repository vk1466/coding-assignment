import { withObservability } from "@/lib/observability";
import { switchWorkspaceResponse } from "@/lib/workspace/http";

export const POST = withObservability("workspace.switch", (request) =>
  switchWorkspaceResponse(request),
);
