import { withObservability } from "@/lib/observability";
import { joinWorkspaceResponse } from "@/lib/workspace/http";

export const GET = withObservability("workspace.join", (request) =>
  joinWorkspaceResponse(request),
);
