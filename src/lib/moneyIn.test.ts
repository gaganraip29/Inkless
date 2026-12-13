// Step 2: money coming in for Personal expenses (salary, refund, gift), kept apart from what she spent.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { incomeNameFrom, isMoneyIn } from "./moneyIn";
import { db, parseBackup, saveLedgerDraft } from "./db";
import { moneyTotals } from "../v4/totals";
import { buildRows, loadAll } from "./records";
import { toPay } from "./ledger";
import { planSteps, readAction } from "./agent";

describe("telling money in from money spent", () => {
  it.each([
    "I got a salary of ₹40,000 this month", "Salary 40000 received", "Received refund 500", "Got 2000 from Ramesh",
    "My salary 40000 came", "salary mila 40000", "40000 सैलरी मिली", "ಸಂಬಳ 40000 ಬಂತು", "Ramesh ne mujhe 500 diye",
  ])("in: %s", (s) => expect(isMoneyIn(s)).toBe(true));
  it.each([
    "Paid college fees 6000", "Got tablets for 200", "I paid my driver's salary 9000", "maid ko salary 3000 diya",
    "ಸಂಬಳ 3000 ಕೊಟ್ಟೆ", "Spent 200 on ration", "PG rent 6000", "Bought a gift 500",
  ])("out: %s", (s) => expect(isMoneyIn(s)).toBe(false));
  it("names it in her words", () => {
    expect(incomeNameFrom("I got a salary of ₹40,000 this month")).toBe("Salary");
    expect(incomeNameFrom("Received refund 500")).toBe("Refund");
    expect(incomeNameFrom("ಸಂಬಳ 40000 ಬಂತು")).toBe("ಸಂಬಳ");
    expect(incomeNameFrom("got 500")).toBe("");
  });
});

const salary = { id: "in1", kind: "payment_in" as const, party_id: "income", new_party_name: "Money in", amount: 40000, date: "2026-12-13", label: "Salary", settles: null, raw_text: "got salary 40000", language: "en" as const, source: "voice" as const };

describe("keeping it", () => {
  beforeEach(async () => { await db.ledger.clear(); await db.households.clear(); });

  it("adds to 'got this month' and leaves spending alone", async () => {
    await saveLedgerDraft(salary);
    const t = moneyTotals(await loadAll(), ["spend"], "2026-12", "2026-12-13");
    expect(t.gotIn).toBe(40000);
    expect(t.spent).toBe(0);
    expect(t.spentOn).toBe(0);
    expect(toPay(await db.ledger.toArray()).left).toBe(0);
  });
  it("creates no person called 'Other' or anything else", async () => {
    await saveLedgerDraft(salary);
    expect(await db.households.count()).toBe(0);
  });
  it("shows in records as money in, under her name for it", async () => {
    await saveLedgerDraft(salary);
    expect(buildRows(await loadAll())[0]).toMatchObject({ kind: "money_in", direction: "in", partyName: "Salary", partyId: null });
  });
  it("survives a backup restore, and older backups still load", async () => {
    const row = await saveLedgerDraft(salary);
    const file = (ledger: unknown[]) => JSON.stringify({ app: "mera-hisaab", version: 4, households: [], entries: [], payments: [], services: [], ledger });
    const r = parseBackup(file([row]));
    expect(r.ok && r.backup.ledger[0].kind).toBe("payment_in");
    expect(parseBackup(file([{ ...row, kind: "payment_out", party_id: "spend-other" }])).ok).toBe(true);
  });
});

describe("from the AI, in an expenses profile", () => {
  it("becomes money in, never a customer called Other", () => {
    const a = readAction("money_received", { party: "Other", amount: 40000, what: "salary" })!;
    const [step] = planSteps([a], "got salary 40000", { today: new Date("2026-12-13"), households: [], customers: [], engines: new Set(["spend"]), lastParty: null });
    expect(step).toMatchObject({ kind: "ledger", money: "payment_in", amount: 40000 });
  });
});
