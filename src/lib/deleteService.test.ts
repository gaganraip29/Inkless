// Deleting an udhaar, job or sale (blueprint Screen 19): kept with her words and restorable, counted nowhere meanwhile.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { _useDb, db, deleteService, HisaabDB, liveServices, restoreService } from "./db";
import { buildRows, filterRows, loadAll } from "./records";
import { creditByCustomer } from "./categories";
import type { ServiceJob } from "./services";

const job = (id: string, over: Partial<ServiceJob>): ServiceJob => ({ id, date: "2026-12-10", raw: "Rushikesh ne 70 ka udhaar liya", name: "Rushikesh", charged: null, received: null, unspecified: null, credit: true, ...over });

let n = 0;
beforeEach(async () => {
  _useDb(new HisaabDB(`delete-service-${n++}`));
  await db.services.bulkAdd([job("a", { charged: 70 }), job("b", { charged: 40, date: "2026-12-11" }), job("c", { received: 30, raw: "(tap)" })]);
});

describe("deleting an udhaar row", () => {
  it("leaves it out of every total, keeps it and its words, and notes the change", async () => {
    expect(creditByCustomer(await liveServices())[0].left).toBe(80);
    await deleteService("b");
    expect(creditByCustomer(await liveServices())[0].left).toBe(40);
    const kept = await db.services.get("b");
    expect(kept?.deleted).toBe(true);
    expect(kept?.raw).toBe("Rushikesh ne 70 ka udhaar liya");
    expect(kept?.history?.map((h) => h.note)).toEqual(["deleted"]);
    const data = await loadAll();
    expect(data.services.map((j) => j.id).sort()).toEqual(["a", "c"]);
  });

  it("is listed as deleted only when asked for, and restoring brings the total back", async () => {
    await deleteService("b");
    const rows = buildRows(await loadAll());
    expect(filterRows(rows, {}).some((r) => r.id === "b")).toBe(false);
    const shown = filterRows(rows, { deleted: true }).find((r) => r.id === "b");
    expect(shown?.deleted).toBe(true);
    expect(shown?.history).toBe(1);
    await restoreService("b");
    expect(creditByCustomer(await liveServices())[0].left).toBe(80);
    expect((await db.services.get("b"))?.history?.map((h) => h.note)).toEqual(["deleted", "restored"]);
  });

  it("deleting twice or restoring a live row changes nothing", async () => {
    await deleteService("a"); await deleteService("a");
    await restoreService("b");
    expect((await db.services.get("a"))?.history).toHaveLength(1);
    expect((await db.services.get("b"))?.history).toBeUndefined();
  });
});
