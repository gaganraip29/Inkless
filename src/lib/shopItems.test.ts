// Step 4: the shop's voice khata. What was taken and when is kept; the price is the total she says, never guessed.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { askedTab, cleanItems, itemsText, openTab, readShopSale } from "./shopItems";
import { db, parseBackup, saveServiceBatch } from "./db";
import { creditByCustomer } from "./categories";
import { readAction, planSteps } from "./agent";
import { savedToday, type Diary } from "./facts";

const read = (s: string) => {
  const r = readShopSale(s, [], []);
  return r && { name: r.name, total: r.total, items: r.items.map((i) => `${i.qty ?? "-"} ${i.name}`) };
};

describe("reading what was taken", () => {
  it.each([
    ["Ramesh took 2 cookies and 2 teas, 70 rupees", "Ramesh", 70, ["2 cookies", "2 teas"]],
    ["Ramesh took two cookies and two teas for 70", "Ramesh", 70, ["2 cookies", "2 teas"]],
    ["Suresh bought a juice and chips ₹50", "Suresh", 50, ["1 juice", "- chips"]],
    ["Ramesh ne 2 chai aur 1 samosa liya 35 rupaye", "Ramesh", 35, ["2 chai", "1 samosa"]],
    ["ರಮೇಶ್ 2 ಕಾಫಿ ಮತ್ತು 3 ಬಿಸ್ಕೆಟ್ ತೆಗೆದುಕೊಂಡರು 60 ರೂಪಾಯಿ", "ರಮೇಶ್", 60, ["2 ಕಾಫಿ", "3 ಬಿಸ್ಕೆಟ್"]],
  ])("%s", (said, name, total, items) => expect(read(said)).toEqual({ name, total, items }));

  it("keeps the items and asks for the total when none was said", () => {
    expect(read("Ramesh took 2 teas")).toEqual({ name: "Ramesh", total: null, items: ["2 teas"] });
  });
  it.each(["Ramesh took 500 on credit", "Ramesh ne 500 udhaar liya", "Ramesh paid 50", "How much did Ramesh take?", "I took 2 teas from Mohan", "Ramesh ne 500 ka saaman liya"])
  ("leaves to the usual path: %s", (s) => expect(read(s)).toBeNull());
});

const batch = (id: string, name: string, amount: number, items: string[], said = "x") => ({
  id, date: "2026-12-13", language: "en" as const, raw: said, credit: true,
  items: items.map((t) => ({ name: t.replace(/^\d+ /, ""), qty: Number(t.split(" ")[0]), amount: null })),
  rows: [{ name, charged: amount, received: null, unspecified: null }],
});

describe("keeping it", () => {
  beforeEach(async () => { await db.services.clear(); });

  it("saves the items and the time, and leaves the balance maths alone", async () => {
    await saveServiceBatch(batch("j1", "Ramesh", 70, ["2 cookies", "2 teas"]));
    const [job] = await db.services.toArray();
    expect(itemsText(job.items)).toBe("2 cookies, 2 teas");
    expect(Number.isNaN(Date.parse(job.at!))).toBe(false);
    expect(creditByCustomer(await db.services.toArray())[0].left).toBe(70);
  });
  it("shows what is still unpaid: payments settle the oldest first", async () => {
    await saveServiceBatch(batch("j1", "Ramesh", 70, ["2 cookies"]));
    await saveServiceBatch(batch("j2", "Ramesh", 50, ["1 juice"]));
    await saveServiceBatch({ id: "p1", date: "2026-12-13", language: "en", raw: "x", credit: true, rows: [{ name: "Ramesh", charged: null, received: 90, unspecified: null }] });
    const tab = openTab(await db.services.toArray(), "Ramesh");
    expect(tab.left).toBe(30);
    expect(tab.lines.map((l) => [itemsText(l.items), l.amount, l.left])).toEqual([["1 juice", 50, 30]]);
  });
  it("survives a backup restore; an older record without items still loads", async () => {
    await saveServiceBatch(batch("j1", "Ramesh", 70, ["2 teas"]));
    const [job] = await db.services.toArray();
    const file = (services: unknown[]) => JSON.stringify({ app: "mera-hisaab", version: 4, households: [], entries: [], payments: [], ledger: [], services });
    const r = parseBackup(file([job]));
    expect(r.ok && r.backup.services[0]).toMatchObject({ items: job.items, at: job.at });
    const { items, at, ...old } = job;
    const o = parseBackup(file([old]));
    expect(o.ok && "items" in o.backup.services[0]).toBe(false);
  });
  it("different items for the same money are not 'already written'", () => {
    const d: Diary = { households: [], entries: [], payments: [], ledger: [],
      jobs: [{ id: "j", date: "2026-12-13", raw: "Ramesh took 2 teas 20", name: "Ramesh", charged: 20, received: null, unspecified: null, items: [{ name: "teas", qty: 2, amount: null }] }] };
    const today = new Date("2026-12-13T10:00:00");
    expect(savedToday(d, today, { name: "Ramesh" }, 20, "Ramesh took 1 juice 20")).toHaveLength(0);
    expect(savedToday(d, today, { name: "Ramesh" }, 20, "Ramesh took 2 teas 20")).toHaveLength(1);
  });
});

