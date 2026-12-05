export const CHAT_INTENTS = [
  "spreadsheet_question",
  "schedule_message",
  "manage_schedules",
  "unsupported",
  "small_talk_or_help",
  "unclear",
] as const;

export type ChatIntent = (typeof CHAT_INTENTS)[number];

export const INTENT_LABELS: Record<ChatIntent, string> = {
  spreadsheet_question: "Spreadsheet question",
  schedule_message: "Schedule message",
  manage_schedules: "Manage schedules",
  unsupported: "Unsupported",
  small_talk_or_help: "Small talk",
  unclear: "Unclear",
};

/** Shown on an assistant message. Absent when the turn was not gated. */
export interface DecisionBadge {
  intent: ChatIntent;
  label: string;
  confidence: number;
}

export function isChatIntent(value: string): value is ChatIntent {
  return (CHAT_INTENTS as readonly string[]).includes(value);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function formatDecisionBadge(badge: DecisionBadge): string {
  const percent = Math.min(
    100,
    Math.max(0, Math.round(badge.confidence * 100)),
  );
  return `${badge.label} · ${String(percent)}%`;
}

/** Read the badge off UI message metadata. Unknown shapes are ignored. */
export function parseDecisionBadge(metadata: unknown): DecisionBadge | null {
  if (!isRecord(metadata) || !isRecord(metadata.decision)) return null;
  const decision = metadata.decision;
  if (typeof decision.intent !== "string" || !isChatIntent(decision.intent)) {
    return null;
  }
  if (typeof decision.label !== "string") return null;
  const label = decision.label.trim();
  if (label.length === 0 || label.length > 80) return null;
  if (
    typeof decision.confidence !== "number" ||
    !Number.isFinite(decision.confidence) ||
    decision.confidence < 0 ||
    decision.confidence > 1
  ) {
    return null;
  }
  return { intent: decision.intent, label, confidence: decision.confidence };
}
