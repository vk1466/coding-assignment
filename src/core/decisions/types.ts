import type { ChatIntent } from "./decision-view";

export interface DecisionColumn {
  name: string;
  type: string;
}

/** Sheet catalog passed to Jev. Names, types, and counts only — never row values. */
export interface DecisionSheet {
  sheetName: string;
  rowCount: number;
  columns: DecisionColumn[];
}

export interface DecisionTurn {
  role: "user" | "assistant";
  text: string;
}

export interface DecisionInput {
  requestId: string;
  workspaceId: string;
  latestUserMessage: string;
  recentTurns: DecisionTurn[];
  abortSignal?: AbortSignal;
}

export interface IntentDecision {
  /** True when the gate is off or Jev did not answer. Tools and prompt stay as they are. */
  passThrough: boolean;
  intent: ChatIntent;
  confidence: number;
  sheets: DecisionSheet[];
}

export type AnswerabilityStatus = "missing" | "assume" | "ready";

export type AnswerabilityDecision =
  | { applies: false }
  | {
      applies: true;
      status: AnswerabilityStatus;
      probability: number;
    };

export interface DecisionMaker {
  routeIntent(input: DecisionInput): Promise<IntentDecision>;
  checkAnswerable(input: DecisionInput): Promise<AnswerabilityDecision>;
}
