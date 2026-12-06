import {
  type ChatIntent,
  type DecisionBadge,
  INTENT_LABELS,
} from "./decision-view";
import type {
  AnswerabilityDecision,
  AnswerabilityStatus,
  DecisionSheet,
  IntentDecision,
} from "./types";

/** Route only when Jev's choice confidence is at least this. Otherwise the turn is unclear. */
export const INTENT_CONFIDENCE_THRESHOLD = 0.6;

/** Below this, the sheets are treated as missing the columns the question needs. */
export const ANSWERABLE_MISSING_BELOW = 0.35;

/** At or above this, the model may answer without an assumption line. */
export const ANSWERABLE_READY_AT = 0.7;

/** A scheduled turn is a data prompt when this boolean is at least this probability. */
export const DATA_PROMPT_AT = 0.5;

/** Jev must return within this or the turn continues without a gate. */
export const DECISION_TIMEOUT_MS = 1500;

export type ToolSelection = "all" | "none" | "spreadsheet" | "scheduler";

const INTENT_HINTS: Record<ChatIntent, string> = {
  spreadsheet_question:
    "Intent: spreadsheet question — answer with the spreadsheet tools.",
  schedule_message:
    "Intent: schedule a message — use the scheduler tools for one one-time message.",
  manage_schedules: "Intent: manage schedules — list or cancel only.",
  unsupported:
    "Intent: unsupported — say in one or two sentences that this is not supported. Do not offer a shorter or partial version. You can answer questions about uploaded spreadsheets and schedule a one-time message.",
  small_talk_or_help:
    "Intent: small talk or help — reply briefly without tools. Do not announce a tool call.",
  unclear:
    "Intent: unclear — ask one short clarifying question. Do not call a tool, and do not say that you are calling one.",
};

export function applyIntentPolicy(
  choice: ChatIntent,
  confidence: number,
): { intent: ChatIntent; confidence: number } {
  if (confidence >= INTENT_CONFIDENCE_THRESHOLD) {
    return { intent: choice, confidence };
  }
  return { intent: "unclear", confidence };
}

export function applyAnswerabilityPolicy(
  probability: number,
): AnswerabilityStatus {
  if (probability < ANSWERABLE_MISSING_BELOW) return "missing";
  if (probability >= ANSWERABLE_READY_AT) return "ready";
  return "assume";
}

export function answerabilityApplies(
  intent: ChatIntent,
  dataPromptProbability: number,
): boolean {
  if (intent === "spreadsheet_question") return true;
  return (
    intent === "schedule_message" && dataPromptProbability >= DATA_PROMPT_AT
  );
}

export function toolSelectionFor(
  intent: IntentDecision,
  _answerability: AnswerabilityDecision,
  options?: { hasHistory?: boolean },
): ToolSelection {
  if (intent.passThrough) return "all";
  if (intent.intent === "spreadsheet_question") {
    // Keep the query tools even when a measure looks missing, so the model
    // can check values and give the closest answer instead of only asking.
    return "spreadsheet";
  }
  if (
    intent.intent === "schedule_message" ||
    intent.intent === "manage_schedules"
  ) {
    return "scheduler";
  }
  if (intent.intent === "unclear" && options?.hasHistory) return "all";
  return "none";
}

function columnSummary(sheets: DecisionSheet[]): string {
  if (sheets.length === 0) return "no sheets are uploaded";
  return sheets
    .map((sheet) => {
      const columns = sheet.columns
        .map((column) => `${column.name} (${column.type})`)
        .join(", ");
      return `${sheet.sheetName} (${String(sheet.rowCount)} rows): ${columns || "no columns"}`;
    })
    .join("; ");
}

function intentHint(intent: ChatIntent, hasHistory: boolean): string {
  if (intent === "unclear" && hasHistory) {
    return 'Intent: unclear — the user is continuing the conversation. Use the earlier messages to resolve a short reply such as "B", "option B", or a restatement. Do not ask them to paste the options again. Check the data before asking anything else.';
  }
  return INTENT_HINTS[intent];
}

export function decisionHints(
  intent: IntentDecision,
  answerability: AnswerabilityDecision,
  options?: { hasHistory?: boolean },
): string[] {
  if (intent.passThrough) return [];
  const hints = [intentHint(intent.intent, options?.hasHistory === true)];
  if (!answerability.applies) return hints;
  const columns = columnSummary(intent.sheets);
  if (answerability.status === "missing") {
    if (intent.intent === "schedule_message") {
      hints.push(
        `Answerability: low — Do not schedule a spreadsheet answer. Say what data is missing and which columns exist (${columns}).`,
      );
      return hints;
    }
    hints.push(
      `Answerability: low — do not invent a missing measure such as profit, cost, or margin. Check columns and distinct values. If a word is not a column or a stored value, say so in one line and answer from the columns that exist (${columns}).`,
    );
    return hints;
  }
  if (answerability.status === "assume") {
    hints.push(
      `Answerability: uncertain — you may continue, but state your assumptions in one line. Columns: ${columns}.`,
    );
  }
  return hints;
}

export function decisionBadgeFor(intent: IntentDecision): DecisionBadge | null {
  if (intent.passThrough) return null;
  return {
    intent: intent.intent,
    label: INTENT_LABELS[intent.intent],
    confidence: intent.confidence,
  };
}
