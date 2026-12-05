import { logger } from "./logger";
import { metrics } from "./metrics";
import { runWithRequestContext } from "./request-context";
import { withSpan } from "./tracing";

const REQUEST_ID_HEADER = "x-request-id";

export type RouteHandler = (request: Request) => Promise<Response> | Response;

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

/**
 * Wrap an App Router route handler with request-scoped logging, metrics, and
 * a tracing span. Produces a safe 500 JSON `{ error, requestId }` on throw.
 */
export function withObservability(
  routeName: string,
  handler: RouteHandler,
): RouteHandler {
  return async function observed(request: Request): Promise<Response> {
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
            const response = await handler(request);
            const durationMs = Date.now() - started;
            const status = response.status;
            logger.info("request.end", {
              route: routeName,
              method,
              path,
              status,
              durationMs,
            });
            metrics.increment("http.requests", 1, {
              route: routeName,
              method,
              status,
            });
            metrics.timing("http.request_duration_ms", durationMs, {
              route: routeName,
              method,
              status,
            });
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
            metrics.increment("http.requests", 1, {
              route: routeName,
              method,
              status: 500,
            });
            metrics.timing("http.request_duration_ms", durationMs, {
              route: routeName,
              method,
              status: 500,
            });
            return withRequestIdHeader(
              Response.json(
                { error: "Internal error", requestId },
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
