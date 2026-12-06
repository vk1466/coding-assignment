import type { AiGatewayClient } from "@/lib/clients/ai-gateway";
import { env } from "@/lib/config/env";

import { loadDecisionSheetCatalog } from "./catalog";
import { ModelDecisionMaker } from "./model-decision-maker";
import { PassThroughDecisionMaker } from "./pass-through-decision-maker";
import type { DecisionMaker } from "./types";

export { registerDecisionSheetCatalog } from "./catalog";
export {
  type ChatIntent,
  type DecisionBadge,
  formatDecisionBadge,
  INTENT_LABELS,
  isChatIntent,
  parseDecisionBadge,
} from "./decision-view";
export { ModelDecisionMaker } from "./model-decision-maker";
export { PassThroughDecisionMaker } from "./pass-through-decision-maker";
export {
  ANSWERABLE_MISSING_BELOW,
  ANSWERABLE_READY_AT,
  DATA_PROMPT_AT,
  DECISION_TIMEOUT_MS,
  decisionBadgeFor,
  decisionHints,
  INTENT_CONFIDENCE_THRESHOLD,
  type ToolSelection,
  toolSelectionFor,
} from "./policy";
export { buildTurnSnapshot } from "./turn-context";
export type {
  AnswerabilityDecision,
  DecisionInput,
  DecisionMaker,
  DecisionSheet,
  DecisionTurn,
  IntentDecision,
} from "./types";

/** Jev when decisions are enabled, otherwise the open gate. */
export function createDecisionMaker(
  client: Pick<AiGatewayClient, "decide">,
): DecisionMaker {
  if (!env.DECISIONS_ENABLED) return new PassThroughDecisionMaker();
  return new ModelDecisionMaker(client, loadDecisionSheetCatalog);
}
