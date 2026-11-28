import { parseUtterance } from "./parser";
import type { Household, ParseResult } from "./types";
import { TEST_SET, TEST_TODAY, type TestCase } from "./testset";

export interface CaseResult {
  tc: TestCase;
  got: ParseResult;
  pass: boolean;
  why: string[];
}

export function evaluateCase(tc: TestCase, households: Household[], today = TEST_TODAY): CaseResult {
  const got = parseUtterance(tc.say, { households, today });
  const why: string[] = [];
  const e = tc.expect;
  if (got.intent !== e.intent) why.push(`intent ${got.intent} ≠ ${e.intent}`);
  if (e.intent === "log" && got.draft) {
    const d = got.draft;
    if (e.household !== undefined && d.household_id !== e.household) why.push(`household ${d.household_id} ≠ ${e.household}`);
    if (e.type !== undefined && d.type !== e.type) why.push(`type ${d.type} ≠ ${e.type}`);
    if (e.amount !== undefined && d.amount !== e.amount) why.push(`amount ${d.amount} ≠ ${e.amount}`);
    if (e.date !== undefined && d.date !== e.date) why.push(`date ${d.date} ≠ ${e.date}`);
    if (e.tasks !== undefined && d.tasks.join(",") !== e.tasks.join(",")) why.push(`tasks [${d.tasks}] ≠ [${e.tasks}]`);
  }
  if (e.intent === "total") {
    if (e.household !== undefined && got.household_id !== e.household) why.push(`household ${got.household_id} ≠ ${e.household}`);
    if (e.month !== undefined && got.month !== e.month) why.push(`month ${got.month} ≠ ${e.month}`);
  }
  if (e.intent === "today" && e.date !== undefined && got.date !== e.date) why.push(`date ${got.date} ≠ ${e.date}`);
  return { tc, got, pass: why.length === 0, why };
}

export function evaluateAll(households: Household[]): { results: CaseResult[]; passed: number; total: number } {
  const results = TEST_SET.map((tc) => evaluateCase(tc, households));
  return { results, passed: results.filter((r) => r.pass).length, total: results.length };
}
