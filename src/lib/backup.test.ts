import "fake-indexeddb/auto";
import Dexie from "dexie";
import { beforeEach, describe, expect, it } from "vitest";
import {
  _useDb, addPayment, db, exportAll, HisaabDB, parseBackup, planRestore, resetAll, restoreBackup, setMeta,
} from "./db";
import { demoHouseholds } from "./seed";
import { baseTerms, computePayday } from "./payday";
import { FROM_START, type Entry } from "./types";

let n = 0;
const entry = (id: string, type: Entry["type"], amount = 0, date = "2026-11-10"): Entry => ({
  id, household_id: "h-sharma", date, type, tasks: [], amount, raw_text: "test", language: "hi", confidence: 1,
  confirmed: true, created_at: "2026-11-10T10:00:00Z", source: "voice",
});

beforeEach(async () => {
  _useDb(new HisaabDB(`backup-test-${n++}`));
  await db.households.bulkPut(demoHouseholds().map((h) => ({ ...h, terms: [baseTerms(h)] })));
  await db.entries.bulkPut([entry("e1", "advance", 500), entry("e2", "work"), entry("e3", "extra", 200)]);
  await addPayment({ id: "p1", household_id: "h-sharma", pay_month: "2026-11", date: "2026-11-30", amount: 2000, note: "" });
  await setMeta("keys", { sarvam: "sk-secret-sarvam", anthropic: "sk-ant-secret" });
  await setMeta("worker", { id: "w1", name: "Sunita", language: "hi", created_at: "" });
});

describe("export", () => {
  it("includes payments and never includes provider keys", async () => {
    const json = await exportAll();
    expect(json).toContain('"payments"');
    expect(json).not.toContain("sk-secret-sarvam");
    expect(json).not.toContain("sk-ant-secret");
  });
});

describe("restore", () => {
  it("into an empty phone restores everything; the same file again adds nothing", async () => {
    const json = await exportAll();
    await resetAll();
    const check = parseBackup(json);
    expect(check.ok).toBe(true);
    if (!check.ok) return;
    expect(await planRestore(check.backup)).toEqual({ households: { add: 3, keep: 0 }, entries: { add: 3, keep: 0 }, payments: { add: 1, keep: 0 }, services: { add: 0, keep: 0 }, ledger: { add: 0, keep: 0 } });
    await restoreBackup(check.backup);
    const again = await restoreBackup(check.backup);
    expect(again).toEqual({ households: { add: 0, keep: 3 }, entries: { add: 0, keep: 3 }, payments: { add: 0, keep: 1 }, services: { add: 0, keep: 0 }, ledger: { add: 0, keep: 0 } });
    expect(await db.entries.count()).toBe(3);
    expect(await db.payments.count()).toBe(1);
    expect((await db.entries.where("type").equals("advance").toArray()).length).toBe(1);
  });

  it("existing records on the phone are kept as they are (no overwrite)", async () => {
    const json = await exportAll();
    await db.entries.update("e1", { amount: 999 });
    const check = parseBackup(json);
    if (!check.ok) throw new Error("bad");
    await restoreBackup(check.backup);
    expect((await db.entries.get("e1"))!.amount).toBe(999);
  });

  it("rejects wrong format / version before writing anything", async () => {
    expect(parseBackup("not json")).toMatchObject({ ok: false, error: "not-json" });
    expect(parseBackup(JSON.stringify({ app: "other" }))).toMatchObject({ ok: false });
    expect(parseBackup(JSON.stringify({ app: "mera-hisaab", version: 99, households: [], entries: [] }))).toMatchObject({ ok: false, error: "version" });
    expect(parseBackup(JSON.stringify({ app: "mera-hisaab", version: 2, households: [], entries: [{ id: "x", household_id: "h", date: "yesterday", type: "advance", amount: 5 }] })))
      .toMatchObject({ ok: false, error: "entry" });
    expect(parseBackup(JSON.stringify({ app: "mera-hisaab", version: 2, households: [], entries: [], payments: [{ id: "p", household_id: "h", pay_month: "2026-11", date: "2026-11-01", amount: -5 }] })))
      .toMatchObject({ ok: false, error: "payment" });
  });

  it("a failure in the middle of a restore leaves the diary exactly as it was", async () => {
    const before = { h: await db.households.count(), e: await db.entries.count(), p: await db.payments.count() };
    const json = JSON.stringify({
      app: "mera-hisaab", version: 2,
      households: [{ id: "h-new", display_name: "New ji", monthly_pay: 1000 }],
      // the same new id twice -> the second bulkAdd row fails inside the transaction
      entries: [entry("dup", "advance", 100), entry("dup", "advance", 100)],
      payments: [],
    });
    const check = parseBackup(json);
    if (!check.ok) throw new Error("bad");
    await expect(restoreBackup(check.backup)).rejects.toBeTruthy();
    expect({ h: await db.households.count(), e: await db.entries.count(), p: await db.payments.count() }).toEqual(before);
    expect(await db.households.get("h-new")).toBeUndefined();
  });

  it("a v1 backup (no terms, no payments) restores with terms 'from the start'", async () => {
    await resetAll();
    const v1 = JSON.stringify({ app: "mera-hisaab", version: 1, worker: null, households: [{ ...demoHouseholds()[0] }], entries: [entry("old1", "advance", 500)] });
    const check = parseBackup(v1);
    if (!check.ok) throw new Error(check.error);
    await restoreBackup(check.backup);
    const h = (await db.households.get("h-sharma"))!;
    expect(h.terms).toEqual([expect.objectContaining({ from_month: FROM_START, monthly_pay: 3000 })]);
  });
});

describe("v1 -> v2 database migration", () => {
  it("keeps every record and what the worker saw; current terms apply 'from the start'", async () => {
    const name = `migrate-${n++}`;
    const v1 = new Dexie(name);
    v1.version(1).stores({ households: "id, display_name", entries: "id, household_id, date, type, confirmed, [household_id+date]", meta: "key" });
    const sharma = demoHouseholds()[0]; // a household that started as a sample and was later edited
    const edited = { ...sharma, monthly_pay: 3200, display_name: "Sharma aunty" };
    await v1.table("households").put(edited);
    const oldEntries = [entry("a", "advance", 500, "2026-10-05"), entry("b", "leave", 0, "2026-10-06"), { ...entry("c", "work"), history: [{ at: "x", household_id: "h-sharma", date: "2026-11-10", type: "work" as const, tasks: [], amount: 0, note: "edited" }] }];
    await v1.table("entries").bulkPut(oldEntries);
    const beforeOct = computePayday(edited, oldEntries, "2026-10");
    v1.close();

    const v2 = new HisaabDB(name);
    await v2.open();
    const h = (await v2.households.get("h-sharma"))!;
    expect(h.display_name).toBe("Sharma aunty");
    expect(h.terms).toEqual([expect.objectContaining({ from_month: FROM_START, monthly_pay: 3200 })]);
    const es = await v2.entries.toArray();
    expect(es.length).toBe(3);
    expect(es.find((e) => e.id === "c")!.history!.length).toBe(1);
    expect(es.find((e) => e.id === "a")!.raw_text).toBe("test");
    expect(computePayday(h, es, "2026-10")).toEqual(beforeOct);
    expect(await v2.payments.count()).toBe(0); // no payments invented
    v2.close();
  });
});
