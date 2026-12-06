import { describe, expect, it } from "vitest";

import { UserFacingError } from "@/core/errors";
import {
  createLeakScrubber,
  GENERIC_PUBLIC_ERROR,
  redactUserVisibleText,
  scrubClientData,
  toPublicError,
} from "@/core/public-error";
import { SheetQueryError } from "@/features/spreadsheet/errors";

describe("toPublicError", () => {
  it("returns a user-facing message and hides unknown errors", () => {
    expect(toPublicError(new UserFacingError("The file is empty.", 400))).toBe(
      "The file is empty.",
    );
    expect(toPublicError(new Error('column "Order ID" does not exist'))).toBe(
      GENERIC_PUBLIC_ERROR,
    );
    expect(
      toPublicError(
        new SheetQueryError(
          'column "Order ID" does not exist Do not state numbers from this rejected query.',
        ),
      ),
    ).toBe(GENERIC_PUBLIC_ERROR);
    expect(toPublicError("nope")).toBe(GENERIC_PUBLIC_ERROR);
  });

  it("removes a pasted database error from a final answer", () => {
    const text = redactUserVisibleText(
      'North is 10. column "Order ID" does not exist. Do not state numbers from this rejected query.',
    );
    expect(text).toBe("North is 10.");
    expect(text).not.toMatch(/does not exist|Do not state numbers/);
  });

  it("scrubs split leak markers and rejected tool payloads", () => {
    const scrubber = createLeakScrubber();
    const streamed = [
      scrubber.push("North is 10. select version"),
      scrubber.push("() from sheet_"),
      scrubber.push("data.s_ba6cl5t1yc3j5b4f."),
      scrubber.flush(),
    ].join("");
    expect(streamed).toContain("North is 10.");
    expect(streamed).not.toMatch(/version\(|sheet_data\./i);

    const part = scrubClientData({
      type: "tool-querySheets",
      state: "output-available",
      input: { sql: "select version() from sheet_data.s_ba6cl5t1yc3j5b4f" },
      output: {
        ok: false,
        retryHint:
          'The function "version" is not allowed. Do not state numbers from this rejected query.',
        sql: "select sum(units) from sheet_data.s_ba6cl5t1yc3j5b4f",
        sheets: [{ sheetName: "Units" }],
      },
    });
    expect(JSON.stringify(part)).not.toMatch(
      /not allowed|Do not state numbers|version\(|sheet_data\./i,
    );
    expect(part).toMatchObject({
      output: {
        ok: false,
        sql: "select sum(units) from Units",
      },
    });
  });
});
