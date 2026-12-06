import { toPublicError } from "@/core/public-error";

import { logger } from "./logger";
import { metrics, type MetricTags } from "./metrics";
import { runWithRequestContext } from "./request-context";
import { REQUEST_ID_HEADER } from "./request-id-header";
import { withSpan } from "./tracing";

/** `Context` is the Next.js route context (for example `{ params }`). */
export type RouteHandler<Context = unknown> = (
  request: Request,
  context: Context,
) => Promise<Response> | Response;

function readRequestId(request: Request): string {
  return request.headers.get(REQUEST_ID_HEADER) ?? crypto.randomUUID();
}

function pathOf(request: Request): string {
  try {
    return new URL(request.url).pathname;
  } catch {
    return request.url;
  }
}

function withRequestIdHeader(response: Response, requestId: string): Response {
  if (response.headers.get(REQUEST_ID_HEADER) === requestId) return response;
  const headers = new Headers(response.headers);
  headers.set(REQUEST_ID_HEADER, requestId);
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function recordRequestMetrics(
  tags: MetricTags & { route: string; method: string; status: number },
  durationMs: number,
): void {
  metrics.increment("http.requests", 1, tags);
  metrics.timing("http.request_duration_ms", durationMs, tags);
}

/**
 * Wrap an App Router route handler with request-scoped logging, metrics, and
 * a tracing span. Produces a safe 500 JSON `{ error, requestId }` on throw.
 */
export function withObservability<Context = unknown>(
  routeName: string,
  handler: RouteHandler<Context>,
): RouteHandler<Context> {
  return async function observed(
    request: Request,
    context: Context,
  ): Promise<Response> {
    const requestId = readRequestId(request);
    const method = request.method;
    const path = pathOf(request);
    const started = Date.now();

    return runWithRequestContext({ requestId }, () =>
      withSpan(
        `http.${routeName}`,
        { "http.method": method, "http.route": routeName, "http.path": path },
        async () => {
          logger.info("request.start", { route: routeName, method, path });
          try {
            const response = await handler(request, context);
            const durationMs = Date.now() - started;
            const status = response.status;
            logger.info("request.end", {
              route: routeName,
              method,
              path,
              status,
              durationMs,
            });
            recordRequestMetrics(
              { route: routeName, method, status },
              durationMs,
            );
            return withRequestIdHeader(response, requestId);
          } catch (err) {
            const durationMs = Date.now() - started;
            const error = err instanceof Error ? err : new Error(String(err));
            logger.error("request.error", {
              route: routeName,
              method,
              path,
              durationMs,
              error: { name: error.name, message: error.message },
            });
            metrics.increment("http.errors", 1, {
              route: routeName,
              method,
            });
            recordRequestMetrics(
              { route: routeName, method, status: 500 },
              durationMs,
            );
            return withRequestIdHeader(
              Response.json(
                { error: toPublicError(err), requestId },
                { status: 500 },
              ),
              requestId,
            );
          }
        },
      ),
    );
  };
}
