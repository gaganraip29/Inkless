// The payday total: one pure function, unit-tested before the UI was built.
//
//   owed = monthly pay - advances + extras - leave deduction
//   leave deduction = max(0, leave days - allowed leave) x (monthly pay / working days per month)
//
// Rules from the PRD:
//  - the deduction applies only when deduct_leave is set; by default leave is shown, not deducted
//  - amounts are whole rupees; the per-day rate is rounded to the nearest rupee
//  - only confirmed entries count; unconfirmed ones are reported separately
//  - the result is "your record", never a legal entitlement
import type { Entry, Household } from "./types";

export interface Payday {
  household_id: string;
  month: string; // YYYY-MM
  monthly_pay: number;
  days_worked: number;
  leave_days: number;
  allowed_leave: number;
  excess_leave: number;
  per_day: number;
  leave_deduction: number;
  deduct_leave: boolean;
  advances: number;
  extras: number;
  owed: number;
  unconfirmed: number;
  entries: number;
}

export function computePayday(household: Household, entries: Entry[], month: string): Payday {
  const mine = entries.filter((e) => e.household_id === household.id && e.date.startsWith(month) && !e.deleted);
  const confirmed = mine.filter((e) => e.confirmed);
  const workDates = new Set(confirmed.filter((e) => e.type === "work").map((e) => e.date));
  const leaveDates = new Set(confirmed.filter((e) => e.type === "leave").map((e) => e.date));
  const sum = (t: Entry["type"]) =>
    confirmed.filter((e) => e.type === t).reduce((acc, e) => acc + Math.round(e.amount || 0), 0);

  const advances = sum("advance");
  const extras = sum("extra");
  const per_day = household.working_days_per_month > 0 ? Math.round(household.monthly_pay / household.working_days_per_month) : 0;
  const excess_leave = Math.max(0, leaveDates.size - household.allowed_leave_days);
  const leave_deduction = household.deduct_leave ? excess_leave * per_day : 0;
  const owed = Math.round(household.monthly_pay - advances + extras - leave_deduction);

  return {
    household_id: household.id,
    month,
    monthly_pay: household.monthly_pay,
    days_worked: workDates.size,
    leave_days: leaveDates.size,
    allowed_leave: household.allowed_leave_days,
    excess_leave,
    per_day,
    leave_deduction,
    deduct_leave: household.deduct_leave,
    advances,
    extras,
    owed,
    unconfirmed: mine.filter((e) => !e.confirmed).length,
    entries: confirmed.length,
  };
}
