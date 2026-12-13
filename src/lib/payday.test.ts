import { describe, expect, it } from "vitest";
import { baseTerms, computePayday, termsFor, withTerms } from "./payday";
import type { Entry, Household, SalaryPayment } from "./types";
import { employerSummary, paydayPhrase } from "./phrases";

const H: Household = {
  id: "h", display_name: "Sharma ji", aliases: ["sharma", "शर्मा"], monthly_pay: 3000, agreed_tasks: ["jhaadu"],
  allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: true, employer_language: "en", created_at: "",
};

let n = 0;
const e = (date: string, type: Entry["type"], amount = 0, extra: Partial<Entry> = {}): Entry => ({
  id: String(n++), household_id: "h", date, type, tasks: [], amount, raw_text: "", language: "hi", confidence: 1,
  confirmed: true, created_at: "", source: "voice", ...extra,
});

function month(): Entry[] {
  const out: Entry[] = [];
  for (let d = 1; d <= 30; d++) {
    const date = `2026-11-${String(d).padStart(2, "0")}`;
    out.push([3, 9, 16].includes(d) ? e(date, "leave") : e(date, "work"));
  }
  out.push(e("2026-11-10", "advance", 500), e("2026-11-14", "extra", 200));
  return out;
}

describe("computePayday - PRD worked example", () => {
  it("3,000/month, 30 days, 2 allowed, 3 taken, 500 advance, 200 extra -> deduction 100, owed 2,600", () => {
    const p = computePayday(H, month(), "2026-11");
    expect(p.days_worked).toBe(27);
    expect(p.leave_days).toBe(3);
    expect(p.per_day).toBe(100);
    expect(p.leave_deduction).toBe(100);
    expect(p.advances).toBe(500);
    expect(p.extras).toBe(200);
    expect(p.owed).toBe(2600);
  });
  it("by default leave is shown, not deducted", () => {
    const p = computePayday({ ...H, deduct_leave: false }, month(), "2026-11");
    expect(p.leave_deduction).toBe(0);
    expect(p.owed).toBe(2700);
  });
  it("only confirmed entries count; unconfirmed are reported separately", () => {
    const p = computePayday(H, [...month(), e("2026-11-20", "advance", 1000, { confirmed: false })], "2026-11");
    expect(p.owed).toBe(2600);
    expect(p.unconfirmed).toBe(1);
  });
  it("deleted entries and other months are ignored", () => {
    const p = computePayday(H, [...month(), e("2026-11-21", "advance", 999, { deleted: true }), e("2026-10-02", "advance", 700)], "2026-11");
    expect(p.owed).toBe(2600);
  });
  it("per-day rate is rounded to the nearest rupee", () => {
    const p = computePayday({ ...H, monthly_pay: 2500, working_days_per_month: 26 }, month(), "2026-11");
    expect(p.per_day).toBe(96);
    expect(p.leave_deduction).toBe(96);
  });
  it("two entries on the same day count as one day", () => {
    const p = computePayday(H, [e("2026-11-01", "work"), e("2026-11-01", "work")], "2026-11");
    expect(p.days_worked).toBe(1);
  });
});

const pay = (id: string, amount: number, pay_month = "2026-11", extra: Partial<SalaryPayment> = {}): SalaryPayment => ({
  id, household_id: "h", pay_month, date: "2026-11-30", amount, note: "", created_at: "", ...extra,
});

describe("salary payments (v2)", () => {
  it("ACCEPTANCE: ₹3,000 salary, ₹500 advance, ₹200 extra, ₹100 leave deduction -> ₹2,600 due; ₹2,000 paid -> ₹600 pending", () => {
    const p = computePayday(H, month(), "2026-11", [pay("p1", 2000)]);
    expect(p.leave_deduction).toBe(100);
    expect(p.due).toBe(2600);
    expect(p.received).toBe(2000);
    expect(p.pending).toBe(600);
    expect(p.excess).toBe(0);
  });
  it("partial payments add up; a payment is not an advance", () => {
    const p = computePayday(H, month(), "2026-11", [pay("p1", 1000), pay("p2", 1600)]);
    expect(p.advances).toBe(500); // unchanged by payments
    expect(p.due).toBe(2600);
    expect(p.received).toBe(2600);
    expect(p.pending).toBe(0);
    expect(p.payments).toBe(2);
  });
  it("paying more than due shows the excess explicitly", () => {
    const p = computePayday(H, month(), "2026-11", [pay("p1", 3000)]);
    expect(p.balance).toBe(-400);
    expect(p.pending).toBe(0);
    expect(p.excess).toBe(400);
  });
  it("deleted (corrected) payments, other months and other households are ignored", () => {
    const p = computePayday(H, month(), "2026-11", [pay("p1", 2000), pay("p2", 500, "2026-11", { deleted: true }), pay("p3", 700, "2026-10"), pay("p4", 900, "2026-11", { household_id: "other" })]);
    expect(p.received).toBe(2000);
  });
  it("the spoken answer and the summary use the same figures as the screen", () => {
    const p = computePayday(H, month(), "2026-11", [pay("p1", 2000)]);
    const en = paydayPhrase(H, p, "hi").en!;
    expect(en).toContain("Amount due: ₹2,600");
    expect(en).toContain("Received ₹2,000. Still to get: ₹600.");
    expect(paydayPhrase(H, p, "hi").speech).toContain("बाकी 600 रुपये");
    const s = employerSummary({ id: "w", name: "Sunita", language: "hi", created_at: "" }, H, p, "en");
    expect(s).toContain("Total for this month: ₹2,600");
    expect(s).toContain("Already received: ₹2,000");
    expect(s).toContain("Still to be paid: ₹600");
  });
});

