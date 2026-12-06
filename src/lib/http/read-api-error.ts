import { toPublicText } from "@/core/public-error";
import { REQUEST_ID_HEADER } from "@/lib/observability/request-id-header";

function withRequestId(message: string, requestId: string | null): string {
  if (!requestId) return message;
  const sentence = /[.!?]$/.test(message) ? message : `${message}.`;
  return `${sentence} Request ID: ${requestId}`;
}

/** Reads `{ error, requestId }` from an API response. Safe to show in the UI. */
export async function readApiError(
  response: Response,
  fallback = "Something went wrong.",
): Promise<string> {
  const headerId = response.headers.get(REQUEST_ID_HEADER);
  try {
    const body: unknown = await response.json();
    if (typeof body !== "object" || body === null) {
      return withRequestId(fallback, headerId);
    }
    const error = "error" in body ? body.error : undefined;
    const bodyId = "requestId" in body ? body.requestId : undefined;
    const message =
      typeof error === "string" && error.trim().length > 0
        ? toPublicText(error.trim(), fallback)
        : fallback;
    const requestId =
      typeof bodyId === "string" && bodyId.trim().length > 0
        ? bodyId.trim()
        : headerId;
    return withRequestId(message, requestId);
  } catch {
    return withRequestId(fallback, headerId);
  }
}
