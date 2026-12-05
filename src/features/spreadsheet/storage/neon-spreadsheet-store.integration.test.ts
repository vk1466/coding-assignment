import { readFileSync } from "node:fs";
import path from "node:path";

import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { NeonWorkspaceRepository } from "@/lib/clients/neon";

import { parseSpreadsheet } from "../parse/parse-spreadsheet";
import { getSpreadsheetStore } from "./get-spreadsheet-store";

const hasDatabase = Boolean(process.env.DATABASE_URL);

describe.skipIf(!hasDatabase)("NeonSpreadsheetStore", () => {
  const workspaceId = `w${"i".repeat(20)}`;
  const repository = new NeonWorkspaceRepository();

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
    const parsed = parseSpreadsheet({ fileName: "sales.csv", bytes });
    const store = getSpreadsheetStore();
    const saved = await store.saveSpreadsheet({
      workspaceId,
      fileName: "sales.csv",
      parsed,
    });

    expect(saved.sheets[0]?.rowCount).toBe(4);
    const listed = await store.listSpreadsheets(workspaceId);
    expect(listed.map((file) => file.fileName)).toEqual(["sales.csv"]);

    const sheetId = saved.sheets[0]?.id;
    if (!sheetId) throw new Error("missing sheet");
    const preview = await store.getSheetPreview(workspaceId, sheetId, 20);
    expect(preview.rows).toHaveLength(4);
    expect(preview.rows[0]?.[1]).toBe("North");
    expect(preview.columns.map((column) => column.name)).toContain("Order ID");

    await store.deleteSpreadsheet(workspaceId, saved.id);
    await expect(store.listSpreadsheets(workspaceId)).resolves.toEqual([]);
    await expect(
      store.getSheetPreview(workspaceId, sheetId, 20),
    ).rejects.toThrow(/Sheet not found/);
  });
});
