// The money totals behind the Money tab, worked out in one place. Today's hero shows the same numbers, so the two
// screens always agree. (The voice's "who owes me?" reads dueNow in lib/facts.ts, built on the same pieces:
// computePayday for monthly pay and fees, creditByCustomer for the credit book.)
import type { AllData } from "../lib/records";
import type { Household } from "../lib/types";
import { advancesIn, paidOut, salaryIn, serviceIn, serviceOutstanding, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { creditByCustomer, type Engine } from "../lib/categories";
import { monthKey } from "../lib/dates";
import { splitParties } from "./Work";

/**
 * period: a month ("2026-12"), or "" for all time. day (optional, "2026-12-12"): also what came in and what was
 * spent on that one day.
 */
export function moneyTotals(data: AllData, engines: Engine[], period: string, day = "") {
  const month = period || monthKey(new Date()); // monthly money is worked out per month
  // Only this profile's own kind of work counts (one kind per profile; anything older stays in Records).
  const has = (e: Engine) => engines.includes(e);
  const monthly = has("salary") || has("fees"), perJob = has("jobs") || has("credit");
  const { salary, fees } = splitParties(data.households, engines);
  const pay = (hs: Household[]) => hs.map((h) => ({ h, p: computePayday(h, data.entries, month, data.payments) }));
  const salaryRows = has("salary") ? pay(salary) : [], feeRows = has("fees") ? pay(fees) : [];
  const monthlyPending = [...salaryRows, ...feeRows].reduce((a, x) => a + x.p.pending, 0);
  const customers = perJob ? creditByCustomer(data.services).filter((c) => c.left > 0) : [];
  // A credit book carries over from month to month, so what customers owe is always "till today".
  const servicePending = has("credit") ? customers.reduce((a, c) => a + c.left, 0) : has("jobs") ? serviceOutstanding(data.services, period).total : 0;
  const cameIn = (p: string) => (monthly ? advancesIn(data.entries, null, p).total + salaryIn(data.payments, null, p).total : 0) + (perJob ? serviceIn(data.services, p).total : 0);
  const spends = (p: string) => data.ledger.filter((r) => r.party_id.startsWith("spend-") && r.kind === "payment_out" && !r.deleted && (!p || r.date.startsWith(p)));
  const sum = (rows: { amount: number }[]) => rows.reduce((a, r) => a + r.amount, 0);
  const spendRows = spends(period);
  // Personal expenses: salary, refunds and the rest that came in.
  const gotIn = sum(data.ledger.filter((r) => r.kind === "payment_in" && !r.deleted && (!period || r.date.startsWith(period))));
  return {
    salaryRows, feeRows, monthlyPending, customers, servicePending,
    toGet: monthlyPending + servicePending,
    received: cameIn(period),
    spendRows,
    spent: sum(spendRows),
    gotIn,
    po: paidOut(data.ledger, null, period),
    tp: toPay(data.ledger),
    receivedOn: day ? cameIn(day) : 0,
    spentOn: day ? sum(spends(day)) : 0,
  };
}
export type MoneyTotals = ReturnType<typeof moneyTotals>;
