// Phase 2 below the screen: every money entry is saved with its time; Records, tables and backups show it.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _useDb, db, exportAll, HisaabDB, parseBackup, saveLedgerDraft, saveServiceBatch, saveSpend } from "./db";
import { buildRows, loadAll } from "./records";
import { jobsTable, whatsappText } from "./present";
import { buildEntries } from "./drafts";
import { creditRule } from "./creditRules";
import type { ServiceBatch } from "./services";

const NOW = new Date(2026, 11, 11, 18, 30);
const TODAY = "2026-12-11";
const batch = (over: Partial<ServiceBatch> = {}): ServiceBatch => ({
  id: "job-1", date: TODAY, raw: "Rushikesh ne 70 ka udhaar liya", language: "hi", credit: true,
  rows: [{ name: "Rushikesh", charged: 70, received: null, unspecified: null }], ...over,
});
let n = 0;
beforeEach(() => { vi.useFakeTimers({ toFake: ["Date"] }); vi.setSystemTime(NOW); _useDb(new HisaabDB(`when-flow-${n++}`)); });
afterEach(() => { vi.useRealTimers(); });

describe("saved with a time", () => {
  it("credit today: the moment she confirmed; marked as credit", async () => {
    await saveServiceBatch(batch());
    const [row] = await db.services.toArray();
    expect(row).toMatchObject({ time: "18:30", credit: true });
    expect(new Date(row.created_at!).getTime()).toBe(NOW.getTime());
  });
  it("the time she said wins; yesterday with no time keeps only the day", async () => {
    await saveServiceBatch(batch({ time: "17:00" }));
    await saveServiceBatch(batch({ id: "job-2", date: "2026-12-10" }));
    const rows = await db.services.toArray();
    expect(rows.find((r) => r.id === "job-1/0")?.time).toBe("17:00");
    expect(rows.find((r) => r.id === "job-2/0")?.time).toBeUndefined();
  });
  it("money she paid, spending taps and household entries too", async () => {
    const l = await saveLedgerDraft({ id: "l1", kind: "payment_out", party_id: null, new_party_name: "Ramesh", amount: 200, date: TODAY, label: "", settles: null, raw_text: "", language: "hi", source: "voice", time: "09:15" });
    expect(l.time).toBe("09:15");
    expect((await saveSpend("ration", "Ration", 300, TODAY, "hi")).time).toBe("18:30");
    const [e] = buildEntries({ household_id: "h1", household_guess: null, date: TODAY, type: "advance", tasks: [], amount: 500, raw_text: "", confidence: 1 }, { source: "voice", confirmed: true, language: "hi" });
    expect(e.time).toBe("18:30");
  });
});

describe("shown with its time and what it is", () => {
  it("Records: credit given, paid back, a sale; newest first by the clock", async () => {
    await saveServiceBatch(batch({ time: "10:00" }));
    await saveServiceBatch(batch({ id: "job-2", rows: [{ name: "Rushikesh", charged: null, received: 50, unspecified: null }] }));
    await saveServiceBatch({ id: "job-3", date: TODAY, raw: "", language: "hi", sale: true, time: "12:00", rows: [{ name: "Suresh", charged: 60, received: 60, unspecified: null }] });
    const rows = buildRows(await loadAll());
    expect(rows.map((r) => [r.kind, r.time, r.direction, r.amount])).toEqual([
      ["credit_paid", "18:30", "in", 50],
      ["sale", "12:00", "in", 60],
      ["credit", "10:00", "owed", 70],
    ]);
    expect(rows[2].left).toBe(20); // ₹70 given, ₹50 paid back
  });
  it("written down later than it happened", async () => {
    await saveServiceBatch(batch({ date: "2026-12-10", time: "17:00" }));
    const [r] = buildRows(await loadAll());
    expect(r).toMatchObject({ time: "17:00", later: true });
  });
  it("older rows without a time show when they were written, on the same day", async () => {
    await db.services.add({ id: "old/0", date: TODAY, raw: "", name: "Old", charged: 10, received: null, unspecified: null, created_at: new Date(2026, 11, 11, 8, 5).toISOString() });
    const [r] = buildRows(await loadAll());
    expect(r.time).toBe("08:05");
  });
  it("the customer's table and its WhatsApp text carry the time", async () => {
    await saveServiceBatch(batch({ time: "17:00" }));
    const t = jobsTable(await db.services.toArray(), "en", "Rushikesh", { showJob: false });
    expect(t.rows[0].cells.date).toBe("11 Dec, 5:00 pm");
    expect(whatsappText(null, t)).toContain("11 Dec, 5:00 pm");
  });
});

describe("backups", () => {
  it("keep the time and the credit / sale marks; a bad time cannot get in", async () => {
    await saveServiceBatch(batch({ time: "17:00" }));
    const text = await exportAll();
    const ok = parseBackup(text);
    expect(ok.ok && ok.backup.services[0]).toMatchObject({ time: "17:00", credit: true });
    const bad = JSON.parse(text);
    bad.services[0].time = "25:99";
    const c = parseBackup(JSON.stringify(bad));
    expect(c.ok && c.backup.services[0].time).toBeUndefined();
  });
});

describe("a cash sale is marked as a sale", () => {
  it("offline rule", () => {
    const st = creditRule("Suresh ne 3 samosa aur 2 chai li, 60 diye", [], [], new Set(["credit"]), NOW);
    expect(st).toMatchObject({ credit: false, sale: true });
  });
});

describe("rows saved before Phase 2", () => {
  it("a credit-book-only shop's old rows read as credit; a garage's stay jobs", async () => {
    await db.services.bulkAdd([
      { id: "old/0", date: TODAY, raw: "", name: "Ramesh", charged: 100, received: null, unspecified: null },
      { id: "old2/0", date: TODAY, raw: "", name: "Ramesh", charged: null, received: 40, unspecified: null },
    ]);
    const d = await loadAll();
    expect(buildRows({ ...d, engines: new Set(["credit"]) }).map((r) => r.kind).sort()).toEqual(["credit", "credit_paid"]);
    expect(buildRows({ ...d, engines: new Set(["credit", "jobs"]) }).map((r) => r.kind)).toEqual(["job", "job"]);
  });
});

describe("what is still to come on each udhaar entry", () => {
  it("money paid back later settles the oldest udhaar first", async () => {
    await saveServiceBatch(batch({ time: "09:00" })); // ₹70
    await saveServiceBatch(batch({ id: "job-2", time: "10:00", rows: [{ name: "Rushikesh", charged: 40, received: null, unspecified: null }] }));
    await saveServiceBatch(batch({ id: "job-3", time: "11:00", rows: [{ name: "Rushikesh", charged: null, received: 90, unspecified: null }] }));
    const rows = buildRows(await loadAll()).filter((r) => r.kind === "credit");
    expect(rows.map((r) => [r.amount, r.left])).toEqual([[40, 20], [70, 0]]);
  });
});
