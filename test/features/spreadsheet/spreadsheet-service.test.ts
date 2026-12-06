import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { type SpreadsheetRepository } from "@/features/spreadsheet/data/spreadsheet-repository";
import { SpreadsheetUserError } from "@/features/spreadsheet/errors";
import { SPREADSHEET_LIMITS } from "@/features/spreadsheet/limits";
import { SpreadsheetService } from "@/features/spreadsheet/spreadsheet-service";
import {
  type SheetCatalogEntry,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "@/features/spreadsheet/types";

class MemorySpreadsheetRepository implements SpreadsheetRepository {
  private readonly rows: {
    workspaceId: string;
    summary: SpreadsheetSummary;
  }[] = [];

  saveSpreadsheet(
    input: Parameters<SpreadsheetRepository["saveSpreadsheet"]>[0],
  ): Promise<SpreadsheetSummary> {
    const id = `file-${String(this.rows.length + 1)}`;
    const summary: SpreadsheetSummary = {
      id,
      fileName: input.fileName,
      uploadedAt: "2024-01-01T00:00:00.000Z",
      sheets: input.parsed.sheets.map((sheet, index) => ({
        id: `${id}-${String(index)}`,
        sheetName: sheet.sheetName,
        rowCount: sheet.rows.length,
        columnCount: sheet.columns.length,
      })),
    };
    this.rows.push({ workspaceId: input.workspaceId, summary });
    return Promise.resolve(summary);
  }

  listSheetCatalog(): Promise<SheetCatalogEntry[]> {
    return Promise.resolve([]);
  }

  querySheets(): Promise<SheetQueryResult> {
    return Promise.reject(new Error("not used"));
  }

  listSpreadsheets(workspaceId: string): Promise<SpreadsheetSummary[]> {
    return Promise.resolve(
      this.rows
        .filter((row) => row.workspaceId === workspaceId)
        .map((row) => row.summary),
    );
  }

  getSheetPreview(): Promise<SheetPreview> {
    return Promise.reject(new SpreadsheetUserError("Sheet not found.", 404));
  }

  addExisting(workspaceId: string, files: { rowCount: number }[]): void {
    for (const file of files) {
      const id = `existing-${String(this.rows.length + 1)}`;
      this.rows.push({
        workspaceId,
        summary: {
          id,
          fileName: `${id}.csv`,
          uploadedAt: "2024-01-01T00:00:00.000Z",
          sheets: [
            {
              id: `${id}-0`,
              sheetName: "Sheet1",
              rowCount: file.rowCount,
              columnCount: 1,
            },
          ],
        },
      });
    }
  }

  deleteSpreadsheet(workspaceId: string, spreadsheetId: string): Promise<void> {
    const index = this.rows.findIndex(
      (row) =>
        row.summary.id === spreadsheetId && row.workspaceId === workspaceId,
    );
    if (index === -1) {
      return Promise.reject(
        new SpreadsheetUserError("Spreadsheet not found.", 404),
      );
    }
    this.rows.splice(index, 1);
    return Promise.resolve();
  }
}

function service(): SpreadsheetService {
  return new SpreadsheetService(new MemorySpreadsheetRepository());
}

function salesBytes(): Uint8Array {
  return new Uint8Array(
    readFileSync(path.join(process.cwd(), "samples/sales.csv")),
  );
}

function csvBytes(text: string): Uint8Array {
  return new TextEncoder().encode(text);
}

describe("SpreadsheetService", () => {
  it("stores an upload on the workspace and deletes only that copy", async () => {
    const spreadsheets = service();
    const bytes = salesBytes();

    const saved = await spreadsheets.upload({
      workspaceId: "workspace-a",
      fileName: "sales.csv",
      bytes,
      contentType: "text/csv",
    });
    await spreadsheets.upload({
      workspaceId: "workspace-b",
      fileName: "sales.csv",
      bytes,
      contentType: "text/csv",
    });

    expect(saved.sheets[0]?.rowCount).toBe(4);
    expect(
      (await spreadsheets.listSpreadsheets("workspace-a")).map(
        (file) => file.id,
      ),
    ).toEqual([saved.id]);
    await expect(
      spreadsheets.deleteSpreadsheet("workspace-b", saved.id),
    ).rejects.toBeInstanceOf(SpreadsheetUserError);
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toHaveLength(1);

    await spreadsheets.deleteSpreadsheet("workspace-a", saved.id);
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
    expect(await spreadsheets.listSpreadsheets("workspace-b")).toHaveLength(1);
  });

  it("does not save a file that has no rows", async () => {
    const spreadsheets = service();

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "empty.csv",
        bytes: new TextEncoder().encode(""),
        contentType: "text/csv",
      }),
    ).rejects.toBeInstanceOf(SpreadsheetUserError);
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
  });

  it("rejects a file over the byte limit before saving", async () => {
    const spreadsheets = service();
    const bytes = new Uint8Array(SPREADSHEET_LIMITS.maxBytes + 1);

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "big.csv",
        bytes,
        contentType: "text/csv",
      }),
    ).rejects.toThrow("File is 4.1 MB; max is 4 MB");
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
  });

  it("rejects another file when the workspace already has 10", async () => {
    const repository = new MemorySpreadsheetRepository();
    repository.addExisting(
      "workspace-a",
      Array.from({ length: SPREADSHEET_LIMITS.maxFilesPerWorkspace }, () => ({
        rowCount: 1,
      })),
    );
    const spreadsheets = new SpreadsheetService(repository);

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "sales.csv",
        bytes: salesBytes(),
        contentType: "text/csv",
      }),
    ).rejects.toThrow("Workspace already has 10 files; delete one first");
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toHaveLength(10);
  });

  it("rejects a sheet with more columns than the limit", async () => {
    const spreadsheets = service();
    const width = SPREADSHEET_LIMITS.maxColumns + 1;
    const header = Array.from(
      { length: width },
      (_, index) => `c${String(index)}`,
    );
    const csv = `${header.join(",")}\n${header.map(() => "1").join(",")}\n`;

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "wide.csv",
        bytes: csvBytes(csv),
        contentType: "text/csv",
      }),
    ).rejects.toThrow("Sheet has 51 columns; max is 50");
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
  });

  it("rejects a sheet over the row limit", async () => {
    const spreadsheets = service();
    const csv = `Name\n${"A\n".repeat(SPREADSHEET_LIMITS.maxRowsPerSheet + 1)}`;

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "tall.csv",
        bytes: csvBytes(csv),
        contentType: "text/csv",
      }),
    ).rejects.toThrow("Sheet has 50,001 rows; max is 50,000");
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
  });

  it("rejects an upload that would pass the workspace row cap", async () => {
    const repository = new MemorySpreadsheetRepository();
    repository.addExisting("workspace-a", [
      { rowCount: SPREADSHEET_LIMITS.maxTotalRowsPerWorkspace },
    ]);
    const spreadsheets = new SpreadsheetService(repository);

    await expect(
      spreadsheets.upload({
        workspaceId: "workspace-a",
        fileName: "sales.csv",
        bytes: salesBytes(),
        contentType: "text/csv",
      }),
    ).rejects.toThrow("Workspace would have 200,004 rows; max is 200,000");
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toHaveLength(1);
  });

  it("saves a file that lands exactly on the workspace row cap", async () => {
    const repository = new MemorySpreadsheetRepository();
    repository.addExisting("workspace-a", [
      { rowCount: SPREADSHEET_LIMITS.maxTotalRowsPerWorkspace - 4 },
    ]);
    const spreadsheets = new SpreadsheetService(repository);

    const saved = await spreadsheets.upload({
      workspaceId: "workspace-a",
      fileName: "sales.csv",
      bytes: salesBytes(),
      contentType: "text/csv",
    });

    expect(saved.sheets[0]?.rowCount).toBe(4);
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toHaveLength(2);
  });
});
