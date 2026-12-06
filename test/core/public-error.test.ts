import { describe, expect, it } from "vitest";

import { UserFacingError } from "@/core/errors";
import {
  GENERIC_PUBLIC_ERROR,
  redactUserVisibleText,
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
});
