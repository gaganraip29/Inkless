// The payday total: one pure function, unit-tested before the UI was built.
//
//   due = monthly pay - advances + extras - leave deduction
//   leave deduction = max(0, leave days - allowed leave) x (monthly pay / working days per month)
//   balance = due - salary received for that month
//
// Rules from the PRD:
//  - the deduction applies only when deduct_leave is set; by default leave is shown, not deducted
//  - amounts are whole rupees; the per-day rate is rounded to the nearest rupee
//  - only confirmed entries count; unconfirmed ones are reported separately
//  - the pay terms are the ones in force for THAT month (a December raise leaves November alone)
//  - salary payments are separate from advances: an advance lowers what is due, a payment settles it
//  - the result is "your record", never a legal entitlement
import { FROM_START, type Entry, type Household, type PayTerms, type SalaryPayment } from "./types";

export interface Payday {
  household_id: string;
  month: string; // YYYY-MM
  monthly_pay: number;
  terms_from: string; // from_month of the terms used
  days_worked: number;
  leave_days: number;
  allowed_leave: number;
  working_days: number;
  excess_leave: number;
  per_day: number;
  leave_deduction: number;
  deduct_leave: boolean;
  advances: number;
  extras: number;
  /** Amount due for the month (kept as `owed` too, for older callers). */
  due: number;
  owed: number;
  received: number; // salary payments recorded for this month
  payments: number; // how many payments
  balance: number; // due - received (negative = paid more than due)
  /** The one way every screen, message and answer shows a month: agreed (pay/rent + extras - leave cut) and
   *  got (advances + payments). agreed - got === balance. */
  agreed: number;
  got: number;
  pending: number; // max(0, balance)
  excess: number; // max(0, -balance)
  unconfirmed: number;
  entries: number;
}

/** Terms from the household record itself (pre-v2 records, or a record with no terms array). */
export function baseTerms(h: Household): PayTerms {
  return {
    from_month: FROM_START,
    monthly_pay: h.monthly_pay,
    allowed_leave_days: h.allowed_leave_days,
    working_days_per_month: h.working_days_per_month,
    deduct_leave: h.deduct_leave,
    set_at: h.created_at,
  };
}

/** The pay terms in force for `month`: the latest record whose from_month is on or before it. */
export function termsFor(h: Household, month: string): PayTerms {
  const list = h.terms?.length ? [...h.terms].sort((a, b) => a.from_month.localeCompare(b.from_month)) : [baseTerms(h)];
  let pick = list[0];
  for (const t of list) if (t.from_month <= month) pick = t;
  return pick;
}

/**
 * New terms from `fromMonth` onward. Months before it keep the terms they had.
 * Replaces a record with the same from_month (a correction); later records are left as they are.
 */
export function withTerms(h: Household, next: Omit<PayTerms, "from_month" | "set_at">, fromMonth: string, now = new Date().toISOString()): Household {
  const existing = h.terms?.length ? h.terms : [baseTerms(h)];
  const rest = existing.filter((t) => t.from_month !== fromMonth);
  const terms = [...rest, { ...next, from_month: fromMonth, set_at: now }].sort((a, b) => a.from_month.localeCompare(b.from_month));
  const latest = terms[terms.length - 1];
  return {
    ...h,
    terms,
    monthly_pay: latest.monthly_pay,
    allowed_leave_days: latest.allowed_leave_days,
    working_days_per_month: latest.working_days_per_month,
    deduct_leave: latest.deduct_leave,
  };
}

export function computePayday(household: Household, entries: Entry[], month: string, payments: SalaryPayment[] = []): Payday {
  const terms = termsFor(household, month);
  const mine = entries.filter((e) => e.household_id === household.id && e.date.startsWith(month) && !e.deleted);
  const confirmed = mine.filter((e) => e.confirmed);
  const workDates = new Set(confirmed.filter((e) => e.type === "work").map((e) => e.date));
  const leaveDates = new Set(confirmed.filter((e) => e.type === "leave").map((e) => e.date));
  const sum = (t: Entry["type"]) =>
    confirmed.filter((e) => e.type === t).reduce((acc, e) => acc + Math.round(e.amount || 0), 0);

  const advances = sum("advance");
  const extras = sum("extra");
  const per_day = terms.working_days_per_month > 0 ? Math.round(terms.monthly_pay / terms.working_days_per_month) : 0;
  const excess_leave = Math.max(0, leaveDates.size - terms.allowed_leave_days);
  const leave_deduction = terms.deduct_leave ? excess_leave * per_day : 0;
  const due = Math.round(terms.monthly_pay - advances + extras - leave_deduction);

  const paid = payments.filter((p) => p.household_id === household.id && p.pay_month === month && !p.deleted);
  const received = paid.reduce((acc, p) => acc + Math.round(p.amount || 0), 0);
  const balance = due - received;

  return {
    household_id: household.id,
    month,
    monthly_pay: terms.monthly_pay,
    terms_from: terms.from_month,
    days_worked: workDates.size,
    leave_days: leaveDates.size,
    allowed_leave: terms.allowed_leave_days,
    working_days: terms.working_days_per_month,
    excess_leave,
    per_day,
    leave_deduction,
    deduct_leave: terms.deduct_leave,
    advances,
    extras,
    due,
    owed: due,
    received,
    payments: paid.length,
    balance,
    agreed: Math.round(terms.monthly_pay + extras - leave_deduction),
    got: advances + received,
    pending: Math.max(0, balance),
    excess: Math.max(0, -balance),
    unconfirmed: mine.filter((e) => !e.confirmed).length,
    entries: confirmed.length,
  };
}
