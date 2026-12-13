// A spending question is answered with what was asked, nothing more.
import { describe, expect, it } from "vitest";
import { askedSpend, matchSpend } from "./spendAsk";
import type { LedgerEntry } from "./types";

const row = (id: string, head: string, label: string, amount: number, raw = ""): LedgerEntry => ({
  id, party_id: `spend-${head}`, kind: "payment_out", amount, date: "2026-12-13", label, note: "", settles: null,
  raw_text: raw, language: "en", created_at: "2026-12-13T00:00:00Z", source: "voice",
});
const ROWS = [
  row("school", "school", "spend", 50000, "I paid my son's school fees, 50,000."), // saved before names were kept
  row("tuition", "school", "Tuition fees", 3000),
  row("college", "school", "College fees", 6000),
  row("house", "rent", "House rent", 6000),
  row("pg", "rent", "PG rent", 4000),
  row("auto", "travel", "Auto", 500),
  row("petrol", "travel", "Petrol", 300),
  row("dal", "ration", "Dal", 400),
];
const got = (q: string) => matchSpend(ROWS, askedSpend(q)).map((r) => r.id).sort();

describe("only what she asked for", () => {
  it.each([
    ["How much did I spend on travel expenses?", ["auto", "petrol"]],
    ["How much did I spend on school fees?", ["school"]],
    ["How much did I spend on tuition fees?", ["tuition"]],
    ["How much did I spend on college fees?", ["college"]],
    ["How much did I spend on fees?", ["college", "school", "tuition"]],
    ["How much did I spend on rent?", ["house", "pg"]],
    ["How much did I spend on PG rent?", ["pg"]],
    ["How much did I spend on petrol?", ["petrol"]],
    ["ಬಾಡಿಗೆಗೆ ಎಷ್ಟು ಖರ್ಚಾಯ್ತು?", ["house", "pg"]],
    ["स्कूल फीस पर कितना खर्च हुआ?", ["school"]],
    ["How much did I spend on movies?", []],
  ])("%s", (q, ids) => expect(got(q)).toEqual(ids.slice().sort()));

  it.each(["How much did I spend this month?", "How much is my personal expense?", "इस महीने कितना खर्च हुआ?"])("'%s' is everything", (q) => {
    expect(askedSpend(q)).toMatchObject({ thing: "", breakdown: false });
    expect(got(q)).toHaveLength(ROWS.length);
  });
  it("lists headings only when she asks where the money went", () => {
    expect(askedSpend("Where did I spend this month?").breakdown).toBe(true);
    expect(askedSpend("Show my expenses category wise").breakdown).toBe(true);
  });
});
