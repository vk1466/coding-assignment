import { logger } from "./logger";

export type MetricTags = Record<string, string | number | boolean>;

export interface MetricsClient {
  increment(name: string, value?: number, tags?: MetricTags): void;
  timing(name: string, durationMs: number, tags?: MetricTags): void;
  gauge(name: string, value: number, tags?: MetricTags): void;
}

type MetricKind = "counter" | "timing" | "gauge";

/**
 * Placeholder metrics sink: emits a structured log line per metric so values
 * are visible in Vercel logs today. Swap for an OTel metrics / Datadog client
 * later without touching any callers.
 */
class ConsoleMetricsClient implements MetricsClient {
  private emit(
    kind: MetricKind,
    name: string,
    value: number,
    tags?: MetricTags,
  ): void {
    logger.info("metric", {
      metric: { kind, name, value, ...(tags ? { tags } : {}) },
    });
  }

  increment(name: string, value = 1, tags?: MetricTags): void {
    this.emit("counter", name, value, tags);
  }

  timing(name: string, durationMs: number, tags?: MetricTags): void {
    this.emit("timing", name, durationMs, tags);
  }

  gauge(name: string, value: number, tags?: MetricTags): void {
    this.emit("gauge", name, value, tags);
  }
}

export const metrics: MetricsClient = new ConsoleMetricsClient();
