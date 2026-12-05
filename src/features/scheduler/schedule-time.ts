import { ScheduleValidationError } from "./errors";
import { MAX_SCHEDULE_LEAD_MS } from "./limits";

const LOCAL_DATE_TIME =
  /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2})(?:\.\d+)?)?$/;
const HAS_ZONE = /(?:Z|[+-]\d{2}:\d{2})$/i;

export function isValidTimeZone(timeZone: string): boolean {
  const zone = timeZone.trim();
  if (!zone) return false;
  try {
    Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

function part(
  parts: Intl.DateTimeFormatPart[],
  type: Intl.DateTimeFormatPartTypes,
): number {
  const value = parts.find((item) => item.type === type)?.value;
  if (!value) {
    throw new ScheduleValidationError("Could not read that timezone.");
  }
  return Number(value);
}

/** Milliseconds to add to UTC to get the zone's wall clock. */
function timeZoneOffsetMs(instant: Date, timeZone: string): number {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);
  let hour = part(parts, "hour");
  if (hour === 24) hour = 0;
  const asUtc = Date.UTC(
    part(parts, "year"),
    part(parts, "month") - 1,
    part(parts, "day"),
    hour,
    part(parts, "minute"),
    part(parts, "second"),
  );
  return asUtc - instant.getTime();
}

function calendarDate(year: number, month: number, day: number): boolean {
  if (month < 1 || month > 12 || day < 1) return false;
  const probe = new Date(Date.UTC(year, month - 1, day));
  return (
    probe.getUTCFullYear() === year &&
    probe.getUTCMonth() === month - 1 &&
    probe.getUTCDate() === day
  );
}

/** A zone-less ISO datetime is wall-clock time in `timeZone`. */
function wallTimeToUtc(when: string, timeZone: string): Date {
  const match = LOCAL_DATE_TIME.exec(when.trim());
  if (!match) return new Date(NaN);
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6] ?? 0);
  if (
    !calendarDate(year, month, day) ||
    hour > 23 ||
    minute > 59 ||
    second > 59
  ) {
    return new Date(NaN);
  }
  const wallAsUtc = Date.UTC(year, month - 1, day, hour, minute, second);
  let utc = wallAsUtc - timeZoneOffsetMs(new Date(wallAsUtc), timeZone);
  utc = wallAsUtc - timeZoneOffsetMs(new Date(utc), timeZone);
  return new Date(utc);
}

/**
 * Resolve `when` to an instant. An offset or `Z` is absolute. Without one,
 * the value is wall-clock time in `timeZone`. Rejects the past and anything
 * more than 30 days out.
 */
export function resolveRunAt(
  when: string,
  timeZone: string,
  now: Date = new Date(),
): Date {
  const zone = timeZone.trim();
  if (!isValidTimeZone(zone)) {
    throw new ScheduleValidationError(
      "That timezone is not a valid IANA timezone.",
    );
  }
  const trimmed = when.trim();
  const runAt = HAS_ZONE.test(trimmed)
    ? new Date(trimmed)
    : wallTimeToUtc(trimmed, zone);
  if (Number.isNaN(runAt.getTime())) {
    throw new ScheduleValidationError(
      "That time is not a valid ISO-8601 datetime.",
    );
  }
  if (runAt.getTime() <= now.getTime()) {
    throw new ScheduleValidationError("That time is in the past.");
  }
  if (runAt.getTime() - now.getTime() > MAX_SCHEDULE_LEAD_MS) {
    throw new ScheduleValidationError("That time is more than 30 days away.");
  }
  return runAt;
}

export function formatInTimeZone(date: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZoneName: "short",
  }).format(date);
}
