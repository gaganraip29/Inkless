// Phone-first sync with the cloud copy (one Postgres table, public.records, one row per diary record).
//
//   pull  rows changed on the server since the last pull (by her other phone), newest revision last
//   push  rows changed on this phone since they were last synced, and deletions as tombstones
//
// "Changed" is decided by a fingerprint of each row kept at the last sync (the shadow), so nothing has to
// hook into every save. When a row changed on BOTH sides since the last sync, this phone's version wins
// (it is pushed right after): one person usually keeps one diary on one phone.
// Demo records never leave the phone, and nothing syncs while the demo diary is open.
import { db, getMeta, getWorker, saveWorker, setMeta } from "./db";
import { getMode } from "./demo";
import { isMainProfile } from "./profiles";
import { getSession, rest } from "./cloud";
import type { Worker } from "./types";

export type Kind = "worker" | "household" | "entry" | "payment" | "service" | "ledger";
const TABLES: [Exclude<Kind, "worker">, "households" | "entries" | "payments" | "services" | "ledger"][] = [
  ["household", "households"], ["entry", "entries"], ["payment", "payments"], ["service", "services"], ["ledger", "ledger"],
];

interface SyncState {
  user: string;
  last_rev: number;
  shadow: Record<string, string>; // "kind:id" -> fingerprint at the last sync
  at: string | null; // ISO time of the last successful sync
}
const STATE = "sync_state";

export interface RemoteRow {
  kind: Kind;
  id: string;
  data: Record<string, unknown> | null;
  deleted: boolean;
  rev: number;
}

export type SyncResult =
  | { ok: true; pulled: number; pushed: number; at: string }
  | { ok: false; reason: "signed_out" | "demo" | "profile" | "other_owner" | "offline" | "server"; detail?: string };

// ---------------------------------------------------------------- fingerprints

