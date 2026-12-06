import { readFileSync } from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getSpreadsheetService } from "@/features/spreadsheet/spreadsheet-factory";
import { getWorkspaceRepository } from "@/features/workspace";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("SpreadsheetService", () => {
  const workspaceId = `w${"i".repeat(20)}`;
  const repository = getWorkspaceRepository();

  afterAll(async () => {
    const { getDb, spreadsheets, workspaces } =
      await import("@/lib/clients/neon");
    const { eq } = await import("drizzle-orm");
    const db = getDb();
    await db
      .delete(spreadsheets)
      .where(eq(spreadsheets.workspaceId, workspaceId));
    await db.delete(workspaces).where(eq(workspaces.id, workspaceId));
  });

  it("saves, lists, previews, and deletes a spreadsheet", async () => {
    const now = new Date();
    await repository.insert({
      id: workspaceId,
      createdAt: now,
      lastSeenAt: now,
    });

    const bytes = new Uint8Array(
      readFileSync(path.join(process.cwd(), "samples/sales.csv")),
    );
    const spreadsheets = getSpreadsheetService();
    const saved = await spreadsheets.upload({
      workspaceId,
      fileName: "sales.csv",
      bytes,
      contentType: "text/csv",
    });

    expect(saved.sheets[0]?.rowCount).toBe(4);
    const listed = await spreadsheets.listSpreadsheets(workspaceId);
    expect(listed.map((file) => file.fileName)).toEqual(["sales.csv"]);

    const sheetId = saved.sheets[0]?.id;
    if (!sheetId) throw new Error("missing sheet");
    const preview = await spreadsheets.getSheetPreview(
      workspaceId,
      sheetId,
      20,
    );
    expect(preview.rows).toHaveLength(4);
    expect(preview.rows[0]?.[1]).toBe("North");
    expect(preview.columns.map((column) => column.name)).toContain("Order ID");

    const catalog = await spreadsheets.listSheetCatalog(workspaceId);
    const table = catalog[0]?.tableName;
    if (!table) throw new Error("missing sheet table");
    const totals = await spreadsheets.querySheets(
      workspaceId,
      `select sum(amount) as total from sheet_data.${table}`,
    );
    expect(totals.truncated).toBe(false);
    expect(totals.sheets[0]?.sheetName).toBe("sales");
    expect(Number(totals.rows[0]?.[0])).toBeCloseTo(167.75);
    const north = await spreadsheets.querySheets(
      workspaceId,
      `select region from sheet_data.${table} where region = 'North' order by order_id`,
    );
    expect(north.rows.map((row) => row[0])).toEqual(["North", "North"]);
    await expect(
      spreadsheets.querySheets(workspaceId, `delete from sheet_data.${table}`),
    ).rejects.toThrow(/read-only/i);
    await expect(
      spreadsheets.querySheets(
        workspaceId,
        "select * from information_schema.tables",
      ),
    ).rejects.toThrow(/sheet_data/i);

    await spreadsheets.deleteSpreadsheet(workspaceId, saved.id);
    await expect(spreadsheets.listSpreadsheets(workspaceId)).resolves.toEqual(
      [],
    );
    await expect(
      spreadsheets.getSheetPreview(workspaceId, sheetId, 20),
    ).rejects.toThrow(/Sheet not found/);
  });
});
