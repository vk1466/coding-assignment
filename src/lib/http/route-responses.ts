import { getRequestContext } from "@/lib/observability";

export function currentRequestId(): string {
  return getRequestContext()?.requestId ?? "unknown";
}

/** The safe JSON error shape every route returns: `{ error, requestId }`. */
export function jsonError(message: string, status: number): Response {
  return Response.json(
    { error: message, requestId: currentRequestId() },
    { status },
  );
}

export type JsonBodyResult =
  { ok: true; body: unknown } | { ok: false; response: Response };

/** Parses a JSON body, or returns the 400 response to send back. */
export async function readJsonBody(request: Request): Promise<JsonBodyResult> {
  try {
    return { ok: true, body: await request.json() };
  } catch {
    return { ok: false, response: jsonError("Invalid JSON body", 400) };
  }
}
