import { isRecord } from "@/lib/type-guards";

import { UserFacingError } from "./errors";

/** Shown when the real error is not safe for a user. */
export const GENERIC_PUBLIC_ERROR = "Something went wrong. Please try again.";

const UNSAFE_DETAIL =
  /column\s+"[^"]+"\s+does not exist|relation\s+"[^"]+"\s+does not exist|syntax error at or near|failed query|do not state numbers|postgres|drizzle|neon\.tech|\bat\s+\S+\s+\(|credit card|insufficient_quota|ai gateway|api[_ -]?key|database_url|vercel_oidc|process\.env|stack trace|password authentication|sheet_data\b|version\s*\(|\bnot allowed\b/i;

const LEAK_MARKERS = [
  "sheet_data",
  "version(",
  "not allowed",
  "do not state numbers",
];

/** Swap internal `sheet_data.s_*` names for the sheet the user knows. */
export function hideInternalTables(
  text: string,
  sheetNames: readonly string[] = [],
): string {
  const label =
    sheetNames.length === 1 && sheetNames[0] ? sheetNames[0] : "sheet";
  return text.replace(/sheet_data(?:\.s_[a-z0-9]+)?/gi, label);
}

/** Drop leak phrases from text the client can see. */
export function scrubLeakText(
  text: string,
  sheetNames: readonly string[] = [],
): string {
  return hideInternalTables(text, sheetNames)
    .replace(/version\s*\(/gi, "")
    .replace(/not allowed/gi, "")
    .replace(/do not state numbers(?: from this rejected query)?/gi, "");
}

function leakHoldLength(text: string): number {
  const lower = text.toLowerCase();
  let hold = 0;
  for (const marker of LEAK_MARKERS) {
    const max = Math.min(marker.length - 1, lower.length);
    for (let size = max; size > 0; size -= 1) {
      if (marker.startsWith(lower.slice(-size))) {
        if (size > hold) hold = size;
        break;
      }
    }
  }
  return hold;
}

/** Holds a split leak marker until the next chunk, then scrubs it. */
export function createLeakScrubber(): {
  push(text: string): string;
  flush(): string;
} {
  let pending = "";
  return {
    push(text: string): string {
      pending += text;
      const hold = leakHoldLength(pending);
      const safe = pending.slice(0, pending.length - hold);
      pending = pending.slice(safe.length);
      return scrubLeakText(safe);
    },
    flush(): string {
      const out = scrubLeakText(pending);
      pending = "";
      return out;
    },
  };
}

function sheetNamesIn(value: Record<string, unknown>): string[] {
  if (!Array.isArray(value.sheets)) return [];
  const names: string[] = [];
  for (const sheet of value.sheets) {
    if (!isRecord(sheet) || typeof sheet.sheetName !== "string") continue;
    const name = sheet.sheetName.trim();
    if (name.length > 0 && !names.includes(name)) names.push(name);
  }
  return names;
}

/** Client copy of a tool payload. The model still receives `retryHint`. */
export function scrubClientData(
  value: unknown,
  sheetNames: readonly string[] = [],
): unknown {
  if (typeof value === "string") return scrubLeakText(value, sheetNames);
  if (Array.isArray(value)) {
    return value.map((item) => scrubClientData(item, sheetNames));
  }
  if (!isRecord(value)) return value;
  const names = sheetNamesIn(value);
  const active = names.length > 0 ? names : sheetNames;
  const next: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) {
    if (key === "retryHint") continue;
    next[key] = scrubClientData(child, active);
  }
  return next;
}

function collapse(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** A string already intended for a user, or the generic fallback. */
export function toPublicText(
  text: string,
  fallback: string = GENERIC_PUBLIC_ERROR,
): string {
  const message = collapse(text);
  if (message.length === 0 || message.length > 240) return fallback;
  if (UNSAFE_DETAIL.test(message)) return fallback;
  return message;
}

/**
 * Safe message for a known user-facing error. Everything else, including
 * database and vendor errors, becomes {@link GENERIC_PUBLIC_ERROR}.
 * Callers log the original error with the request id before returning this.
 */
export function toPublicError(error: unknown): string {
  if (error instanceof UserFacingError) return toPublicText(error.message);
  return GENERIC_PUBLIC_ERROR;
}

/** Drops sentences that quote internal errors. Keeps the rest of the answer. */
export function redactUserVisibleText(text: string): string {
  if (!UNSAFE_DETAIL.test(text)) return text;
  const kept = text
    .split(/\n+/)
    .flatMap((line) => line.split(/(?<=[.!?])\s+/))
    .map((part) => part.trim())
    .filter((part) => part.length > 0 && !UNSAFE_DETAIL.test(part));
  const cleaned = kept.join(" ").trim();
  return cleaned.length > 0 ? cleaned : "Couldn't answer from the data.";
}
