import { describe, expect, it } from "vitest";

import { assertReadOnlySheetQuery } from "./sheet-query-guard";

const OURS = "s_abcdefghijklmnop";
const THEIRS = "s_zzzzzzzzzzzzzzzz";
const allowed = new Set([OURS]);

function accept(sql: string): string[] {
  return assertReadOnlySheetQuery(sql, allowed).tableNames;
}

describe("sheet query guardrails", () => {
  it("accepts a select against this workspace's sheet", () => {
    expect(accept(`select region, amount from sheet_data.${OURS}`)).toEqual([
      OURS,
    ]);
  });

  it("accepts a with query and a trailing semicolon", () => {
    expect(
      accept(
        `with sales as (select amount from sheet_data.${OURS}) select sum(amount) as total from sales;`,
      ),
    ).toEqual([OURS]);
  });

  it("accepts extract/substring from, which is not a table reference", () => {
    expect(
      accept(
        `select extract(epoch from sold_on), substring(notes from 1 for 3) from sheet_data.${OURS}`,
      ),
    ).toEqual([OURS]);
  });

  it("keeps semicolons that are inside strings", () => {
    const checked = assertReadOnlySheetQuery(
      `select notes from sheet_data.${OURS} where notes = 'a;b'`,
      allowed,
    );
    expect(checked.sql).toContain("'a;b'");
  });

  it("rejects writes", () => {
    expect(() => accept(`insert into sheet_data.${OURS} values (1)`)).toThrow(
      /read-only/i,
    );
    expect(() => accept(`update sheet_data.${OURS} set amount = 1`)).toThrow(
      /read-only/i,
    );
    expect(() => accept(`delete from sheet_data.${OURS}`)).toThrow(
      /read-only/i,
    );
    expect(() => accept(`drop table sheet_data.${OURS}`)).toThrow(/read-only/i);
    expect(() =>
      accept(`with x as (select 1) insert into sheet_data.${OURS} values (1)`),
    ).toThrow(/read-only/i);
  });

  it("rejects multiple statements", () => {
    expect(() =>
      accept(
        `select * from sheet_data.${OURS}; select * from sheet_data.${OURS}`,
      ),
    ).toThrow(/one SQL statement/i);
  });

  it("rejects another workspace's sheet table", () => {
    expect(() => accept(`select * from sheet_data.${THEIRS}`)).toThrow(
      /not in this workspace/i,
    );
  });

  it("rejects system schemas and other application tables", () => {
    expect(() => accept("select * from pg_catalog.pg_tables")).toThrow(
      /sheet_data/i,
    );
    expect(() => accept("select * from information_schema.tables")).toThrow(
      /sheet_data/i,
    );
    expect(() =>
      accept(`select * from sheet_data.${OURS}, public.spreadsheets`),
    ).toThrow(/sheet_data/i);
    expect(() =>
      accept(
        `select * from sheet_data.${OURS} where id in (select id from spreadsheets)`,
      ),
    ).toThrow(/sheet tables/i);
  });
});
