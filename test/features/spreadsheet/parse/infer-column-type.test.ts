import { describe, expect, it } from "vitest";

import { inferColumnType } from "@/features/spreadsheet/parse/infer-column-type";

describe("inferColumnType", () => {
  it("infers integers, numerics, and booleans", () => {
    expect(inferColumnType([1, 2, null, ""])).toBe("integer");
    expect(inferColumnType([1, 2.5])).toBe("numeric");
    expect(inferColumnType(["19.50", "40"])).toBe("numeric");
    expect(inferColumnType(["true", "no", "YES", ""])).toBe("boolean");
    expect(inferColumnType([true, false])).toBe("boolean");
  });

  it("treats blanks as missing and mixed values as text", () => {
    expect(inferColumnType(["", null])).toBe("text");
    expect(inferColumnType(["true", "1"])).toBe("text");
    expect(inferColumnType(["007"])).toBe("text");
    expect(inferColumnType(["north", 1])).toBe("text");
  });

  it("keeps values outside int4 as numeric", () => {
    expect(inferColumnType([2_147_483_648])).toBe("numeric");
    expect(inferColumnType(["2147483648"])).toBe("numeric");
  });

  it("infers dates and timestamps", () => {
    expect(inferColumnType(["2024-01-02", "2024-03-04", null])).toBe("date");
    expect(inferColumnType(["2024-02-31"])).toBe("text");
    expect(inferColumnType(["2024-01-02T15:04:05Z"])).toBe("timestamp");
    expect(inferColumnType(["2024-01-02", "2024-01-02T15:04:05Z"])).toBe(
      "timestamp",
    );
    expect(inferColumnType([new Date("2024-01-02T00:00:00Z")])).toBe("date");
    expect(inferColumnType([new Date("2024-01-02T15:04:05Z")])).toBe(
      "timestamp",
    );
  });
});
