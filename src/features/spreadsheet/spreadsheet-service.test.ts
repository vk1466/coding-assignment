import { readFileSync } from "node:fs";
import path from "node:path";

import { describe, expect, it } from "vitest";

import { type SpreadsheetRepository } from "./data/spreadsheet-repository";
import { SpreadsheetUserError } from "./errors";
import { SpreadsheetService } from "./spreadsheet-service";
import {
  type SheetCatalogEntry,
  type SheetPreview,
  type SheetQueryResult,
  type SpreadsheetSummary,
} from "./types";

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

describe("SpreadsheetService", () => {
  it("stores an upload on the workspace and deletes only that copy", async () => {
    const spreadsheets = service();
    const bytes = new Uint8Array(
      readFileSync(path.join(process.cwd(), "samples/sales.csv")),
    );

    const saved = await spreadsheets.upload({
      workspaceId: "workspace-a",
      fileName: "sales.csv",
      bytes,
    });
    await spreadsheets.upload({
      workspaceId: "workspace-b",
      fileName: "sales.csv",
      bytes,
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
      }),
    ).rejects.toBeInstanceOf(SpreadsheetUserError);
    expect(await spreadsheets.listSpreadsheets("workspace-a")).toEqual([]);
  });
});
