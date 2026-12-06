import { UserFacingError } from "./errors";

/** Shown when the real error is not safe for a user. */
export const GENERIC_PUBLIC_ERROR = "Something went wrong. Please try again.";

const UNSAFE_DETAIL =
  /column\s+"[^"]+"\s+does not exist|relation\s+"[^"]+"\s+does not exist|syntax error at or near|failed query|do not state numbers|postgres|drizzle|neon\.tech|\bat\s+\S+\s+\(|credit card|insufficient_quota|ai gateway|api[_ -]?key|database_url|vercel_oidc|process\.env|stack trace|password authentication/i;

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
