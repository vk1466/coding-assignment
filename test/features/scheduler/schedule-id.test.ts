import { nanoid } from "nanoid";
import { describe, expect, it } from "vitest";

import { parseScheduleId } from "@/features/scheduler/schedule-id";

describe("parseScheduleId", () => {
  it("accepts generated ids", () => {
    const id = nanoid();
    expect(parseScheduleId(id)).toBe(id);
  });

  it("rejects malformed ids", () => {
    for (const bad of ["", "a/b", "../x", "a b", "x".repeat(65), 5]) {
      expect(parseScheduleId(bad)).toBeUndefined();
    }
  });
});