describe("from the AI", () => {
  it("carries the items it heard", () => {
    const a = readAction("credit_given", { party: "Ramesh", amount: 70, item: "", items: [{ name: "cookies", qty: 2 }, { name: "tea", qty: 2 }] })!;
    const [step] = planSteps([a], "Ramesh took 2 cookies and 2 tea 70", { today: new Date("2026-12-13"), households: [], customers: [], engines: new Set(["credit"]), lastParty: null });
    expect(step).toMatchObject({ kind: "credit", charged: 70, item: "2 cookies, 2 tea", items: [{ name: "cookies", qty: 2, amount: null }, { name: "tea", qty: 2, amount: null }] });
  });
});

const priced = (s: string) => {
  const r = readShopSale(s, [], []);
  return r && { name: r.name, total: r.total, items: r.items.map((i) => `${i.qty ?? "-"} ${i.name} ${i.amount ?? "-"}`) };
};

describe("a price for each item", () => {
  it.each([
    ["Abhishek took cold drinks for ₹50 and he took vegpuff for ₹20", 70, ["- cold drinks 50", "- vegpuff 20"]],
    ["Abhishek took a cold drink 50 and a vegpuff 20", 70, ["1 cold drink 50", "1 vegpuff 20"]],
    ["Abhishek took 2 cookies 20 rupees, 2 teas 50 rupees", 70, ["2 cookies 20", "2 teas 50"]],
    ["Abhishek took chips, cold drinks for 50, vegpuff for 20", 70, ["- chips -", "- cold drinks 50", "- vegpuff 20"]],
    ["Abhishek took cold drinks for 50", 50, ["- cold drinks 50"]],
    ["Abhishek, 1 T 1 bun maska, ₹70.", 70, ["1 T -", "1 bun maska -"]],
    ["Abhishek took 2 cookies and 2 teas for 70", 70, ["2 cookies -", "2 teas -"]],
  ])("%s", (said, total, items) => expect(priced(said)).toEqual({ name: "Abhishek", total, items }));

  it("splits an item text kept as one ('1 T 1 bun maska')", () => {
    expect(cleanItems([{ name: "1 T 1 bun maska", qty: null, amount: null }]).map((i) => `${i.qty} ${i.name}`)).toEqual(["1 T", "1 bun maska"]);
  });
});

describe("what she is asking", () => {
  const items = [{ name: "cold drinks", qty: null, amount: 50 }, { name: "vegpuff", qty: null, amount: 20 }];
  it.each([
    ["What did Abhishek take?", "items", null],
    ["What does Abhishek took?", "items", null],
    ["How much did Abhishek take?", "took", null],
    ["How much does Abhishek owe?", "owes", null],
    ["How much did Abhishek take for cold drinks?", "item", "cold drinks"],
    ["How much Abhishek took for the vegpuff", "item", "vegpuff"],
    ["How much did Abhishek take for a veg puff?", "item", "vegpuff"],
    ["What did Abhishek take and how much?", "full", null],
    ["When did Abhishek take?", "full", null],
    ["How much did Abhishek take for samosa?", "missing", "samosa"],
    ["ಅಭಿಷೇಕ್ ಏನು ತೆಗೆದುಕೊಂಡರು?", "items", null],
    ["अभिषेक ने कितने का लिया?", "took", null],
  ])("%s -> %s", (q, kind, item) => {
    const a = askedTab(q, items, "Abhishek");
    expect([a.kind, a.item]).toEqual([kind, item]);
  });
});

const ADITYA = "Aditya took 3 cold drink bottle for 90 rupees and 2 chips packet for 50 rupees. Save it.";

describe("a 'save it' in the same breath is not something he took", () => {
  it.each([ADITYA, "Aditya took 3 cold drink bottle for 90 rupees and 2 chips packet for 50 rupees, save it", "Aditya took 3 cold drink bottle for 90 rupees and 2 chips packet for 50 rupees please save this"])
  ("%s", (said) => {
    expect(priced(said)).toEqual({ name: "Aditya", total: 140, items: ["3 cold drink bottle 90", "2 chips packet 50"] });
  });
});

describe("asking the price of one thing by a shorter or plural name", () => {
  const items = [{ name: "cold drink bottle", qty: 3, amount: 90 }, { name: "chips packet", qty: 2, amount: 50 }, { name: "bun maska", qty: 1, amount: 30 }];
  it.each([
    ["What is the price of cold drinks that I sell to Aditya?", "item", "cold drink bottle"],
    ["How much did Aditya take for chips?", "item", "chips packet"],
    ["How much is the bun Aditya took?", "item", "bun maska"],
    ["What is the price of cold coffee I sold to Aditya?", "missing", "cold coffee"],
    ["How much is Aditya's total bill?", "took", null],
    ["How much money does Aditya owe me till now?", "owes", null],
  ])("%s", (q, kind, item) => {
    const a = askedTab(q, items, "Aditya");
    expect([a.kind, a.item]).toEqual([kind, item]);
  });
});

it("hides a 'Save' already kept as an item by the earlier version", () => {
  const kept = cleanItems([{ name: "chips packet", qty: 2, amount: 50 }, { name: "Save", qty: null, amount: null }]);
  expect(itemsText(kept)).toBe("2 chips packet");
});
