import { isSpanContextValid, trace } from "@opentelemetry/api";

import { env, type LogLevel } from "@/lib/config/env";

import { getRequestContext } from "./request-context";

export type LogContext = Record<string, unknown>;

export interface Logger {
  debug(message: string, context?: LogContext): void;
  info(message: string, context?: LogContext): void;
  warn(message: string, context?: LogContext): void;
  error(message: string, context?: LogContext): void;
  child(context: LogContext): Logger;
}

const LEVEL_WEIGHT: Record<LogLevel, number> = {
  debug: 10,
  info: 20,
  warn: 30,
  error: 40,
};

interface LogLine {
  timestamp: string;
  level: LogLevel;
  message: string;
  service: string;
  env: string;
  requestId?: string;
  traceId?: string;
  spanId?: string;
  [key: string]: unknown;
}

function activeTraceIds(): { traceId?: string; spanId?: string } {
  const span = trace.getActiveSpan();
  if (!span) return {};
  const ctx = span.spanContext();
  if (!isSpanContextValid(ctx)) return {};
  return { traceId: ctx.traceId, spanId: ctx.spanId };
}

function serviceEnv(): string {
  return env.VERCEL_ENV ?? env.NODE_ENV;
}

function emit(line: LogLine): void {
  const payload = JSON.stringify(line);
  // The observability module is the single allowed `console` consumer
  // (see the eslint override in `eslint.config.mjs`).
  switch (line.level) {
    case "debug":
      console.debug(payload);
      return;
    case "info":
      console.info(payload);
      return;
    case "warn":
      console.warn(payload);
      return;
    case "error":
      console.error(payload);
      return;
  }
}

class StructuredLogger implements Logger {
  constructor(private readonly bound: LogContext = {}) {}

  private write(level: LogLevel, message: string, context?: LogContext): void {
    if (LEVEL_WEIGHT[level] < LEVEL_WEIGHT[env.LOG_LEVEL]) return;
    const request = getRequestContext();
    const { traceId, spanId } = activeTraceIds();
    const line: LogLine = {
      timestamp: new Date().toISOString(),
      level,
      message,
      service: env.APP_NAME,
      env: serviceEnv(),
      ...(request?.requestId ? { requestId: request.requestId } : {}),
      ...(traceId ? { traceId } : {}),
      ...(spanId ? { spanId } : {}),
      ...this.bound,
      ...(context ?? {}),
    };
    emit(line);
  }

  debug(message: string, context?: LogContext): void {
    this.write("debug", message, context);
  }
  info(message: string, context?: LogContext): void {
    this.write("info", message, context);
  }
  warn(message: string, context?: LogContext): void {
    this.write("warn", message, context);
  }
  error(message: string, context?: LogContext): void {
    this.write("error", message, context);
  }
  child(context: LogContext): Logger {
    return new StructuredLogger({ ...this.bound, ...context });
  }
}

export const logger: Logger = new StructuredLogger();
