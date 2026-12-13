// The backup she asks for (cloudBackup.ts), against a stand-in server, and the rename to "Income diary".
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it, vi } from "vitest";

const server = vi.hoisted(() => ({
  session: { user_id: "u1" } as { user_id: string } | null,
  backup: null as null | { at: string; [k: string]: unknown },
  records: [] as { kind: string; id: string; data: Record<string, unknown> | null; deleted: boolean; rev: number }[],
  noTable: false,
  writes: [] as string[],
}));
vi.mock("./cloud", () => ({
  getSession: () => server.session,
  rest: async (path: string, init: RequestInit = {}) => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (init.method === "POST") server.writes.push(path);
    if (path.startsWith("records")) return reply(server.records.filter((r) => r.rev > Number(/rev=gt\.(\d+)/.exec(path)![1])));
    if (server.noTable) return reply({ code: "PGRST205" }, 404);
    if (init.method === "POST") { server.backup = JSON.parse(String(init.body))[0].data; return new Response(null, { status: 201 }); }
    if (!server.backup) return reply([]);
    return reply(path.includes("select=data") ? [{ data: server.backup }] : [{ at: server.backup.at }]);
  },
}));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });

const { backupNow, findBackup, restoreNow } = await import("./cloudBackup");
const { addProfile, findProfile, listProfiles, profileDb, profileName, renameStoredKinds } = await import("./profiles");
const { categoriesOf } = await import("./categories");

const main = () => profileDb(listProfiles().find((p) => p.id === "main"));
const worker = (categories: string[]) => ({ key: "worker", value: { id: "w", name: "", language: "en", categories, created_at: "" } });
const entry = (id: string, amount: number) => ({ id, party_id: "h1", kind: "payment_out", amount, date: "2026-12-13", label: "Rent" });

/** A new phone: no profiles, empty diaries. */
async function wipe() {
  for (const p of listProfiles()) {
    const d = profileDb(p);
    await Promise.all(d.tables.map((t) => t.clear()));
  }
  store.clear();
}

/** A phone with an income diary (first profile) and a shop (second). */
async function phone() {
  await main().meta.put(worker(["income_diary"]));
  await main().table("ledger").bulkPut([entry("l1", 500), { ...entry("demo-l", 9) }]);
  const shop = addProfile("Dukaan");
  store.set("mera-hisaab-profiles", JSON.stringify(listProfiles().map((p) => (p.id === shop.id ? { ...p, category: "shop" } : { ...p, category: "income_diary" }))));
  await profileDb(shop).meta.put(worker(["shop"]));
  await profileDb(shop).table("services").put({ id: "s1", date: "2026-12-13", name: "Ramesh", charged: 500, received: 0 });
  return shop;
}

beforeEach(async () => {
  await wipe();
  Object.assign(server, { session: { user_id: "u1" }, backup: null, records: [], noTable: false, writes: [] });
});

describe("back up now", () => {
  it("sends every profile, without demo rows", async () => {
    await phone();
    expect((await backupNow()).ok).toBe(true);
    const copy = server.backup as unknown as { profiles: { ledger: { id: string }[]; services: { id: string }[] }[] };
    expect(copy.profiles).toHaveLength(2);
    expect(copy.profiles[0].ledger.map((r) => r.id)).toEqual(["l1"]);
    expect(copy.profiles[1].services.map((r) => r.id)).toEqual(["s1"]);
  });

  it("sends nothing when signed out or when the phone holds no records", async () => {
    expect(await backupNow()).toMatchObject({ ok: false, reason: "empty" });
    await phone();
    server.session = null;
    expect(await backupNow()).toMatchObject({ ok: false, reason: "signed_out" });
    expect(server.writes).toEqual([]);
  });

  it("asks before replacing a backup this phone has not seen", async () => {
    await phone();
    server.backup = { at: "2026-12-01T00:00:00.000Z", app: "mera-hisaab" };
    expect(await backupNow()).toMatchObject({ ok: false, reason: "newer" });
    expect(server.writes).toEqual([]);
    expect((await backupNow(true)).ok).toBe(true);
    expect((await backupNow()).ok).toBe(true); // its own backup from here on
  });

  it("says when the table has not been created", async () => {
    await phone();
    server.noTable = true;
    expect(await backupNow()).toMatchObject({ ok: false, reason: "not_set_up" });
  });

  it("never sends one account's diary to another", async () => {
    await phone();
    await backupNow();
    server.session = { user_id: "u2" };
    expect(await backupNow(true)).toMatchObject({ ok: false, reason: "other_owner" });
  });
});

describe("restore", () => {
  it("brings every profile back to a new phone, and adds nothing the second time", async () => {
    const shop = await phone();
    await backupNow();
    await wipe();
    expect(await findBackup()).toMatchObject({ at: expect.any(String) });
    expect(await restoreNow()).toEqual({ ok: true, added: 2, skipped: 0 });
    expect(listProfiles().map((p) => p.id)).toEqual(["main", shop.id]);
    expect(listProfiles()[1]).toMatchObject({ name: "Dukaan", category: "shop" });
    expect(await profileDb(listProfiles()[1]).table("services").count()).toBe(1);
    expect(await restoreNow()).toEqual({ ok: true, added: 0, skipped: 0 });
  });

  it("keeps what the phone already has", async () => {
    await phone();
    await backupNow();
    await main().table("ledger").put(entry("l1", 900));
    await restoreNow();
    expect(await main().table("ledger").get("l1")).toMatchObject({ amount: 900 });
  });

  it("does not mix two kinds of work in the first profile", async () => {
    await phone();
    await backupNow();
    await wipe();
    await main().meta.put(worker(["fees"]));
    await restoreNow();
    expect(await main().table("ledger").count()).toBe(0);
    expect(await profileDb(listProfiles().find((p) => p.id === "pmain")).table("ledger").count()).toBe(1);
  });

  it("reads the earlier automatic copy when there is no backup yet", async () => {
    server.noTable = true;
    server.records = [
      { kind: "worker", id: "me", data: worker(["personal_expenses"]).value, deleted: false, rev: 1 },
      { kind: "ledger", id: "l1", data: entry("l1", 500), deleted: false, rev: 2 },
      { kind: "ledger", id: "gone", data: null, deleted: true, rev: 3 },
    ];
    expect(await restoreNow()).toEqual({ ok: true, added: 1, skipped: 0 });
    expect(server.writes).toEqual([]);
  });
});

describe("Personal expenses is now Income diary", () => {
  it("rewrites the old name in every profile's diary and in the list", async () => {
    const other = addProfile();
    store.set("mera-hisaab-profiles", JSON.stringify(listProfiles().map((p) => ({ ...p, category: "personal_expenses" }))));
    await main().meta.put(worker(["personal_expenses"]));
    await profileDb(other).meta.put(worker(["personal_expenses"]));
    await renameStoredKinds();
    expect(listProfiles().map((p) => p.category)).toEqual(["income_diary", "income_diary"]);
    for (const p of listProfiles()) expect(((await profileDb(p).meta.get("worker"))!.value as { categories: string[] }).categories).toEqual(["income_diary"]);
  });

  it("still reads a diary that was not rewritten", () => {
    expect(categoriesOf({ categories: ["personal_expenses"] as never })).toEqual(["income_diary"]);
  });

  it("is named and found by the new name only", async () => {
    await phone();
    const list = listProfiles();
    expect(profileName(list[0], "en")).toBe("Income diary");
    expect(findProfile("open income diary", list)?.id).toBe("main");
    expect(findProfile("personal expenses", list)).toBeNull();
  });
});
