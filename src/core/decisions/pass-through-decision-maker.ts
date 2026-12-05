import type {
  AnswerabilityDecision,
  DecisionMaker,
  IntentDecision,
} from "./types";

const openIntent: IntentDecision = {
  passThrough: true,
  intent: "unclear",
  confidence: 0,
  sheets: [],
};

const skipped: AnswerabilityDecision = { applies: false };

/** No gate. The chat agent keeps every tool and the current system prompt. */
export class PassThroughDecisionMaker implements DecisionMaker {
  routeIntent(): Promise<IntentDecision> {
    return Promise.resolve(openIntent);
  }

  checkAnswerable(): Promise<AnswerabilityDecision> {
    return Promise.resolve(skipped);
  }
}
