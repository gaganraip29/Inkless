// Paying back with the history: what he owed, which udhaar a payment clears, what is left, and how it is said.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { creditLeft, matchCustomer, openEntries, pickEntry, planPayback } from "./payback";
import { credit as CR, agentSay } from "./replies/credit";
import { creditRule } from "./creditRules";
import { resolve } from "./assistant";
import { buildRows } from "./records";
import { _useDb, db, exportAll, HisaabDB, parseBackup, saveServiceBatch } from "./db";
import type { ServiceJob } from "./services";
import type { LineItem } from "./items";
import type { Household } from "./types";

const BUN: LineItem[] = [{ name: "Bun maska", qty: 2, price: null }, { name: "Chai", qty: 1, price: null }];
const VADA: LineItem[] = [{ name: "Vada pav", qty: 2, price: null }];
const job = (id: string, over: Partial<ServiceJob>): ServiceJob => ({ id, date: "2026-12-10", raw: "", name: "Rushikesh", charged: null, received: null, unspecified: null, credit: true, ...over });
const now = new Date("2026-12-11T18:00:00");

const bun = job("j2", { date: "2026-12-10", time: "17:00", charged: 70, items: BUN });
const vada = job("j1", { date: "2026-12-08", charged: 40, items: VADA });

describe("what he owes, entry by entry", () => {
  it("open udhaar entries, oldest first, with what is left on each", () => {
    expect(openEntries([bun, vada], "Rushikesh").map((e) => [e.id, e.left])).toEqual([["j1", 40], ["j2", 70]]);
  });
  it("a payment with no entry named pays the oldest first (as before)", () => {
    const left = creditLeft([bun, vada, job("p1", { date: "2026-12-11", received: 50 })]);
    expect(left.get("j1")).toBe(0);
    expect(left.get("j2")).toBe(60);
  });
  it("a payment for one entry pays that one first; the rest goes to the oldest", () => {
    const left = creditLeft([bun, vada, job("p1", { date: "2026-12-11", received: 80, settles: ["j2"] })]);
    expect(left.get("j2")).toBe(0);
    expect(left.get("j1")).toBe(30);
  });
  it("other customers are separate", () => {
    expect(openEntries([bun, vada, job("x", { name: "Anil", charged: 99 })], "Anil").map((e) => e.left)).toEqual([99]);
  });
  it("Records shows what is left on each entry the same way", () => {
    const rows = buildRows({ households: [], entries: [], payments: [], ledger: [], services: [bun, vada, job("p1", { date: "2026-12-11", received: 70, settles: ["j2"] })] } as never);
    expect(rows.find((r) => r.id === "j2")?.left).toBe(0);
    expect(rows.find((r) => r.id === "j1")?.left).toBe(40);
  });
});

describe("what a payment clears", () => {
  const open = openEntries([bun, vada], "Rushikesh");
  it("all of it", () => {
    expect(planPayback(110, open)).toMatchObject({ before: 110, after: 0, over: 0 });
  });
  it("part of it, oldest first", () => {
    const p = planPayback(50, open);
    expect(p.after).toBe(60);
    expect(p.cleared.map((c) => [c.id, c.use])).toEqual([["j1", 40], ["j2", 10]]);
  });
  it("part of it, for the entry she picked", () => {
    expect(planPayback(50, open, ["j2"]).cleared.map((c) => [c.id, c.use])).toEqual([["j2", 50]]);
  });
  it("more than he owes", () => {
    expect(planPayback(150, open)).toMatchObject({ after: 0, over: 40 });
  });
});

