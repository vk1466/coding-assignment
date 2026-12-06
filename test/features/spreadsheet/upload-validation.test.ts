import { describe, expect, it } from "vitest";

import {
  SPREADSHEET_LIMITS,
  UPLOAD_BODY_OVERHEAD_BYTES,
} from "@/features/spreadsheet/limits";
import {
  contentLengthError,
  fileTooLargeMessage,
  uploadFileError,
  uploadLimitHint,
} from "@/features/spreadsheet/upload-validation";

describe("upload validation", () => {
  it("names the file size and the 4 MB cap", () => {
    const bytes = Math.round(6.2 * 1024 * 1024);
    expect(fileTooLargeMessage(bytes)).toBe("File is 6.2 MB; max is 4 MB");
    expect(fileTooLargeMessage(SPREADSHEET_LIMITS.maxBytes + 1)).toBe(
      "File is 4.1 MB; max is 4 MB",
    );
  });

  it("describes the caps on the upload area", () => {
    expect(uploadLimitHint()).toBe(
      "Up to 4 MB, 50,000 rows, and 50 columns per sheet. 10 files and 200,000 rows per workspace.",
    );
  });

  it("rejects the wrong type or an oversize file before upload", () => {
    expect(uploadFileError({ name: "notes.txt", size: 20 })).toBe(
      "Upload a .csv or .xlsx file.",
    );
    expect(uploadFileError({ name: "empty.csv", size: 0 })).toBe(
      "The file is empty.",
    );
    expect(
      uploadFileError({
        name: "big.CSV",
        size: SPREADSHEET_LIMITS.maxBytes + 1,
      }),
    ).toBe("File is 4.1 MB; max is 4 MB");
    expect(uploadFileError({ name: "ok.xlsx", size: 32 })).toBeNull();
  });

  it("flags an oversize content-length and allows multipart overhead", () => {
    const maxBody = SPREADSHEET_LIMITS.maxBytes + UPLOAD_BODY_OVERHEAD_BYTES;
    expect(contentLengthError(null)).toBeNull();
    expect(contentLengthError(String(maxBody))).toBeNull();
    expect(contentLengthError(String(Math.round(6.2 * 1024 * 1024)))).toBe(
      "File is 6.2 MB; max is 4 MB",
    );
  });
});
