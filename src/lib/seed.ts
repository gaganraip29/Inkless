// FR-01: three demo households load on first run and can be edited.
import type { Entry, Household } from "./types";
import { addDays, iso } from "./dates";

const now = () => new Date().toISOString();

export function demoHouseholds(): Household[] {
  return [
    {
      id: "h-sharma", display_name: "Sharma ji", aliases: ["sharma", "sharmaa", "शर्मा"], monthly_pay: 3000,
      agreed_tasks: ["jhaadu", "pocha", "bartan"], allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: true,
      employer_language: "en", created_at: now(),
    },
    {
      id: "h-verma", display_name: "Verma ji", aliases: ["verma", "varma", "वर्मा"], monthly_pay: 2500,
      agreed_tasks: ["bartan", "kapde"], allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: false,
      employer_language: "hi", created_at: now(),
    },
    {
      id: "h-gupta", display_name: "Gupta ji", aliases: ["gupta", "gupte", "गुप्ता", "गुप्ते"], monthly_pay: 4000,
      agreed_tasks: ["khana"], allowed_leave_days: 4, working_days_per_month: 30, deduct_leave: false,
      employer_language: "mr", created_at: now(),
    },
  ];
}

/**
 * Optional demo month (Settings -> "Load a sample month") so the payday answer has
 * something to say. Reproduces the PRD worked example for Sharma ji:
 * 3,000 a month, 2 allowed leave, 3 taken, 500 advance, 200 extra -> owed 2,600.
 */
export function demoEntries(today: Date): Entry[] {
  const out: Entry[] = [];
  const first = new Date(today.getFullYear(), today.getMonth(), 1);
  const days = Math.max(1, today.getDate() - 1); // whole days before today this month
  const leaveDays: Record<string, number[]> = { "h-sharma": [3, 9, 16], "h-verma": [5], "h-gupta": [12, 13] };
  let n = 0;
  const mk = (hid: string, date: string, type: Entry["type"], tasks: string[], amount: number, raw: string): Entry => ({
    id: `demo-${n++}`, household_id: hid, date, type, tasks, amount, raw_text: raw, language: "hi", confidence: 1,
    confirmed: true, created_at: now(), source: "manual",
  });
  for (let d = 0; d < days; d++) {
    const date = iso(addDays(first, d));
    const dom = d + 1;
    for (const [hid, tasks] of [["h-sharma", ["jhaadu", "bartan"]], ["h-verma", ["bartan", "kapde"]], ["h-gupta", ["khana"]]] as const) {
      if (leaveDays[hid].includes(dom)) out.push(mk(hid, date, "leave", [], 0, "(sample) chutti"));
      else out.push(mk(hid, date, "work", [...tasks], 0, "(sample) kaam ho gaya"));
    }
  }
  const mid = iso(addDays(first, Math.min(days - 1, 9)));
  out.push(mk("h-sharma", mid, "advance", [], 500, "(sample) Sharma ji, paanch sau advance mila"));
  out.push(mk("h-sharma", iso(addDays(first, Math.min(days - 1, 13))), "extra", ["party"], 200, "(sample) party ka kaam, do sau extra"));
  out.push(mk("h-gupta", iso(addDays(first, Math.min(days - 1, 6))), "extra", ["mehmaan"], 300, "(sample) mehmaan aaye, teen sau extra"));
  return out;
}
