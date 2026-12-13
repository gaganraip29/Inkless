// The online backup she asks for. Nothing is uploaded by itself: only "Back up now" (or saying so) sends, and only
// "Restore" brings it back. One backup per account holds every profile's diary (public.backups, one row).
//
// Rows are kept exactly as the phone holds them. Restoring only ADDS what this phone does not have: nothing on the
// phone is changed or deleted, so restoring twice adds nothing.
import type { Table } from "dexie";
import { getSession, rest } from "./cloud";
import { getMode } from "./demo";
import { categoriesOf } from "./categories";
import { listProfiles, MAX_PROFILES, profileDb, restoredProfile, type Profile } from "./profiles";
import type { HisaabDB } from "./db";
import type { CategoryId, Worker } from "./types";

const TABLES = ["households", "entries", "payments", "services", "ledger"] as const;
type TableName = (typeof TABLES)[number];
type Row = Record<string, unknown> & { id: string };

export type ProfileCopy = { profile: { id: string; name: string; category: CategoryId | null; color: number }; worker: Worker | null } & Record<TableName, Row[]>;
export interface CloudBackup { app: "mera-hisaab"; version: 1; at: string; profiles: ProfileCopy[] }

export type BackupFail =
  | "signed_out" | "demo" | "other_owner" | "empty" | "newer" | "none" | "not_set_up" | "too_big" | "offline" | "server";
export type BackupResult = { ok: true; at: string } | { ok: false; reason: BackupFail; at?: string };
export type RestoreResult = { ok: true; added: number; skipped: number } | { ok: false; reason: BackupFail };

/** Which account this phone last backed up to or restored from, and which backup that was. */
const MARK = "cloud_backup";
/** The same key the earlier automatic copy used: a diary of one account is never mixed into another's. */
const OWNER = "cloud_owner";

const mainDb = (): HisaabDB => profileDb(listProfiles().find((p) => p.id === "main"));
const meta = async <T>(d: HisaabDB, key: string): Promise<T | null> => ((await d.meta.get(key))?.value as T) ?? null;
const table = (d: HisaabDB, name: TableName) => d.table(name) as unknown as Table<Row, string>;
const isDemo = (r: Row) => String(r.id).startsWith("demo-") || r.demo === true;

/** Why this phone may not send or bring back right now, or null. */
async function blocked(): Promise<BackupFail | null> {
  const s = getSession();
  if (!s) return "signed_out";
  if (getMode() === "demo") return "demo";
  const owner = await meta<string>(mainDb(), OWNER);
  return owner && owner !== s.user_id ? "other_owner" : null;
}

const failed = (e: unknown): BackupFail =>
  (typeof navigator !== "undefined" && navigator.onLine === false) || e instanceof TypeError ? "offline" : "server";

async function serverFail(res: Response): Promise<BackupFail> {
  if (res.status === 404) return "not_set_up"; // the backups table has not been created yet
  if (res.status === 413) return "too_big";
  return (await res.text().catch(() => "")).includes("23514") ? "too_big" : "server"; // 23514: the size limit
}

/** Every profile's diary as it is on this phone. Profiles never set up are left out. */
export async function buildBackup(at = new Date().toISOString()): Promise<CloudBackup> {
  const profiles: ProfileCopy[] = [];
  for (const p of listProfiles()) {
    const d = profileDb(p);
    const rows = {} as Record<TableName, Row[]>;
    for (const t of TABLES) rows[t] = (await table(d, t).toArray()).filter((r) => !isDemo(r));
    const worker = await meta<Worker>(d, "worker");
    if (!worker && TABLES.every((t) => !rows[t].length)) continue;
    profiles.push({ profile: { id: p.id, name: p.name, category: p.category, color: p.color }, worker, ...rows });
  }
  return { app: "mera-hisaab", version: 1, at, profiles };
}

const hasRecords = (b: CloudBackup) => b.profiles.some((p) => TABLES.some((t) => p[t].length));

/** When the backup in her account was made (null: there is none). */
async function remoteAt(): Promise<{ at: string | null } | { fail: BackupFail }> {
  const res = await rest("backups?select=at:data->>at&limit=1");
  if (!res.ok) return { fail: await serverFail(res) };
  return { at: ((await res.json()) as { at: string }[])[0]?.at ?? null };
}

/**
 * Sends every profile's diary, replacing the backup in her account. A backup this phone has never seen (made on
 * another phone, or before a reinstall) is not replaced unless she says so (replace): "newer".
 */
export async function backupNow(replace = false): Promise<BackupResult> {
  const no = await blocked();
  if (no) return { ok: false, reason: no };
  const user = getSession()!.user_id;
  try {
    const copy = await buildBackup();
    if (!hasRecords(copy)) return { ok: false, reason: "empty" }; // an empty phone never wipes a good backup
    const there = await remoteAt();
    if ("fail" in there) return { ok: false, reason: there.fail };
    if (there.at && !replace) {
      const mark = await meta<{ user: string; at: string }>(mainDb(), MARK);
      if (mark?.user !== user || mark.at !== there.at) return { ok: false, reason: "newer", at: there.at };
    }
    const res = await rest("backups?on_conflict=user_id", {
      method: "POST",
      headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify([{ user_id: user, data: copy }]),
    });
    if (!res.ok) return { ok: false, reason: await serverFail(res) };
    await mainDb().meta.put({ key: MARK, value: { user, at: copy.at } });
    await mainDb().meta.put({ key: OWNER, value: user });
    return { ok: true, at: copy.at };
  } catch (e) {
    return { ok: false, reason: failed(e) };
  }
}

