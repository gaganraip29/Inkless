// plan.md Phase 1 — the retrieval test matrix (docs/retrieval-contract.md).
// Every case runs the real resolver + answer path against the demo ledger and checks:
//   exact figure · right measure · rows belong only to the person asked about · nothing was written.
// Expected figures are written by hand from the fixture below (independent of the code under test).
import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import { _useDb, db, HisaabDB, newHousehold } from "./db";
import { demoRecords } from "./demo";
import { resolve, type ConvContext, type Measure } from "./assistant";
import { answerMoney } from "./answers";
import { formatINR } from "./numbers";
import { iso, monthKey } from "./dates";
import type { Household, LedgerEntry, ScreenLang } from "./types";

const today = new Date();
const lastMonth = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1));
let parties: Household[] = [];

// Fixture = the demo ledger + one salary payment last month + a settled person (recorded ₹0).
//   Sharma ji (employer, ₹3,000): advance ₹300 this month, ₹200 last month; ₹1,000 salary received last month
//     -> balance this month ₹2,700, last month ₹2,800 − ₹1,000 = ₹1,800
//   Mehta ji  (employer, ₹4,000): no advances; leave not deducted -> balance ₹4,000 both months
//   Ramesh bhai (person): owed ₹800, paid ₹500 against it this month -> ₹300 to pay, ₹500 paid
//   Sunil bhai (person): owed ₹400, paid ₹400 -> ₹0 to pay (recorded zero)
//   Gupta ji: not saved
async function counts() {
  return Promise.all([db.households.count(), db.entries.count(), db.payments.count(), db.ledger.count(), db.services.count()]);
}

beforeAll(async () => {
  _useDb(new HisaabDB(`retrieval-${crypto.randomUUID()}`));
  const r = demoRecords(today, null);
  const sunil = newHousehold("Sunil bhai", 0, { id: "p-sunil", aliases: ["sunil", "सुनील"], role: "person", agreed_tasks: [], terms: [] });
  const l = (id: string, kind: LedgerEntry["kind"], amount: number, settles: string | null): LedgerEntry => ({
    id, party_id: sunil.id, kind, amount, date: iso(today), label: "", note: "", settles, raw_text: "", language: "hi", created_at: id, source: "typed",
  });
  await db.households.bulkPut([...r.households, sunil]);
  await db.entries.bulkPut(r.entries);
  await db.ledger.bulkPut([...r.ledger, l("sunil-owe", "obligation", 400, null), l("sunil-pay", "payment_out", 400, "sunil-owe")]);
  await db.services.bulkPut(r.services);
  await db.payments.put({ id: "sal-1", household_id: "demo-sharma", pay_month: lastMonth, date: `${lastMonth}-28`, amount: 1000, note: "", created_at: "" });
  parties = await db.households.toArray();
});

