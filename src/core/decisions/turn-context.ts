import type { DecisionTurn } from "./types";

/** Last messages before the current one. Three turns is about six messages. */
export const RECENT_TURN_MESSAGES = 6;
export const RECENT_TURN_CHARS = 280;
export const LATEST_MESSAGE_CHARS = 2000;

export interface TurnSnapshot {
  latestUserMessage: string;
  recentTurns: DecisionTurn[];
}

interface SnapshotMessage {
  role: string;
  content?: unknown;
  parts?: readonly unknown[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function trimText(text: string, max: number): string {
  const collapsed = text.replace(/\s+/g, " ").trim();
  if (collapsed.length <= max) return collapsed;
  return `${collapsed.slice(0, max - 1)}…`;
}

function partText(part: unknown): string {
  if (
    !isRecord(part) ||
    part.type !== "text" ||
    typeof part.text !== "string"
  ) {
    return "";
  }
  return part.text;
}

function messageText(message: SnapshotMessage): string {
  if (Array.isArray(message.parts)) {
    return message.parts.map((part) => partText(part)).join("");
  }
  if (typeof message.content === "string") return message.content;
  if (!Array.isArray(message.content)) return "";
  return message.content.map((part) => partText(part)).join("");
}

function asTurn(message: SnapshotMessage): DecisionTurn | null {
  if (message.role !== "user" && message.role !== "assistant") return null;
  const text = trimText(messageText(message), RECENT_TURN_CHARS);
  if (text.length === 0) return null;
  return { role: message.role, text };
}

/** Latest user message plus a short trimmed tail of the conversation before it. */
export function buildTurnSnapshot(
  messages: readonly SnapshotMessage[],
): TurnSnapshot {
  let latestIndex = -1;
  for (let index = messages.length - 1; index >= 0; index -= 1) {
    const message = messages[index];
    if (message?.role === "user") {
      latestIndex = index;
      break;
    }
  }
  if (latestIndex < 0) {
    return { latestUserMessage: "", recentTurns: [] };
  }
  const latest = messages[latestIndex];
  const latestUserMessage = latest
    ? trimText(messageText(latest), LATEST_MESSAGE_CHARS)
    : "";
  const recentTurns: DecisionTurn[] = [];
  for (const message of messages.slice(0, latestIndex)) {
    const turn = asTurn(message);
    if (turn) recentTurns.push(turn);
  }
  return {
    latestUserMessage,
    recentTurns: recentTurns.slice(-RECENT_TURN_MESSAGES),
  };
}
