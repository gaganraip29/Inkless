// plan.md Phase 4 — single source: the spoken reply, the screen headline, the money table and the WhatsApp
// text are all made from one answer object, so their figures must agree in every case and language.
import "fake-indexeddb/auto";
import { beforeAll, describe, expect, it } from "vitest";
import { _useDb, db, HisaabDB } from "./db";
import { demoRecords } from "./demo";
import { answerMoney } from "./answers";
import type { Measure } from "./assistant";
import { cellText, headline, jobsTable, overviewTable, periodLabel, rupees, tableFor, whatsappText } from "./present";
import { spokenNumber } from "./numbers";
import { iso, monthKey } from "./dates";
import type { Household, ScreenLang } from "./types";

const today = new Date();
const thisMonth = monthKey(today);
const lastMonth = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1));
let parties: Household[] = [];

beforeAll(async () => {
  _useDb(new HisaabDB(`present-${crypto.randomUUID()}`));
  const r = demoRecords(today, null);
  await db.households.bulkPut(r.households);
  await db.entries.bulkPut(r.entries);
  await db.ledger.bulkPut(r.ledger);
  await db.services.bulkPut(r.services);
  await db.payments.put({ id: "sal-1", household_id: "demo-sharma", pay_month: lastMonth, date: `${lastMonth}-28`, amount: 1000, note: "", created_at: "" });
  parties = await db.households.toArray();
});

const CASES: { name: string; measure: Measure; party: string | null; period: string; amount: number; template: string }[] = [
  { name: "balance this month", measure: "balance_due", party: "demo-sharma", period: thisMonth, amount: 2700, template: "T1" },
  { name: "balance last month", measure: "balance_due", party: "demo-sharma", period: lastMonth, amount: 1800, template: "T1" },
  { name: "balance, no advances", measure: "balance_due", party: "demo-mehta", period: thisMonth, amount: 4000, template: "T1" },
  { name: "advance this month", measure: "advance_in", party: "demo-sharma", period: thisMonth, amount: 300, template: "T2" },
  { name: "advance last month", measure: "advance_in", party: "demo-sharma", period: lastMonth, amount: 200, template: "T2" },
  { name: "salary last month", measure: "salary_received", party: "demo-sharma", period: lastMonth, amount: 1000, template: "T2" },
  { name: "to pay one person", measure: "to_pay", party: "demo-ramesh", period: "", amount: 300, template: "T3" },
  { name: "to pay everyone", measure: "to_pay", party: null, period: "", amount: 300, template: "T3" },
  { name: "paid one person", measure: "paid_out", party: "demo-ramesh", period: "", amount: 500, template: "T2" },
];

const LANGS: ScreenLang[] = ["en", "hi", "mr"];

describe("spoken, screen, table and WhatsApp agree", () => {
  for (const c of CASES) {
    it(c.name, async () => {
      const h = parties.find((p) => p.id === c.party);
      const a = await answerMoney({ measure: c.measure, partyId: c.party, partyName: h?.display_name ?? null, period: c.period, periodGiven: !!c.period }, parties, today, "hi");
      const ins = a.insight!;
      expect(ins.amount).toBe(c.amount);
      const figure = rupees(c.amount);
      // spoken reply: the screen text carries the figure, the speech says it in words
      expect(a.phrase("hi").display).toContain(figure);
      expect(a.phrase("hi").en).toContain(figure);
      expect(a.phrase("mr").display).toContain(figure);
      expect(a.phrase("hi").speech).toContain(spokenNumber(c.amount, "hi"));
      // the same question asked by a Marathi speaker: same figure, Marathi words
      const m = await answerMoney({ measure: c.measure, partyId: c.party, partyName: h?.display_name ?? null, period: c.period, periodGiven: !!c.period }, parties, today, "mr");
      expect(m.insight!.amount).toBe(c.amount);
      expect(m.phrase("mr").speech).toContain(spokenNumber(c.amount, "mr"));
      const e = await answerMoney({ measure: c.measure, partyId: c.party, partyName: h?.display_name ?? null, period: c.period, periodGiven: !!c.period }, parties, today, "en");
      expect(e.phrase("hi").speech.toLowerCase()).toContain(spokenNumber(c.amount, "en"));
      for (const l of LANGS) {
        const hd = headline(ins, l, today);
        const t = tableFor(ins, l, today);
        const wa = whatsappText(hd, t);
        expect(hd.figure).toBe(figure);
        expect(hd.line.startsWith(`${figure} · `)).toBe(true);
        expect(t.template).toBe(c.template);
        expect(cellText(t.total?.cells.amount)).toBe(figure);
        // the total row is labelled in its first column ("Total, Nov 2026", "Still to pay, as of today")
        expect(cellText(t.total?.cells[t.columns[0].key]).length).toBeGreaterThan(3);
        expect(t.rows.length).toBeGreaterThan(0);
        // WhatsApp: the same headline, every row's amount, and the same total
        expect(wa).toContain(`*${hd.line}*`);
        for (const r of t.rows) expect(wa).toContain(cellText(r.cells.amount));
        expect(wa.split("\n").filter((x) => x.startsWith("*")).pop()).toContain(figure);
        // the Hinglish screen is Latin: no Devanagari in its headline or table
        if (l === "hi") {
          const all = [hd.line, t.caption, ...t.rows.flatMap((r) => t.columns.filter((col) => col.key !== "words").map((col) => cellText(r.cells[col.key])))].join(" ");
          expect(all).not.toMatch(/[ऀ-ॿ]/);
        }
      }
    });
  }

  it("money in/out tables add up to the headline (T2)", async () => {
    for (const c of CASES.filter((x) => x.template === "T2")) {
      const a = await answerMoney({ measure: c.measure, partyId: c.party, partyName: null, period: c.period, periodGiven: true }, parties, today, "hi");
      const sum = a.insight!.rows.reduce((s, r) => s + r.amount, 0);
      expect(sum).toBe(c.amount);
    }
  });

  it("rows are newest first", async () => {
    const a = await answerMoney({ measure: "to_pay", partyId: "demo-ramesh", partyName: "Ramesh bhai", period: "", periodGiven: false }, parties, today, "hi");
    const dates = [...a.insight!.rows].sort((x, y) => y.date.localeCompare(x.date)).map((r) => r.date);
    const t = tableFor(a.insight!, "en", today);
    expect(t.rows.map((r) => r.id)).toEqual([...a.insight!.rows].sort((x, y) => y.date.localeCompare(x.date) || x.id.localeCompare(y.id)).map((r) => r.id));
    expect(dates[0] >= dates[dates.length - 1]).toBe(true);
  });

  it("nothing recorded: no table total, and the headline says so in words", async () => {
    const a = await answerMoney({ measure: "salary_received", partyId: "demo-mehta", partyName: "Mehta ji", period: thisMonth, periodGiven: true }, parties, today, "hi");
    const hd = headline(a.insight!, "en", today);
    expect(hd.amount).toBeNull();
    expect(hd.figure).toBe("Nothing recorded");
    expect(tableFor(a.insight!, "en", today).total).toBeUndefined();
  });
});

