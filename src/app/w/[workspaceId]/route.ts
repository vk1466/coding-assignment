import { joinWorkspaceResponse } from "@/features/workspace";
import { withObservability } from "@/lib/observability";

export const GET = withObservability("workspace.join", (request) =>
  joinWorkspaceResponse(request),
);
