// Money going out: what she still has to pay, and what she has already paid. Pure functions only.
//
//   still to pay  = Σ over obligations of max(0, amount − payments that settle it)
//   already paid  = Σ payment_out (whether or not it settles an obligation)
// Incoming advances, salary and service receipts never enter these figures, so a person can give her
// money and be owed money at the same time without either figure changing the other.
import type { Entry, Household, LedgerEntry, SalaryPayment } from "./types";
import { computePayday } from "./payday";
import type { ServiceJob } from "./services";

export interface ObligationState {
  o: LedgerEntry;
  paid: number; // payments counted against it
  left: number; // never below zero
}

const live = (rows: LedgerEntry[]) => rows.filter((r) => !r.deleted);
const inPeriod = (date: string, period: string) => !period || date.startsWith(period);

export function obligations(rows: LedgerEntry[], partyId?: string | null): ObligationState[] {
  const all = live(rows);
  return all
    .filter((r) => r.kind === "obligation" && (!partyId || r.party_id === partyId))
    .sort((a, b) => a.date.localeCompare(b.date) || a.created_at.localeCompare(b.created_at))
    .map((o) => {
      const paid = all.filter((p) => p.kind === "payment_out" && p.settles === o.id).reduce((a, p) => a + p.amount, 0);
      return { o, paid, left: Math.max(0, o.amount - paid) };
    });
}

export function openObligations(rows: LedgerEntry[], partyId?: string | null): ObligationState[] {
  return obligations(rows, partyId).filter((s) => s.left > 0);
}

export interface ToPay {
  recorded: boolean; // false = nothing was ever recorded as owed (unknown), true = a real figure, possibly ₹0
  left: number;
  owed: number;
  paidAgainst: number;
  items: ObligationState[];
  payments: LedgerEntry[]; // payments that count against these obligations
}

export function toPay(rows: LedgerEntry[], partyId?: string | null): ToPay {
  const items = obligations(rows, partyId);
  const ids = new Set(items.map((s) => s.o.id));
  return {
    recorded: items.length > 0,
    left: items.reduce((a, s) => a + s.left, 0),
    owed: items.reduce((a, s) => a + s.o.amount, 0),
    paidAgainst: items.reduce((a, s) => a + Math.min(s.paid, s.o.amount), 0),
    items,
    payments: live(rows).filter((p) => p.kind === "payment_out" && p.settles != null && ids.has(p.settles)),
  };
}

export function paidOut(rows: LedgerEntry[], partyId?: string | null, period = ""): { recorded: boolean; total: number; items: LedgerEntry[] } {
  const items = live(rows).filter((p) => p.kind === "payment_out" && (!partyId || p.party_id === partyId) && inPeriod(p.date, period));
  return { recorded: items.length > 0, total: items.reduce((a, p) => a + p.amount, 0), items };
}

export function advancesIn(entries: Entry[], partyId?: string | null, period = ""): { recorded: boolean; total: number; items: Entry[] } {
  const items = entries.filter((e) => e.type === "advance" && e.confirmed && !e.deleted && (!partyId || e.household_id === partyId) && inPeriod(e.date, period));
  return { recorded: items.length > 0, total: items.reduce((a, e) => a + e.amount, 0), items };
}

export function salaryIn(payments: SalaryPayment[], partyId?: string | null, period = "") {
  const items = payments.filter((p) => !p.deleted && (!partyId || p.household_id === partyId) && inPeriod(p.date, period));
  return { recorded: items.length > 0, total: items.reduce((a, p) => a + p.amount, 0), items };
}

/**
 * Salary still to receive from an employer for one month (the "X का कितना हुआ" answer).
 * recorded=false when nothing is known for that month (no pay agreed, no entries, no payments):
 * that is "nothing recorded", never ₹0.
 */
export function balanceDue(h: Household, entries: Entry[], payments: SalaryPayment[], month: string) {
  const p = computePayday(h, entries, month, payments);
  const recorded = p.monthly_pay > 0 || p.entries > 0 || p.payments > 0;
  return { recorded, amount: p.pending, excess: p.excess, payday: p };
}

/** Service receipts: only amounts actually recorded as received count; a missing receipt stays unknown. */
export function serviceIn(jobs: ServiceJob[], period = "") {
  const items = jobs.filter((j) => inPeriod(j.date, period) && j.received !== null);
  return { total: items.reduce((a, j) => a + (j.received ?? 0), 0), items, unknown: jobs.filter((j) => inPeriod(j.date, period) && j.received === null).length };
}

/** Services still to receive: price recorded and more than what was recorded as received. */
export function serviceOutstanding(jobs: ServiceJob[], period = "") {
  const items = jobs.filter((j) => inPeriod(j.date, period) && j.charged !== null && j.received !== null && j.charged > j.received);
  return { total: items.reduce((a, j) => a + (j.charged! - j.received!), 0), items };
}