describe("pay terms per month (v2)", () => {
  const withNov = { ...H, terms: [{ ...baseTerms(H) }] };
  it("a December raise leaves November's due, received and pending intact", () => {
    const nov = computePayday(withNov, month(), "2026-11", [pay("p1", 2000)]);
    const raised = withTerms(withNov, { monthly_pay: 3600, allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: true }, "2026-12");
    const novAfter = computePayday(raised, month(), "2026-11", [pay("p1", 2000)]);
    expect([novAfter.due, novAfter.received, novAfter.pending]).toEqual([2600, 2000, 600]);
    expect(novAfter).toEqual(nov);
    const dec = computePayday(raised, [], "2026-12");
    expect(dec.monthly_pay).toBe(3600);
    expect(dec.terms_from).toBe("2026-12");
    expect(raised.monthly_pay).toBe(3600); // the record shows the latest terms
  });
  it("leave terms are per month too", () => {
    const changed = withTerms(withNov, { monthly_pay: 3000, allowed_leave_days: 4, working_days_per_month: 30, deduct_leave: true }, "2026-12");
    expect(computePayday(changed, month(), "2026-11").leave_deduction).toBe(100);
    const decLeave = month().map((x) => ({ ...x, date: x.date.replace("2026-11", "2026-12") }));
    expect(computePayday(changed, decLeave, "2026-12").leave_deduction).toBe(0); // 3 taken, 4 allowed
  });
  it("correcting terms for the same month replaces them; months before the first terms use the earliest", () => {
    let h = withTerms(withNov, { monthly_pay: 3500, allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: true }, "2027-01");
    h = withTerms(h, { monthly_pay: 3400, allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: true }, "2027-01");
    expect(h.terms!.length).toBe(2);
    expect(termsFor(h, "2027-03").monthly_pay).toBe(3400);
    expect(termsFor(h, "2025-01").monthly_pay).toBe(3000);
    const onlyLater = { ...H, terms: [{ ...baseTerms(H), from_month: "2026-06", monthly_pay: 2800 }] };
    expect(termsFor(onlyLater, "2026-01").monthly_pay).toBe(2800);
  });
  it("a pre-v2 household without terms behaves exactly as before", () => {
    expect(computePayday(H, month(), "2026-11").owed).toBe(2600);
  });
});

describe("employer summary (FR-13)", () => {
  it("English summary matches the PRD example", () => {
    const p = computePayday(H, month(), "2026-11");
    const s = employerSummary({ id: "w", name: "Sunita", language: "hi", created_at: "" }, H, p, "en");
    expect(s).toBe([
      "Namaste Sharma ji,", "", "Here is my work account for November 2026.", "",
      "• Days I worked: 27", "• Days off: 3 (2 allowed)", "• Monthly salary: ₹3,000", "• Extra work: + ₹200",
      "• Advance already taken: − ₹500", "• Cut for extra days off: − ₹100", "",
      "Total for this month: ₹2,600", "Still to be paid: ₹2,600", "", "Thank you,", "Sunita",
    ].join("\n"));
  });
  it("is written in the chosen language, with no web address", () => {
    const p = computePayday(H, month(), "2026-11");
    const start = { en: "Namaste", hi: "नमस्ते", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్తే" } as const;
    for (const l of ["en", "hi", "mr", "kn", "ta", "te"] as const) {
      const s = employerSummary({ id: "w", name: "", language: "hi", created_at: "" }, H, p, l);
      expect(s, l).toContain(start[l]);
      expect(s, l).toContain("₹2,600");
      expect(s, l).not.toMatch(/localhost|http|undefined/);
    }
  });
});