type L = "en" | "hl" | "hi" | "mr";
const LANGS: L[] = ["en", "hl", "hi", "mr"];
const screen: Record<L, ScreenLang> = { en: "en", hl: "hi", hi: "hi", mr: "mr" };
const NAMES: Record<string, Record<L, string>> = {
  sharma: { en: "Sharma ji", hl: "Sharma ji", hi: "शर्मा जी", mr: "शर्मा जीं" },
  mehta: { en: "Mehta ji", hl: "Mehta ji", hi: "मेहता जी", mr: "मेहता जीं" },
  ramesh: { en: "Ramesh bhai", hl: "Ramesh bhai", hi: "रमेश भाई", mr: "रमेश भाऊ" },
  sunil: { en: "Sunil bhai", hl: "Sunil bhai", hi: "सुनील भाई", mr: "सुनील भाऊ" },
  gupta: { en: "Gupta ji", hl: "Gupta ji", hi: "गुप्ता जी", mr: "गुप्ता जीं" },
};
const DISPLAY: Record<string, string | null> = { sharma: "Sharma ji", mehta: "Mehta ji", ramesh: "Ramesh bhai", sunil: "Sunil bhai", gupta: null };
type Period = "this" | "last" | "all";
const P: Record<Period, Record<L, string>> = {
  this: { en: " this month", hl: " is mahine", hi: " इस महीने", mr: " या महिन्यात" },
  last: { en: " last month", hl: " pichhle mahine", hi: " पिछले महीने", mr: " मागच्या महिन्यात" },
  all: { en: "", hl: "", hi: "", mr: "" },
};
type Kind = "balance" | "advance" | "salary" | "to_pay" | "paid" | "advance_noverb";
const T: Record<Kind, (n: string, p: string, l: L) => string> = {
  balance: (n, p, l) => ({ en: `How much does ${n} owe me${p}?`, hl: `${n} ka${p} kitna hua?`, hi: `${n} का${p} कितना हुआ?`, mr: `${n}चा हिशोब${p} किती झाला?` }[l]),
  advance: (n, p, l) => ({ en: `How much advance did I get from ${n}${p}?`, hl: `${n} se${p} kitna advance mila?`, hi: `${n} से${p} कितना एडवांस मिला?`, mr: `${n}कडून${p} किती उचल मिळाली?` }[l]),
  salary: (n, p, l) => ({ en: `How much salary did I receive from ${n}${p}?`, hl: `${n} se${p} kitni tankhwah mili?`, hi: `${n} से${p} कितनी तनख्वाह मिली?`, mr: `${n}कडून${p} किती पगार मिळाला?` }[l]),
  to_pay: (n, _p, l) => ({ en: `How much is left to pay ${n}?`, hl: `${n} ko kitna dena baaki hai?`, hi: `${n} को कितना देना बाकी है?`, mr: `${n}ला किती द्यायचे बाकी आहे?` }[l]),
  paid: (n, p, l) => ({ en: `How much did I pay ${n}${p}?`, hl: `Maine ${n} ko${p} kitna diya?`, hi: `मैंने ${n} को${p} कितना दिया?`, mr: `मी ${n}ला${p} किती दिले?` }[l]),
  advance_noverb: (n, _p, l) => ({ en: `How much is ${n}'s advance?`, hl: `${n} ka advance kitna hua?`, hi: `${n} का एडवांस कितना हुआ?`, mr: `${n}ची उचल किती झाली?` }[l]),
};

interface Case { who: string; kind: Kind; period: Period; measure: Measure; expect: number | null | "unknown" }
const CASES: Case[] = [
  // Sharma ji — employer
  { who: "sharma", kind: "balance", period: "this", measure: "balance_due", expect: 2700 },
  { who: "sharma", kind: "balance", period: "last", measure: "balance_due", expect: 1800 },
  { who: "sharma", kind: "advance", period: "this", measure: "advance_in", expect: 300 },
  { who: "sharma", kind: "advance", period: "last", measure: "advance_in", expect: 200 },
  { who: "sharma", kind: "salary", period: "this", measure: "salary_received", expect: null },
  { who: "sharma", kind: "salary", period: "last", measure: "salary_received", expect: 1000 },
  { who: "sharma", kind: "advance_noverb", period: "all", measure: "advance_in", expect: 300 },
  { who: "sharma", kind: "to_pay", period: "all", measure: "to_pay", expect: null }, // nothing owed to Sharma ji: unknown, not ₹0
  // Mehta ji — employer with no advances
  { who: "mehta", kind: "balance", period: "this", measure: "balance_due", expect: 4000 },
  { who: "mehta", kind: "balance", period: "last", measure: "balance_due", expect: 4000 },
  { who: "mehta", kind: "advance", period: "this", measure: "advance_in", expect: null },
  { who: "mehta", kind: "advance", period: "last", measure: "advance_in", expect: null },
  { who: "mehta", kind: "advance_noverb", period: "all", measure: "advance_in", expect: null },
  // Ramesh bhai — a person she owes
  { who: "ramesh", kind: "to_pay", period: "all", measure: "to_pay", expect: 300 },
  { who: "ramesh", kind: "balance", period: "this", measure: "to_pay", expect: 300 },
  { who: "ramesh", kind: "paid", period: "all", measure: "paid_out", expect: 500 },
  { who: "ramesh", kind: "paid", period: "this", measure: "paid_out", expect: 500 },
  { who: "ramesh", kind: "paid", period: "last", measure: "paid_out", expect: null },
  // Sunil bhai — fully settled: a recorded ₹0
  { who: "sunil", kind: "to_pay", period: "all", measure: "to_pay", expect: 0 },
  // Gupta ji — not saved: always reported, never answered with someone else's data
  { who: "gupta", kind: "balance", period: "this", measure: "balance_due", expect: "unknown" },
  { who: "gupta", kind: "advance", period: "this", measure: "advance_in", expect: "unknown" },
  { who: "gupta", kind: "salary", period: "this", measure: "salary_received", expect: "unknown" },
  { who: "gupta", kind: "to_pay", period: "all", measure: "to_pay", expect: "unknown" },
  { who: "gupta", kind: "paid", period: "all", measure: "paid_out", expect: "unknown" },
];