/** When this phone last backed up or restored with this account. */
export async function lastBackupAt(): Promise<string | null> {
  const s = getSession();
  if (!s) return null;
  const mark = await meta<{ user: string; at: string }>(mainDb(), MARK);
  return mark?.user === s.user_id ? mark.at : null;
}

// ---------------------------------------------------------------- restore

/** The copy the earlier automatic upload left (public.records): the first profile only. Read, never written. */
async function oldCopy(): Promise<CloudBackup | null> {
  const main: ProfileCopy = { profile: { id: "main", name: "", category: null, color: 0 }, worker: null, households: [], entries: [], payments: [], services: [], ledger: [] };
  const into: Record<string, TableName> = { household: "households", entry: "entries", payment: "payments", service: "services", ledger: "ledger" };
  let rev = 0, found = false;
  for (let page = 0; page < 200; page++) {
    const res = await rest(`records?select=kind,id,data,deleted,rev&rev=gt.${rev}&order=rev.asc&limit=500`);
    if (!res.ok) throw new Error(`records ${res.status}`);
    const rows = (await res.json()) as { kind: string; id: string; data: Record<string, unknown> | null; deleted: boolean; rev: number }[];
    for (const r of rows) {
      rev = Math.max(rev, Number(r.rev) || 0);
      if (r.deleted || !r.data) continue;
      found = true;
      if (r.kind === "worker") main.worker = r.data as unknown as Worker;
      else if (into[r.kind]) main[into[r.kind]].push({ ...r.data, id: r.id });
    }
    if (rows.length < 500) break;
  }
  return found ? { app: "mera-hisaab", version: 1, at: "", profiles: [main] } : null;
}

/** Is there anything to restore? at: when it was made ("" for the earlier automatic copy). Reads only. */
export async function findBackup(): Promise<{ at: string } | null> {
  if (!getSession()) return null;
  try {
    const there = await remoteAt();
    if (!("fail" in there) && there.at) return { at: there.at };
    return (await oldCopy()) ? { at: "" } : null;
  } catch {
    return null;
  }
}

/** The profile on this phone that a backed-up one goes into (made if needed), or null when there is no room. */
async function targetFor(copy: ProfileCopy): Promise<Profile | null> {
  const kind = categoriesOf(copy.worker ?? { categories: copy.profile.category ? [copy.profile.category] : [] })[0];
  let id = copy.profile.id;
  if (id === "main") {
    const main = listProfiles().find((p) => p.id === "main")!;
    const worker = await meta<Worker>(profileDb(main), "worker");
    // The first profile here holds another kind of work: two kinds never mix, so it comes back as its own profile.
    if (!worker || !kind || categoriesOf(worker)[0] === kind) return main;
    id = "pmain";
  }
  const have = listProfiles().find((p) => p.id === id);
  if (have) return have;
  if (listProfiles().length >= MAX_PROFILES) return null;
  return restoredProfile({ ...copy.profile, id, category: kind ?? null });
}

async function addMissing(d: HisaabDB, copy: ProfileCopy): Promise<number> {
  return d.transaction("rw", [...TABLES.map((t) => table(d, t)), d.meta], async () => {
    let added = 0;
    for (const t of TABLES) {
      const rows = (copy[t] ?? []).filter((r) => r && typeof r.id === "string");
      const have = await table(d, t).bulkGet(rows.map((r) => r.id));
      const missing = rows.filter((_, i) => !have[i]);
      await table(d, t).bulkAdd(missing);
      added += missing.length;
    }
    if (copy.worker && !(await d.meta.get("worker"))) await d.meta.put({ key: "worker", value: copy.worker });
    return added;
  });
}

/** Brings her backup onto this phone, adding only what is not already here. */
export async function restoreNow(): Promise<RestoreResult> {
  const no = await blocked();
  if (no) return { ok: false, reason: no };
  const user = getSession()!.user_id;
  try {
    const res = await rest("backups?select=data&limit=1");
    if (!res.ok && res.status !== 404) return { ok: false, reason: await serverFail(res) };
    const row = res.ok ? ((await res.json()) as { data: CloudBackup }[])[0] : undefined;
    const copy = row?.data ?? (await oldCopy());
    if (!copy) return { ok: false, reason: res.status === 404 ? "not_set_up" : "none" };
    if (copy.app !== "mera-hisaab" || copy.version !== 1 || !Array.isArray(copy.profiles)) return { ok: false, reason: "server" };
    let added = 0, skipped = 0;
    for (const p of copy.profiles) {
      const target = await targetFor(p);
      if (!target) { skipped++; continue; }
      added += await addMissing(profileDb(target), p);
    }
    // With a profile left behind, the next backup still asks before replacing the one that holds it.
    if (copy.at && !skipped) await mainDb().meta.put({ key: MARK, value: { user, at: copy.at } });
    await mainDb().meta.put({ key: OWNER, value: user });
    return { ok: true, added, skipped };
  } catch (e) {
    return { ok: false, reason: failed(e) };
  }
}
