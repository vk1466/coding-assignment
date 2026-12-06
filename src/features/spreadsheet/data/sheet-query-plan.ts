import { SheetQueryError } from "../errors";
import { SPREADSHEET_LIMITS } from "../limits";

const PLAN_ROWS = "Plan Rows";
const TOTAL_COST = "Total Cost";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

interface PlanPeak {
  rows: number;
  cost: number;
  sawPlan: boolean;
}

function visitPlan(
  value: unknown,
  peak: PlanPeak,
  seen: WeakSet<object>,
): void {
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed.startsWith("{") && !trimmed.startsWith("[")) return;
    try {
      visitPlan(JSON.parse(trimmed) as unknown, peak, seen);
    } catch {
      return;
    }
    return;
  }
  if (!value || typeof value !== "object") return;
  if (seen.has(value)) return;
  seen.add(value);
  if (Array.isArray(value)) {
    for (const item of value) visitPlan(item, peak, seen);
    return;
  }
  if (!isRecord(value)) return;
  const rows = value[PLAN_ROWS];
  const cost = value[TOTAL_COST];
  if (typeof rows === "number" && Number.isFinite(rows)) {
    peak.sawPlan = true;
    peak.rows = Math.max(peak.rows, rows);
  }
  if (typeof cost === "number" && Number.isFinite(cost)) {
    peak.sawPlan = true;
    peak.cost = Math.max(peak.cost, cost);
  }
  for (const child of Object.values(value)) visitPlan(child, peak, seen);
}

/**
 * Rejects an EXPLAIN (FORMAT JSON) result whose estimated rows or cost
 * would scan a cartesian product. The check does not execute the query.
 */
export function assertAffordablePlan(explainResult: unknown): void {
  const peak: PlanPeak = { rows: 0, cost: 0, sawPlan: false };
  visitPlan(explainResult, peak, new WeakSet());
  if (!peak.sawPlan) {
    throw new SheetQueryError("Could not check how large that query is.");
  }
  if (
    peak.rows > SPREADSHEET_LIMITS.maxPlanRows ||
    peak.cost > SPREADSHEET_LIMITS.maxPlanCost
  ) {
    throw new SheetQueryError(
      "That query would read too many rows. Filter the rows or join on a shared column instead of combining every row.",
    );
  }
}
