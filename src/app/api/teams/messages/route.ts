import "@/app/wiring";

import { handleTeamsWebhook } from "@/features/teams";
import { withObservability } from "@/lib/observability";

export const maxDuration = 60;

export const POST = withObservability("teams.messages", (request) =>
  handleTeamsWebhook(request),
);
