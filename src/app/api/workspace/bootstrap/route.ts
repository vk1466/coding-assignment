import { withObservability } from "@/lib/observability";
import { bootstrapWorkspaceResponse } from "@/lib/workspace/http";

export const GET = withObservability("workspace.bootstrap", (request) =>
  bootstrapWorkspaceResponse(request),
);
