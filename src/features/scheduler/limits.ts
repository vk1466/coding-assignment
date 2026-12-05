/** One-time schedules only. Far enough for "next month", short enough to keep. */
export const MAX_SCHEDULE_LEAD_MS = 30 * 24 * 60 * 60 * 1000;

export const SCHEDULER_LIMITS = {
  maxContentChars: 2_000,
  upcomingLimit: 20,
  deliveredLimit: 30,
} as const;
