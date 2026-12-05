import { describe, expect, it } from "vitest";

import { formatDecisionBadge } from "./decision-view";
import {
  answerabilityApplies,
  applyAnswerabilityPolicy,
  applyIntentPolicy,
  decisionHints,
  toolSelectionFor,
} from "./policy";
import type { IntentDecision } from "./types";

const sheets = [
  {
    sheetName: "sales",
    rowCount: 4,
    columns: [{ name: "Amount", type: "numeric" }],
  },
];

function intent(
  name: IntentDecision["intent"],
  confidence: number,
  passThrough = false,
): IntentDecision {
  return { passThrough, intent: name, confidence, sheets };
}

describe("decision policy", () => {
  it("routes at the confidence threshold and treats anything lower as unclear", () => {
    expect(applyIntentPolicy("spreadsheet_question", 0.6).intent).toBe(
      "spreadsheet_question",
    );
    expect(applyIntentPolicy("spreadsheet_question", 0.59).intent).toBe(
      "unclear",
    );
  });

  it("splits answerability into missing, assume, and ready", () => {
    expect(applyAnswerabilityPolicy(0.34)).toBe("missing");
    expect(applyAnswerabilityPolicy(0.35)).toBe("assume");
    expect(applyAnswerabilityPolicy(0.69)).toBe("assume");
    expect(applyAnswerabilityPolicy(0.7)).toBe("ready");
  });

  it("checks answerability for spreadsheet questions and data prompts only", () => {
    expect(answerabilityApplies("spreadsheet_question", 0)).toBe(true);
    expect(answerabilityApplies("schedule_message", 0.5)).toBe(true);
    expect(answerabilityApplies("schedule_message", 0.49)).toBe(false);
    expect(answerabilityApplies("unsupported", 1)).toBe(false);
  });

  it("withholds tools for unsupported, unclear, and unanswerable questions", () => {
    expect(
      toolSelectionFor(intent("unsupported", 0.9), { applies: false }),
    ).toBe("none");
    expect(toolSelectionFor(intent("unclear", 0.4), { applies: false })).toBe(
      "none",
    );
    expect(
      toolSelectionFor(intent("spreadsheet_question", 0.9), {
        applies: true,
        status: "missing",
        probability: 0.1,
      }),
    ).toBe("none");
    expect(
      toolSelectionFor(intent("schedule_message", 0.9), { applies: false }),
    ).toBe("scheduler");
    expect(
      toolSelectionFor(intent("unclear", 0, true), { applies: false }),
    ).toBe("all");
  });

  it("formats the assistant badge as a label and a percent", () => {
    expect(
      formatDecisionBadge({
        intent: "spreadsheet_question",
        label: "Spreadsheet question",
        confidence: 0.924,
      }),
    ).toBe("Spreadsheet question · 92%");
  });

  it("names the missing columns in the unanswerable hint", () => {
    const hints = decisionHints(intent("spreadsheet_question", 0.9), {
      applies: true,
      status: "missing",
      probability: 0.1,
    });
    expect(hints.join("\n")).toContain("Do not query.");
    expect(hints.join("\n")).toContain("Amount (numeric)");
    expect(
      decisionHints(intent("unclear", 0, true), { applies: false }),
    ).toEqual([]);
  });
});