describe("retrieval matrix: 4 languages × people × measures × periods", () => {
  for (const c of CASES) {
    for (const l of LANGS) {
      const text = T[c.kind](NAMES[c.who][l], P[c.period][l], l);
      it(`[${l}] ${text} → ${c.measure} ${c.expect === "unknown" ? "(not saved)" : c.expect === null ? "(nothing recorded)" : "₹" + c.expect}`, async () => {
        const before = await counts();
        const r = resolve(text, parties, {}, { today, jobNames: ["Activa", "Splendor", "Royal Enfield"] });
        expect(r.kind).toBe("lookup");
        if (r.kind !== "lookup") return;
        expect(r.measure).toBe(c.measure);
        const a = await answerMoney(r, parties, today, screen[l]);
        const en = a.phrase("hi").en ?? "";
        if (c.expect === "unknown") {
          expect(r.partyId).toBeNull();
          expect(en).toContain("not in your diary");
          expect(a.insight).toBeNull();
        } else {
          expect(r.partyId).not.toBeNull();
          expect(a.insight?.amount ?? null).toBe(c.expect);
          if (c.expect === null) {
            expect(en).toMatch(/no |nothing/i);
            expect(en).not.toContain("₹0");
          } else {
            expect(en).toContain(`₹${formatINR(c.expect)}`);
          }
          // Strict scoping: every row behind the answer belongs to the person asked about.
          for (const row of a.insight?.rows ?? []) expect(row.partyName).toBe(DISPLAY[c.who]);
        }
        expect(await counts()).toEqual(before); // questions never write
      });
    }
  }
});