/** JSON with sorted keys: Postgres jsonb does not keep key order, the fingerprint must not depend on it. */
export function stable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(stable).join(",")}]`;
  if (v && typeof v === "object") {
    return `{${Object.keys(v as object).filter((k) => (v as Record<string, unknown>)[k] !== undefined).sort()
      .map((k) => `${JSON.stringify(k)}:${stable((v as Record<string, unknown>)[k])}`).join(",")}}`;
  }
  return JSON.stringify(v ?? null);
}
/** cyrb53: a fast 53-bit string hash (not for security, only "did this row change?"). */
export function fingerprint(v: unknown): string {
  const s = stable(v);
  let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

const isDemo = (id: string, row: Record<string, unknown>) => id.startsWith("demo-") || row.demo === true;

// ---------------------------------------------------------------- local rows

/** Every syncable record on this phone, by "kind:id". */
export async function localRows(): Promise<Map<string, { kind: Kind; id: string; data: Record<string, unknown> }>> {
  const out = new Map<string, { kind: Kind; id: string; data: Record<string, unknown> }>();
  for (const [kind, table] of TABLES) {
    const rows = (await db.table(table).toArray()) as Record<string, unknown>[];
    for (const r of rows) {
      const id = String(r.id ?? "");
      if (!id || isDemo(id, r)) continue;
      out.set(`${kind}:${id}`, { kind, id, data: r });
    }
  }
  const w = await getWorker();
  if (w) out.set("worker:me", { kind: "worker", id: "me", data: w as unknown as Record<string, unknown> });
  return out;
}

async function readState(user: string): Promise<SyncState> {
  const s = await getMeta<SyncState | null>(STATE, null);
  return s && s.user === user ? s : { user, last_rev: 0, shadow: {}, at: null };
}

/** Which account this phone's diary belongs to (set at its first sync). */
export const ownerOf = () => getMeta<string | null>("cloud_owner", null);

/** Does this phone hold any records of its own (not demo)? */
export async function hasLocalDiary(): Promise<boolean> {
  for (const [, table] of TABLES) {
    const rows = (await db.table(table).toArray()) as Record<string, unknown>[];
    if (rows.some((r) => !isDemo(String(r.id ?? ""), r))) return true;
  }
  return false;
}

// ---------------------------------------------------------------- apply what the server sent

/** Writes pulled rows into the phone's diary. A row changed on this phone since the last sync is kept (pushed next). */
export async function applyRemote(rows: RemoteRow[], state: SyncState): Promise<number> {
  let applied = 0;
  for (const r of rows) {
    const key = `${r.kind}:${r.id}`;
    if (r.kind === "worker") {
      const local = await getWorker();
      const dirty = local && state.shadow[key] && fingerprint(local) !== state.shadow[key];
      if (!dirty && !r.deleted && r.data) {
        await saveWorker(r.data as unknown as Worker);
        state.shadow[key] = fingerprint(r.data);
        applied++;
      }
      continue;
    }
    const table = TABLES.find(([k]) => k === r.kind)?.[1];
    if (!table) continue;
    const local = (await db.table(table).get(r.id)) as Record<string, unknown> | undefined;
    const dirty = !!local && !!state.shadow[key] && fingerprint(local) !== state.shadow[key];
    const unsyncedNew = !!local && !state.shadow[key] && !r.deleted && r.data && fingerprint(local) !== fingerprint(r.data);
    if (dirty || unsyncedNew) continue; // this phone's edit wins; it is pushed after the pull
    if (r.deleted || !r.data) {
      if (local) await db.table(table).delete(r.id);
      delete state.shadow[key];
    } else {
      await db.table(table).put({ ...r.data, id: r.id });
      state.shadow[key] = fingerprint({ ...r.data, id: r.id });
    }
    applied++;
  }
  return applied;
}

/** What to send: rows whose fingerprint changed, and tombstones for rows deleted on this phone. */
export function changes(local: Map<string, { kind: Kind; id: string; data: Record<string, unknown> }>, shadow: Record<string, string>) {
  const up: { key: string; kind: Kind; id: string; data: Record<string, unknown> | null; deleted: boolean; fp: string | null }[] = [];
  for (const [key, row] of local) {
    const fp = fingerprint(row.data);
    if (shadow[key] !== fp) up.push({ key, kind: row.kind, id: row.id, data: row.data, deleted: false, fp });
  }
  for (const key of Object.keys(shadow)) {
    if (local.has(key)) continue;
    const i = key.indexOf(":");
    up.push({ key, kind: key.slice(0, i) as Kind, id: key.slice(i + 1), data: null, deleted: true, fp: null });
  }
  return up;
}

// ---------------------------------------------------------------- one sync

let running: Promise<SyncResult> | null = null;

/** Pull, then push. Safe to call often: one run at a time. */
export function syncNow(): Promise<SyncResult> {
  running ??= run().finally(() => { running = null; });
  return running;
}

async function run(): Promise<SyncResult> {
  const s = getSession();
  if (!s) return { ok: false, reason: "signed_out" };
  if (getMode() === "demo") return { ok: false, reason: "demo" };
  // Only the first profile is copied online: the account keeps one diary, and two profiles never mix there.
  if (!isMainProfile()) return { ok: false, reason: "profile" };
  // A diary already synced to a different account is never mixed into this one.
  const owner = await ownerOf();
  if (owner && owner !== s.user_id) return { ok: false, reason: "other_owner" };
  const state = await readState(s.user_id);
  let pulled = 0, pushed = 0;
  try {
    // pull
    for (let page = 0; page < 200; page++) {
      const res = await rest(`records?select=kind,id,data,deleted,rev&rev=gt.${state.last_rev}&order=rev.asc&limit=500`);
      if (!res.ok) return { ok: false, reason: "server", detail: `pull ${res.status}` };
      const rows = (await res.json()) as RemoteRow[];
      if (!rows.length) break;
      pulled += await applyRemote(rows, state);
      state.last_rev = Math.max(state.last_rev, ...rows.map((r) => Number(r.rev) || 0));
      await setMeta(STATE, state);
      if (rows.length < 500) break;
    }
    // push
    const up = changes(await localRows(), state.shadow);
    const now = new Date().toISOString();
    for (let i = 0; i < up.length; i += 200) {
      const batch = up.slice(i, i + 200);
      const res = await rest("records?on_conflict=user_id,kind,id", {
        method: "POST",
        headers: { "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
        body: JSON.stringify(batch.map((u) => ({ user_id: s.user_id, kind: u.kind, id: u.id, data: u.data, deleted: u.deleted, client_at: now }))),
      });
      if (!res.ok) return { ok: false, reason: "server", detail: `push ${res.status}` };
      for (const u of batch) {
        if (u.deleted) delete state.shadow[u.key];
        else state.shadow[u.key] = u.fp!;
      }
      pushed += batch.length;
      await setMeta(STATE, state);
    }
  } catch (e) {
    const offline = typeof navigator !== "undefined" && navigator.onLine === false;
    return { ok: false, reason: offline || e instanceof TypeError ? "offline" : "server", detail: String(e) };
  }
  if (!owner) await setMeta("cloud_owner", s.user_id);
  state.at = new Date().toISOString();
  await setMeta(STATE, state);
  return { ok: true, pulled, pushed, at: state.at };
}

/** When the last sync finished (for "Saved to cloud 2 min ago"). */
export async function lastSyncAt(): Promise<string | null> {
  const s = getSession();
  return s ? (await readState(s.user_id)).at : null;
}

/** After log-out: forget sync progress (the diary stays; logging in again re-checks every row). */
export async function forgetSync(): Promise<void> {
  await setMeta(STATE, null);
}

/** Every minute while the app is open and online, when it comes back online, and when it is put away. */
export function startAutoSync(onDone?: (r: SyncResult) => void): () => void {
  const go = () => { if (getSession() && navigator.onLine !== false) void syncNow().then((r) => onDone?.(r)); };
  const timer = setInterval(go, 60_000);
  const hidden = () => { if (document.visibilityState === "hidden") go(); };
  window.addEventListener("online", go);
  document.addEventListener("visibilitychange", hidden);
  go();
  return () => { clearInterval(timer); window.removeEventListener("online", go); document.removeEventListener("visibilitychange", hidden); };
}
