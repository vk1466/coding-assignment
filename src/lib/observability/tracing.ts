import {
  type Attributes,
  SpanStatusCode,
  trace,
  type Tracer,
} from "@opentelemetry/api";

import { env } from "@/lib/config/env";

function tracer(): Tracer {
  return trace.getTracer(env.APP_NAME);
}

export async function withSpan<T>(
  name: string,
  attributes: Attributes,
  fn: () => Promise<T>,
): Promise<T> {
  return tracer().startActiveSpan(name, { attributes }, async (span) => {
    try {
      return await fn();
    } catch (err) {
      const error = err instanceof Error ? err : new Error(String(err));
      span.recordException(error);
      span.setStatus({ code: SpanStatusCode.ERROR, message: error.message });
      throw err;
    } finally {
      span.end();
    }
  });
}