describe("which customer", () => {
  const book = [{ name: "Rushikesh" }, { name: "Anil Kumar" }, { name: "Sunita" }];
  it("the same name, any case or with bhai/ji", () => {
    expect(matchCustomer("rushikesh", book).map((c) => c.name)).toEqual(["Rushikesh"]);
    expect(matchCustomer("Rushikesh bhai", book).map((c) => c.name)).toEqual(["Rushikesh"]);
    expect(matchCustomer("Anil", book).map((c) => c.name)).toEqual(["Anil Kumar"]);
  });
  it("one sound off, as the phone may hear it", () => {
    expect(matchCustomer("Rishikesh", book).map((c) => c.name)).toEqual(["Rushikesh"]);
    expect(matchCustomer("Sunitha", book).map((c) => c.name)).toEqual(["Sunita"]);
  });
  it("someone new is nobody", () => {
    expect(matchCustomer("Mahesh", book)).toEqual([]);
  });
  it("two close ones: both, so she is asked", () => {
    expect(matchCustomer("Rushikesh", [{ name: "Rushikesh Patil" }, { name: "Rushikesh More" }]).map((c) => c.name)).toEqual(["Rushikesh Patil", "Rushikesh More"]);
  });
});

describe("her answer to \"kaunsa?\"", () => {
  const open = openEntries([bun, vada], "Rushikesh"); // 1 = 8 Dec vada pav, 2 = 10 Dec bun maska + chai
  it.each([
    ["doosra", 1], ["2", 1], ["pehla", 0], ["दूसरा", 1], ["chai wala", 1], ["vada pav wala", 0], ["10 tarikh wala", 1], ["8 wala", 0], ["kal wala", 1], ["aakhri", 1], ["70 wala", 1],
  ] as const)("%s", (said, want) => {
    expect(pickEntry(said, open, now)).toBe(want);
  });
  it("sab / all", () => {
    expect(pickEntry("sab", open, now)).toBe("all");
    expect(pickEntry("dono", open, now)).toBe("all");
  });
  it("not clear: nothing picked", () => {
    expect(pickEntry("pata nahi", open, now)).toBeNull();
    expect(pickEntry("5", open, now)).toBeNull();
  });
});

describe("the read-back says what he owed", () => {
  const open = openEntries([bun], "Rushikesh");
  it("one entry, paid in full", () => {
    const p = planPayback(70, open);
    const fn = CR.payback("Rushikesh", 70, { before: p.before, after: p.after, cleared: p.cleared }, 1, "hi", now);
    expect(fn("hi").display).toBe("Rushikesh pe ₹70 baaki tha: 2 Bun maska aur 1 Chai, Yesterday, 5:00 pm. ₹70 mile, ab kuch baaki nahi. Likh doon?".replace("Yesterday", "Kal"));
    expect(fn("hi").en).toBe("Rushikesh owed ₹70: 2 Bun maska and 1 Chai, Yesterday, 5:00 pm. ₹70 received, nothing left to pay. Shall I save it?");
    expect(fn("hi").speech).toContain("कल शाम 5 बजे");
  });
  it("part of it", () => {
    const p = planPayback(50, open);
    expect(CR.payback("Rushikesh", 50, { before: 70, after: p.after, cleared: p.cleared }, 1, "hi", now)("hi").display).toContain("₹50 mile, ab ₹20 baaki rahenge");
  });
  it("several open, she picked one", () => {
    const two = openEntries([bun, vada], "Rushikesh");
    const p = planPayback(40, two, ["j1"]);
    const s = CR.payback("Rushikesh", 40, { before: 110, after: p.after, cleared: p.cleared, picked: true }, 2, "hi", now)("hi").display;
    expect(s).toContain("Rushikesh pe ₹110 baaki tha, 2 udhaar.");
    expect(s).toContain("₹40 mile, 2 Vada pav, 8 Dec wale ke liye, ab ₹70 baaki rahenge");
  });
  it("more than he owed: brought down, and said so", () => {
    const p = planPayback(70, open);
    const s = CR.payback("Rushikesh", 70, { before: 70, after: 0, cleared: p.cleared, said: 100 }, 1, "hi", now)("hi").display;
    expect(s).toMatch(/^Rushikesh pe sirf ₹70 baaki tha, ₹100 nahi: .*\. ₹70 likh doon\?$/);
  });
  it("he owed nothing", () => {
    expect(CR.payback("Rushikesh", 70, { before: 0, after: 0, cleared: [], none: true }, 0, "hi", now)("hi").display).toBe("Rushikesh pe abhi kuch baaki nahi hai. Phir bhi ₹70 mile, likh doon?");
  });
  it("asks which entry, listing them", () => {
    const s = CR.whichEntry("Rushikesh", 50, openEntries([bun, vada], "Rushikesh"), "hi", now)("hi").display;
    expect(s).toBe("Rushikesh ke 2 udhaar baaki hain: 1. 2 Vada pav, 8 Dec (₹40); 2. 2 Bun maska aur 1 Chai, Kal, 5:00 pm (₹70). ₹50 kiske liye? Ya boliye \"sab\".");
  });
  it("every language has its own sentence", () => {
    const p = planPayback(70, open);
    for (const l of ["en", "hi", "mr", "kn", "ta", "te"] as const) {
      const f = CR.payback("Rushikesh", 70, { before: 70, after: 0, cleared: p.cleared }, 1, l, now);
      const s = (l === "en" ? f("hi").en : f(l).display) ?? "";
      expect(s).toContain("₹70");
      expect(s.length).toBeGreaterThan(20);
    }
  });
});