describe("follow-ups reuse context and change only what was said", () => {
  it("advance this month -> last month -> Mehta ji; balance -> last month -> bare 'kitna hua?'", async () => {
    let ctx: ConvContext = {};
    const ask = async (text: string) => {
      const r = resolve(text, parties, ctx, { today });
      expect(r.kind).toBe("lookup");
      if (r.kind !== "lookup") throw new Error(text);
      const a = await answerMoney(r, parties, today, ctx.lang ?? "hi");
      ctx = a.ctx;
      return { r, a };
    };
    let x = await ask("Sharma ji se is mahine kitna advance mila?");
    expect(x.a.insight?.amount).toBe(300);
    x = await ask("Aur pichhle mahine?");
    expect([x.r.partyId, x.r.measure, x.r.period, x.a.insight?.amount]).toEqual(["demo-sharma", "advance_in", lastMonth, 200]);
    x = await ask("Aur Mehta ji se?");
    expect([x.r.partyId, x.r.measure, x.r.period, x.a.insight?.amount]).toEqual(["demo-mehta", "advance_in", lastMonth, null]);
    x = await ask("Sharma ji ka kitna hua?");
    expect(x.a.insight?.amount).toBe(2700);
    x = await ask("Aur pichhle mahine?");
    expect([x.r.measure, x.a.insight?.amount]).toEqual(["balance_due", 1800]);
    x = await ask("kitna hua?");
    expect([x.r.partyId, x.r.measure, x.a.insight?.amount]).toEqual(["demo-sharma", "balance_due", 1800]);
    expect(ctx.figure).toBe(1800);
  });
  it("an explicit name always wins over context", async () => {
    const ctx: ConvContext = { partyId: "demo-sharma", partyName: "Sharma ji", measure: "advance_in", period: monthKey(today), at: Date.now() };
    const r = resolve("Ramesh bhai ko kitna dena baaki hai?", parties, ctx, { today });
    expect(r).toMatchObject({ kind: "lookup", partyId: "demo-ramesh", measure: "to_pay" });
  });
  it("expired context: a bare 'kitna hua?' asks whose, never everyone's total", async () => {
    const stale: ConvContext = { partyId: "demo-sharma", measure: "balance_due", at: Date.now() - 60 * 60 * 1000 };
    for (const text of ["kitna hua?", "कितना हुआ?", "किती झाले?"]) {
      const r = resolve(text, parties, stale, { today });
      expect(r).toMatchObject({ kind: "lookup", partyId: null, partyName: null });
      if (r.kind !== "lookup") continue;
      const a = await answerMoney(r, parties, today, "hi");
      expect(a.phrase("hi").en).toContain("Whose account");
      expect(a.insight).toBeNull();
    }
  });
  it("totals across people only when she asks for everyone", () => {
    for (const text of ["Sabka kitna hua?", "सबका कितना हुआ?"]) expect(resolve(text, parties, {}, { today })).toEqual({ kind: "pass" });
  });
});

describe("duplicate names", () => {
  it("'Sharma' matching two saved people names both and reads nobody's records", async () => {
    const aunty = newHousehold("Sharma aunty", 2000, { id: "h-aunty" });
    const ps = [...parties, aunty];
    for (const text of ["Sharma ka kitna hua?", "How much does Sharma owe me?", "Sharma se kitna advance mila?"]) {
      const r = resolve(text, ps, {}, { today });
      expect(r).toMatchObject({ kind: "lookup", partyId: null });
      if (r.kind !== "lookup") continue;
      expect(r.candidates?.map((c) => c.id).sort()).toEqual(["demo-sharma", "h-aunty"]);
      const a = await answerMoney(r, ps, today, "hi");
      expect(a.phrase("hi").en).toMatch(/Which one — Sharma (ji|aunty) or Sharma (ji|aunty)\?/);
      expect(a.insight).toBeNull();
      const pick = await answerMoney({ ...r, partyId: "demo-sharma", candidates: undefined }, ps, today, "hi");
      expect(pick.insight?.partyName).toBe("Sharma ji");
    }
    // The full name is not ambiguous.
    const full = resolve("Sharma ji ka kitna hua?", ps, {}, { today });
    expect(full).toMatchObject({ partyId: "demo-sharma" });
    expect((full as { candidates?: unknown }).candidates).toBeUndefined();
  });
});

describe("drafts are never counted", () => {
  it("the answer names the unsaved draft and leaves it out of the figure", async () => {
    const r = resolve("Ramesh bhai ko kitna dena baaki hai?", parties, {}, { today });
    if (r.kind !== "lookup") throw new Error("lookup expected");
    const note = { en: "Your ₹200 draft is not saved yet and is not counted.", hi: "₹200 वाली एंट्री अभी सेव नहीं है।", mr: "₹200 ची नोंद अजून जतन नाही.", kn: "₹200 ನಮೂದು ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ.", ta: "₹200 பதிவு இன்னும் சேமிக்கப்படவில்லை.", te: "₹200 నమోదు ఇంకా సేవ్ కాలేదు." };
    const a = await answerMoney(r, parties, today, "en", note);
    expect(a.insight?.amount).toBe(300);
    expect(a.insight?.excluded?.en).toContain("₹200");
  });
});
