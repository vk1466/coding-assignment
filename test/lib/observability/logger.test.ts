import { trace, TraceFlags } from "@opentelemetry/api";
import type { MockInstance } from "vitest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { logger } from "@/lib/observability/logger";
import { runWithRequestContext } from "@/lib/observability/request-context";

interface LogPayload {
  level: string;
  message: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  service: string;
  env: string;
  timestamp: string;
}

type ConsoleSpy = MockInstance<Console["info"]>;

function parseLast(spy: ConsoleSpy): LogPayload {
  const call = spy.mock.calls.at(-1) as unknown[] | undefined;
  if (!call || call.length === 0) throw new Error("no log call recorded");
  const raw = call[0];
  if (typeof raw !== "string") throw new Error("log payload not a string");
  const parsed: unknown = JSON.parse(raw);
  return parsed as LogPayload;
}

describe("logger", () => {
  let infoSpy: ConsoleSpy;
  let debugSpy: ConsoleSpy;

  beforeEach(() => {
    infoSpy = vi.spyOn(console, "info").mockImplementation(() => undefined);
    debugSpy = vi.spyOn(console, "debug").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("emits structured JSON with requestId from async context", () => {
    runWithRequestContext({ requestId: "req-123" }, () => {
      logger.info("hello", { extra: 1 });
    });
    const payload = parseLast(infoSpy);
    expect(payload.level).toBe("info");
    expect(payload.message).toBe("hello");
    expect(payload.requestId).toBe("req-123");
    expect(payload.service).toBeTypeOf("string");
    expect(payload.timestamp).toMatch(/\dT\d/);
  });

  it("auto-attaches active OTel trace and span ids", () => {
    const span = trace.wrapSpanContext({
      traceId: "0123456789abcdef0123456789abcdef",
      spanId: "fedcba9876543210",
      traceFlags: TraceFlags.SAMPLED,
    });
    vi.spyOn(trace, "getActiveSpan").mockReturnValue(span);
    logger.info("traced");
    const payload = parseLast(infoSpy);
    expect(payload.traceId).toBe("0123456789abcdef0123456789abcdef");
    expect(payload.spanId).toBe("fedcba9876543210");
  });

  it("respects LOG_LEVEL: debug is suppressed when level >= info", () => {
    logger.debug("skip me");
    expect(debugSpy).not.toHaveBeenCalled();
  });
});