describe("format rules", () => {
  it("headline reads amount · what · who · when", async () => {
    const a = await answerMoney({ measure: "advance_in", partyId: "demo-sharma", partyName: "Sharma ji", period: thisMonth, periodGiven: true }, parties, today, "hi");
    expect(headline(a.insight!, "en", today).line).toBe(`₹300 · Advance received · Sharma ji · ${periodLabel(thisMonth, "en")}`);
    expect(headline(a.insight!, "hi", today).line).toBe(`₹300 · Advance mila · Sharma ji · ${periodLabel(thisMonth, "hi")}`);
  });
  it("period labels", () => {
    expect(periodLabel("2026-11", "en")).toBe("Nov 2026");
    expect(periodLabel("2026-11", "hi")).toBe("Nov 2026");
    expect(periodLabel("2026-11", "mr")).toBe("नोव्हेंबर 2026");
    expect(periodLabel("2026-11-26", "en", new Date(2026, 10, 29))).toBe("26 Nov");
    expect(periodLabel(iso(today), "hi", today)).toBe("Aaj");
    expect(periodLabel("", "en")).toBe("as of today");
  });
  it("T4 service jobs: unknown amounts stay out of the totals", () => {
    const t = jobsTable([
      { id: "a", name: "Activa", charged: 700, received: 700, unspecified: null, date: "2026-11-29", raw: "" },
      { id: "b", name: "Splendor", charged: 1200, received: 1000, unspecified: null, date: "2026-11-29", raw: "" },
      { id: "c", name: "Pulsar", charged: null, received: 300, unspecified: null, date: "2026-11-28", raw: "" },
    ], "en", "Jobs");
    expect(t.total!.cells).toMatchObject({ price: "₹1,900", received: "₹2,000", balance: "₹200" });
    expect(t.rows.find((r) => r.id === "c")!.cells.balance).toBe("—");
    expect(whatsappText(null, t)).toContain("Price ₹1,200, Received ₹1,000, Balance ₹200");
    // credit or an unpaid job: the whole price is still to come (it was "—", and the total said ₹0)
    const credit = jobsTable([{ id: "d", name: "Rushikesh", charged: 70, received: null, unspecified: null, date: "2026-12-11", raw: "" }], "en", "Rushikesh");
    expect(credit.rows[0].cells.balance).toBe("₹70");
    expect(credit.total!.cells.balance).toBe("₹70");
  });
  it("T5 overview: every figure opens its records", () => {
    const t = overviewTable([{ key: "in", label: "Received (cash)", amount: 3800, dir: "in", opens: { text: "Records: money in", href: "#/records?dir=in" } }], "en", "Nov 2026");
    expect(t.rows[0].cells.opens).toEqual({ text: "Records: money in", href: "#/records?dir=in" });
    expect(t.columns.map((c) => c.label)).toEqual(["Figure", "Amount", "Opens"]);
  });
});
