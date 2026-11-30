import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { _useDb, db, HisaabDB } from "./db";
import { applyCorrection, parseUtterance } from "./parser";
import { demoHouseholds } from "./seed";
import { buildEntries, ensureDraftId, saveDraftOnce } from "./drafts";
import { computePayday } from "./payday";

const H = demoHouseholds();
const ctx = { households: H, today: new Date(2026, 10, 28) };
let n = 0;

beforeEach(async () => {
  _useDb(new HisaabDB(`save-test-${n++}`));
  await db.households.bulkPut(H);
});

describe("confirmation saves one draft exactly once", () => {
  it("ACCEPTANCE: 'Sharma ji, paanch sau advance mila' -> 'Nahi, teen sau' -> Confirm tapped twice = one ₹300 advance", async () => {
    const first = ensureDraftId(parseUtterance("Sharma ji, paanch sau advance mila", ctx).draft!);
    expect(first).toMatchObject({ household_id: "h-sharma", type: "advance", amount: 500 });
    const corrected = applyCorrection("Nahi, teen sau", first, ctx)!.draft;
    expect(corrected).toMatchObject({ household_id: "h-sharma", amount: 300, id: first.id });
    const opts = { source: "voice" as const, confirmed: true, language: "hi" as const };
    // two taps at once, then a late spoken "haan"
    await Promise.all([saveDraftOnce(corrected, opts), saveDraftOnce(corrected, opts)]);
    await saveDraftOnce(corrected, opts);
    const all = await db.entries.toArray();
    expect(all.length).toBe(1);
    expect(all[0]).toMatchObject({ type: "advance", amount: 300, household_id: "h-sharma", confirmed: true, raw_text: "Sharma ji, paanch sau advance mila" });
    const p = computePayday(H[0], all, "2026-11");
    expect(p.advances).toBe(300);
  });

  it("a multi-entry draft (work + advance) is saved once, both parts together", async () => {
    const d = ensureDraftId(parseUtterance("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila", ctx).draft!);
    const opts = { source: "voice" as const, confirmed: true, language: "hi" as const };
    await Promise.all([saveDraftOnce(d, opts), saveDraftOnce(d, opts), saveDraftOnce(d, opts)]);
    const all = await db.entries.toArray();
    expect(all.map((e) => e.type).sort()).toEqual(["advance", "work"]);
    expect(buildEntries(d, opts).map((e) => e.id)).toEqual([`${d.id}-0`, `${d.id}-1`]);
  });

  it("a storage error rejects (draft stays with the caller) and a retry saves once", async () => {
    const d = ensureDraftId(parseUtterance("Verma ji, do sau extra", ctx).draft!);
    const opts = { source: "typed" as const, confirmed: true, language: "hi" as const };
    const spy = vi.spyOn(db.entries, "put").mockRejectedValueOnce(new Error("QuotaExceededError"));
    await expect(saveDraftOnce(d, opts)).rejects.toThrow();
    expect(await db.entries.count()).toBe(0);
    spy.mockRestore();
    await saveDraftOnce(d, opts);
    await saveDraftOnce(d, opts);
    expect(await db.entries.count()).toBe(1);
  });

  it("a later hand edit is not overwritten by a repeated confirm", async () => {
    const d = ensureDraftId(parseUtterance("Sharma ji, paanch sau advance mila", ctx).draft!);
    const opts = { source: "voice" as const, confirmed: true, language: "hi" as const };
    await saveDraftOnce(d, opts);
    const { editEntry } = await import("./db");
    await editEntry(`${d.id}-0`, { amount: 450 }, "edited by hand");
    await saveDraftOnce(d, opts);
    expect((await db.entries.get(`${d.id}-0`))!.amount).toBe(450);
  });
});
