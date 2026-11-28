import { describe, expect, it } from "vitest";
import { computePayday } from "./payday";
import type { Entry, Household } from "./types";
import { employerSummary } from "./phrases";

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

describe("employer summary (FR-13)", () => {
  it("English summary matches the PRD example", () => {
    const p = computePayday(H, month(), "2026-11");
    const s = employerSummary({ id: "w", name: "Sunita", language: "hi", created_at: "" }, H, p, "en", "https://example.org");
    expect(s).toContain("Mera Hisaab · Sunita · November 2026 · Sharma household");
    expect(s).toContain("Days worked: 27 · Leave: 3 (2 allowed) · Advance: 500 · Extra: 200");
    expect(s).toContain("Amount due: ₹2,600");
    expect(s).toContain("Recorded by voice on Sunita's phone, entry by entry.");
  });
});
