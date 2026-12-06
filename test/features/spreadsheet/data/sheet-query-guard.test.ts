import { describe, expect, it } from "vitest";

import {
  assertReadOnlySheetQuery,
  wrapCappedQuery,
} from "@/features/spreadsheet/data/sheet-query-guard";
import { assertAffordablePlan } from "@/features/spreadsheet/data/sheet-query-plan";
import { SheetQueryError } from "@/features/spreadsheet/errors";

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

  it("wraps the statement so the database stops at the row cap", () => {
    expect(wrapCappedQuery("select region from sheet", 200)).toBe(
      "select * from (\nselect region from sheet\n) as sheet_query limit 201",
    );
  });

  it("allows aggregates, math, string, and date functions", () => {
    expect(
      accept(
        `select round(avg(amount), 2), coalesce(min(amount), 0), lower(region), date_trunc('month', sold_on) from sheet_data.${OURS} group by region, date_trunc('month', sold_on)`,
      ),
    ).toEqual([OURS]);
  });

  it("allows parentheses, scalar subqueries, column lists, and stats", () => {
    expect(
      accept(
        `select (quantity * unit_price) as revenue, case(amount) when 1 then 1 else 0 end from sheet_data.${OURS} limit 3`,
      ),
    ).toEqual([OURS]);
    expect(
      accept(
        `select (select max(amount) from sheet_data.${OURS}) as top from sheet_data.${OURS}`,
      ),
    ).toEqual([OURS]);
    expect(
      accept(
        `with summed(region, qty) as (select region, sum(amount) from sheet_data.${OURS} group by region) select * from summed`,
      ),
    ).toEqual([OURS]);
    expect(
      accept(`select * from (values (1)) as v(x), sheet_data.${OURS}`),
    ).toEqual([OURS]);
    expect(
      accept(
        `select percentile_cont(0.5) within group (order by amount), percentile_disc(0.5) within group (order by amount), mode() within group (order by region), stddev(amount), variance(amount), cast(amount as numeric), sum(amount) filter (where region in ('north')) over (partition by region) from sheet_data.${OURS} where exists (select 1 from sheet_data.${OURS} s where s.amount = any (values (1)))`,
      ),
    ).toEqual([OURS]);
  });

  it("rejects version(), current_user, and other session functions", () => {
    expect(() => accept(`select version()`)).toThrow(/not allowed/i);
    expect(() =>
      accept(`select version(), current_user from sheet_data.${OURS} limit 1`),
    ).toThrow(/not allowed/i);
    expect(() => accept(`select current_user from sheet_data.${OURS}`)).toThrow(
      /session information/i,
    );
    expect(() =>
      accept(
        `select current_setting('server_version') from sheet_data.${OURS}`,
      ),
    ).toThrow(/not allowed/i);
    expect(() => accept(`select "version"() from sheet_data.${OURS}`)).toThrow(
      /not allowed/i,
    );
  });

  it("rejects pg_sleep and other pg_* calls before they can run", () => {
    expect(() => accept(`select pg_sleep(45) from sheet_data.${OURS}`)).toThrow(
      /not allowed/i,
    );
    expect(() =>
      accept(`select pg_catalog.pg_sleep(45) from sheet_data.${OURS}`),
    ).toThrow(/not allowed/i);
    expect(() =>
      accept(`select lo_import('/tmp/x') from sheet_data.${OURS}`),
    ).toThrow(/not allowed/i);
    expect(() =>
      accept(`select dblink('host=localhost') from sheet_data.${OURS}`),
    ).toThrow(/not allowed/i);
    expect(
      accept(
        `select notes from sheet_data.${OURS} where notes = 'pg_sleep(45)'`,
      ),
    ).toEqual([OURS]);
  });

  it("rejects a cartesian plan and accepts a normal scan", () => {
    const heavy = [
      {
        Plan: {
          "Node Type": "Aggregate",
          "Plan Rows": 1,
          "Total Cost": 407031,
          Plans: [
            {
              "Node Type": "Nested Loop",
              "Plan Rows": 27_000_000,
              "Total Cost": 339531,
            },
          ],
        },
      },
    ];
    expect(() => {
      assertAffordablePlan({ rows: [{ "QUERY PLAN": heavy }] });
    }).toThrow(SheetQueryError);
    expect(() => {
      assertAffordablePlan({ rows: [{ "QUERY PLAN": heavy }] });
    }).toThrow(/too many rows/i);
    expect(() => {
      assertAffordablePlan({
        rows: [
          {
            "QUERY PLAN": [
              {
                Plan: {
                  "Node Type": "Aggregate",
                  "Plan Rows": 1,
                  "Total Cost": 900,
                  Plans: [
                    {
                      "Node Type": "Seq Scan",
                      "Plan Rows": 50_000,
                      "Total Cost": 800,
                    },
                  ],
                },
              },
            ],
          },
        ],
      });
    }).not.toThrow();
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
