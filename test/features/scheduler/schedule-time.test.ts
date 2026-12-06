import { describe, expect, it } from "vitest";

import { ScheduleValidationError } from "@/features/scheduler/errors";
import { MAX_SCHEDULE_LEAD_MS } from "@/features/scheduler/limits";
import { resolveRunAt } from "@/features/scheduler/schedule-time";

const NOW = new Date("2026-12-05T20:00:00.000Z");
const ZONE = "America/Los_Angeles";

describe("resolveRunAt", () => {
  it("reads a zone-less datetime as wall time in the user timezone", () => {
    const runAt = resolveRunAt("2026-12-06T09:00:00", ZONE, NOW);
    expect(runAt.toISOString()).toBe("2026-12-06T17:00:00.000Z");
  });

  it("keeps an explicit offset as an absolute instant", () => {
    const runAt = resolveRunAt("2026-12-06T09:00:00-08:00", ZONE, NOW);
    expect(runAt.toISOString()).toBe("2026-12-06T17:00:00.000Z");
  });

  it("uses daylight saving when the wall time falls in summer", () => {
    const runAt = resolveRunAt(
      "2026-07-06T09:00:00",
      ZONE,
      new Date("2026-07-01T00:00:00.000Z"),
    );
    expect(runAt.toISOString()).toBe("2026-07-06T16:00:00.000Z");
  });

  it("rejects a time in the past", () => {
    expect(() => resolveRunAt("2000-01-01T00:00:00Z", ZONE, NOW)).toThrow(
      ScheduleValidationError,
    );
    expect(() => resolveRunAt("2000-01-01T00:00:00Z", ZONE, NOW)).toThrow(
      /past/,
    );
  });

  it("rejects a timezone that is not IANA", () => {
    expect(() =>
      resolveRunAt("2026-12-06T09:00:00Z", "Not/AZone", NOW),
    ).toThrow(/IANA/);
  });

  it("rejects anything more than 30 days out and allows the boundary", () => {
    const boundary = new Date(NOW.getTime() + MAX_SCHEDULE_LEAD_MS);
    expect(resolveRunAt(boundary.toISOString(), ZONE, NOW).toISOString()).toBe(
      boundary.toISOString(),
    );
    const tooFar = new Date(boundary.getTime() + 1000);
    expect(() => resolveRunAt(tooFar.toISOString(), ZONE, NOW)).toThrow(
      /30 days/,
    );
  });
});
