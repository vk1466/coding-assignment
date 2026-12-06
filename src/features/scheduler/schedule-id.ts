import { z } from "zod";

/** Scheduled message ids come from nanoid: URL-safe alphabet, 21 chars. */
const ScheduleIdSchema = z.string().regex(/^[A-Za-z0-9_-]{1,64}$/);

export function parseScheduleId(input: unknown): string | undefined {
  const parsed = ScheduleIdSchema.safeParse(input);
  return parsed.success ? parsed.data : undefined;
}