describe("monthly pay says what was due", () => {
  const h = { id: "h1", display_name: "Sharma ji", aliases: [] } as unknown as Household;
  it("part of it", () => {
    expect(agentSay.moneyDue({ h, name: "Sharma ji" }, 2700, 2000, false, null, "hi")("hi").display).toBe("Sharma ji ka is mahine ₹2,700 banta tha. ₹2,000 tankhwah mili, is mahine ka ₹700 abhi baaki rahega. Likh doon?");
  });
  it("all of it", () => {
    expect(agentSay.moneyDue({ h, name: "Sharma ji" }, 2700, 2700, false, null, "hi")("hi").display).toContain("is mahine ka hisaab poora ho gaya");
  });
  it("more than due", () => {
    expect(agentSay.moneyDue({ h, name: "Sharma ji" }, 2700, 2700, false, 3000, "hi")("hi").display).toBe("Sharma ji ka is mahine sirf ₹2,700 banta tha, ₹3,000 nahi. ₹2,700 likh doon?");
  });
  it("nothing due", () => {
    expect(agentSay.moneyDue({ h, name: "Sharma ji" }, 0, 500, false, null, "hi")("hi").display).toContain("sab mil chuka hai");
  });
});

describe("understanding the sentence (no Sarvam)", () => {
  const customers = [{ name: "Rushikesh" }];
  const today = new Date("2026-12-11T10:00:00");
  it("\"sab chuka diya\" with no amount: everything he owes", () => {
    const st = creditRule("Rushikesh ne sab chuka diya", [], customers, new Set(["credit"]), today);
    expect(st).toMatchObject({ name: "Rushikesh", charged: null, received: null, payAll: true });
  });
  it("a payment from a name heard one sound off is still a payment", () => {
    const st = creditRule("Rishikesh ne 70 diye", [], customers, new Set(["credit"]), today);
    expect(st).toMatchObject({ charged: null, received: 70 });
  });
  it("salary from a house she works for", () => {
    const hh = [{ id: "h1", display_name: "Sharma ji", aliases: ["शर्मा जी"], monthly_pay: 3000, role: "employer", created_at: "2026-01-01" }] as unknown as Household[];
    expect(resolve("Sharma ji ne 2000 tankhwah di", hh, {}, { today })).toMatchObject({ kind: "salary_in", partyId: "h1", amount: 2000 });
    expect(resolve("Sharma ji se tankhwah mil gayi", hh, {}, { today })).toMatchObject({ kind: "salary_in", partyId: "h1", amount: null });
    expect(resolve("Sharma ji se kitni tankhwah mili?", hh, {}, { today }).kind).toBe("lookup");
  });
});

let n = 0;
beforeEach(() => { _useDb(new HisaabDB(`payback-${n++}`)); });

describe("saved and backed up", () => {
  it("the entries a payment was for are saved and come back from a backup", async () => {
    await saveServiceBatch({ id: "p", date: "2026-12-11", raw: "", language: "hi", credit: true, rows: [{ name: "Rushikesh", charged: null, received: 70, unspecified: null, settles: ["j2/0"] }] });
    expect((await db.services.toArray())[0].settles).toEqual(["j2/0"]);
    const check = parseBackup(await exportAll());
    expect(check.ok && check.backup.services[0].settles).toEqual(["j2/0"]);
  });
});
