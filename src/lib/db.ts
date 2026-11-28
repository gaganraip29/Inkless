// FR-14 on-device storage: IndexedDB through Dexie. No server, no account.
// An entry is written the moment it is confirmed, so closing the tab loses nothing.
import Dexie, { type Table } from "dexie";
import type { Entry, EntryVersion, Household, Lang, Worker } from "./types";
import { demoEntries, demoHouseholds } from "./seed";

interface Meta {
  key: string;
  value: unknown;
}

class HisaabDB extends Dexie {
  households!: Table<Household, string>;
  entries!: Table<Entry, string>;
  meta!: Table<Meta, string>;
  constructor() {
    super("mera-hisaab");
    this.version(1).stores({
      households: "id, display_name",
      entries: "id, household_id, date, type, confirmed, [household_id+date]",
      meta: "key",
    });
  }
}

export const db = new HisaabDB();

export function uid(prefix = "e"): string {
  const r = typeof crypto !== "undefined" && "randomUUID" in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2);
  return `${prefix}-${r}`;
}

export async function getWorker(): Promise<Worker | null> {
  return ((await db.meta.get("worker"))?.value as Worker) ?? null;
}

export async function saveWorker(w: Worker): Promise<void> {
  await db.meta.put({ key: "worker", value: w });
}

/** First run: pick language; three demo households load (FR-01). */
export async function firstRun(language: Lang, name = ""): Promise<Worker> {
  const w: Worker = { id: uid("w"), name, language, created_at: new Date().toISOString() };
  await db.transaction("rw", db.meta, db.households, async () => {
    await db.meta.put({ key: "worker", value: w });
    if ((await db.households.count()) === 0) await db.households.bulkPut(demoHouseholds());
  });
  return w;
}

export async function loadSampleMonth(): Promise<number> {
  const es = demoEntries(new Date());
  await db.entries.bulkPut(es);
  return es.length;
}

export async function addEntries(es: Entry[]): Promise<void> {
  await db.entries.bulkPut(es);
}

/** Edits keep history: the previous values are appended to entry.history, raw_text never changes. */
export async function editEntry(id: string, patch: Partial<Pick<Entry, "household_id" | "date" | "type" | "tasks" | "amount" | "confirmed">>, note: string): Promise<void> {
  await db.transaction("rw", db.entries, async () => {
    const e = await db.entries.get(id);
    if (!e) return;
    const v: EntryVersion = { at: new Date().toISOString(), household_id: e.household_id, date: e.date, type: e.type, tasks: e.tasks, amount: e.amount, note };
    await db.entries.put({ ...e, ...patch, history: [...(e.history ?? []), v] });
  });
}

/** Soft delete, so the record of what was said survives (trust & audit). */
export async function deleteEntry(id: string): Promise<void> {
  await editEntry(id, {}, "deleted");
  await db.entries.update(id, { deleted: true });
}

export async function restoreEntry(id: string): Promise<void> {
  await db.entries.update(id, { deleted: false });
}

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  return ((await db.meta.get(key))?.value as T) ?? fallback;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

export async function exportAll(): Promise<string> {
  const [worker, households, entries] = await Promise.all([getWorker(), db.households.toArray(), db.entries.toArray()]);
  return JSON.stringify({ app: "mera-hisaab", version: 1, exported_at: new Date().toISOString(), worker, households, entries }, null, 2);
}

export async function resetAll(): Promise<void> {
  await db.transaction("rw", db.meta, db.households, db.entries, async () => {
    await db.entries.clear();
    await db.households.clear();
    await db.meta.clear();
  });
}
