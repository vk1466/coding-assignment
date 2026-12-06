import { bootstrapWorkspaceResponse } from "@/features/workspace";
import { withObservability } from "@/lib/observability";

export const GET = withObservability("workspace.bootstrap", (request) =>
  bootstrapWorkspaceResponse(request),
);
