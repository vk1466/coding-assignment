import type { AiGatewayClient } from "@/lib/clients/ai-gateway";
import { env } from "@/lib/config/env";

import { loadDecisionSheetCatalog } from "./catalog";
import { ModelDecisionMaker } from "./model-decision-maker";
import { PassThroughDecisionMaker } from "./pass-through-decision-maker";
import type { DecisionMaker } from "./types";

/** Jev when decisions are enabled, otherwise the open gate. */
export function createDecisionMaker(
  client: Pick<AiGatewayClient, "decide">,
): DecisionMaker {
  if (!env.DECISIONS_ENABLED) return new PassThroughDecisionMaker();
  return new ModelDecisionMaker(client, loadDecisionSheetCatalog);
}
