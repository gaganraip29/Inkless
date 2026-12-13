// FR-14 on-device storage: IndexedDB through Dexie. No server, no account.
// An entry is written the moment it is confirmed, so closing the tab loses nothing.
import { clearVoiceCache } from "./voicecache";
import { completeRow, type ServiceJob, type ServiceBatch } from "./services";
import Dexie, { type Table } from "dexie";
import { isLang, isScreenLang } from "./langs";
import { FROM_START, type Entry, type EntryVersion, type Household, type LedgerEntry, type PayTerms, type PaymentVersion, type SalaryPayment, type ScreenLang, type Worker } from "./types";
import { demoEntries, demoHouseholds } from "./seed";
import { baseTerms, withTerms } from "./payday";

interface Meta {
  key: string;
  value: unknown;
}

/**
 * The audit trail, append-only: every save and every undo, never edited or removed. An undo is a new "undo" event
 * that names the save it reverses (and keeps a copy of what was undone), so the history of the diary can always
 * be read back in order. `utterance_id` points at the sentence (and her voice, when kept) that made it.
 */
export interface DiaryEvent {
  seq?: number;
  at: string;
  kind: "save" | "undo";
  table: "entries" | "payments" | "services" | "ledger" | "households";
  record_id: string;
  /** Signed whole rupees: money to her or owed to her is +, money from her or owed by her is -. */
  amount: number;
  party: string;
  reverses?: number;
  utterance_id?: string | null;
  snapshot?: unknown;
}

/** One thing she said: her words (and voice, when kept), what the model proposed, the checks and the decision. */
export interface Utterance {
  id: string;
  at: string;
  lang: string;
  text: string;
  text_en?: string | null;
  engine: string;
  audio?: Blob | null;
  parse?: unknown;
  checks?: unknown;
  decision: string;
  latency_ms?: number | null;
}

export class HisaabDB extends Dexie {
  households!: Table<Household, string>;
  entries!: Table<Entry, string>;
  services!: Table<ServiceJob, string>;
  payments!: Table<SalaryPayment, string>;
  ledger!: Table<LedgerEntry, string>;
  meta!: Table<Meta, string>;
  events!: Table<DiaryEvent, number>;
  utterances!: Table<Utterance, string>;
  constructor(name = "mera-hisaab") {
    super(name);
    this.version(1).stores({
      households: "id, display_name",
      entries: "id, household_id, date, type, confirmed, [household_id+date]",
      meta: "key",
    });
    // v2: salary payments; dated pay terms on each household. The `confirmed` index is dropped:
    // booleans are not valid IndexedDB keys, so that index never held any rows.
    //
    // Migration assumption: v1 kept no history of pay agreements. Each household's CURRENT terms are
    // recorded as applying "from the start", so every past month shows exactly what the worker saw
    // before the update. No historical rates or payments are invented.
    this.version(2)
      .stores({
        households: "id, display_name",
        entries: "id, household_id, date, type, [household_id+date]",
        payments: "id, household_id, pay_month, [household_id+pay_month]",
        meta: "key",
      })
      .upgrade((tx) =>
        tx.table("households").toCollection().modify((h: Household) => {
          if (!h.terms?.length) h.terms = [baseTerms(h)];
        }),
      );
    this.version(3).stores({ services: "id, date, name" });
    // v4: money going out (obligations and payments made). Existing records are untouched; every older
    // household reads as role "employer" because a missing role means employer.
    this.version(4).stores({ ledger: "id, party_id, date, kind" });
    // v5: the append-only audit trail (saves and undos) and her sentences with their checks (voice receipts).
    // Nothing existing changes.
    this.version(5).stores({ events: "++seq, at, record_id, kind", utterances: "id, at" });
  }
}

export let db = new HisaabDB();

/** Tests only: point the app at a fresh database. */
export function _useDb(next: HisaabDB) {
  db = next;
}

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

/** First run: the worker picks her spoken and screen languages. No households are added for her. */
export async function firstRun(language: ScreenLang, screen: ScreenLang, name = "", more: Pick<Worker, "categories" | "ui_choice"> = {}): Promise<Worker> {
  const w: Worker = { id: uid("w"), name, language, screen_language: screen, created_at: new Date().toISOString() };
  if (more.categories?.length) w.categories = more.categories;
  if (more.ui_choice && more.ui_choice !== screen) w.ui_choice = more.ui_choice;
  await db.meta.put({ key: "worker", value: w });
  return w;
}

export function newHousehold(display_name: string, monthly_pay: number, extra: Partial<Household> = {}): Household {
  const now = new Date().toISOString();
  const base = display_name.replace(/\s+(ji|जी)$/i, "").trim();
  // "Mehta House" is also found as "Mehta ji" / "Mehta": the first word is kept as a spelling.
  const first = base.split(/\s+/)[0];
  const aliases = base ? [...new Set([base.toLowerCase(), ...(first && first !== base && first.length > 2 ? [first.toLowerCase()] : [])])] : [];
  const h: Household = {
    id: uid("h"), display_name, aliases, monthly_pay: Math.max(0, Math.round(monthly_pay)),
    agreed_tasks: ["jhaadu", "bartan"], allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: false,
    employer_language: "hi", created_at: now, ...extra,
  };
  return { ...h, terms: h.terms ?? [{ ...baseTerms(h), from_month: FROM_START, set_at: now }] };
}

// ---------------------------------------------------------------- demo data (kept apart from real records)

export const DEMO_PREFIX = "demo-";

/** "Try a demo": three sample households (flagged demo) with a sample month. Never touches real records. */
export async function tryDemo(): Promise<number> {
  const map = (id: string) => `${DEMO_PREFIX}${id}`;
  const hs = demoHouseholds().map((h) => ({ ...h, id: map(h.id), demo: true, terms: [baseTerms(h)] }));
  const es = demoEntries(new Date()).map((e) => ({ ...e, id: `${DEMO_PREFIX}${e.id}`, household_id: map(e.household_id) }));
  await db.transaction("rw", db.households, db.entries, async () => {
    await db.households.bulkPut(hs);
    await db.entries.bulkPut(es);
  });
  return hs.length;
}

/** Removes demo households and everything recorded against them. Real households are untouched. */
export async function removeDemo(): Promise<void> {
  await db.transaction("rw", db.households, db.entries, db.payments, async () => {
    const ids = (await db.households.toArray()).filter((h) => h.demo).map((h) => h.id);
    if (!ids.length) return;
    await db.entries.where("household_id").anyOf(ids).delete();
    await db.payments.where("household_id").anyOf(ids).delete();
    await db.households.bulkDelete(ids);
  });
}

// ---------------------------------------------------------------- entries

export async function addEntries(es: Entry[]): Promise<void> {
  await db.entries.bulkPut(es);
}

/**
 * Saves the entries of ONE confirmed draft. Ids are derived from the draft id, so a repeated save
 * (double tap, voice "haan" racing a button tap, a retry after an error) rewrites the same rows
 * instead of adding new ones. Either all rows are written or none are.
 */
export async function saveDraftEntries(es: Entry[]): Promise<void> {
  await db.transaction("rw", db.entries, async () => {
    for (const e of es) {
      const prev = await db.entries.get(e.id);
      // Already saved and later edited by hand? Keep her edit.
      if (prev && prev.history?.length) continue;
      await db.entries.put(prev ? { ...e, created_at: prev.created_at } : e);
    }
  });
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

/** Entries dated from..to (inclusive, YYYY-MM-DD) through the date index - no full-history scan. */
export function entriesBetween(from: string, to: string): Promise<Entry[]> {
  return db.entries.where("date").between(from, to, true, true).toArray();
}

export function monthRange(month: string): [string, string] {
  return [`${month}-01`, `${month}-31`];
}

export function entriesForMonth(month: string): Promise<Entry[]> {
  const [a, b] = monthRange(month);
  return entriesBetween(a, b);
}

/** One household's entries for a month, through the [household_id+date] index. */
export function householdMonthEntries(householdId: string, month: string): Promise<Entry[]> {
  const [a, b] = monthRange(month);
  return db.entries.where("[household_id+date]").between([householdId, a], [householdId, b], true, true).toArray();
}

// ---------------------------------------------------------------- salary payments

export function paymentsForMonth(month: string): Promise<SalaryPayment[]> {
  return db.payments.where("pay_month").equals(month).toArray();
}

export function householdMonthPayments(householdId: string, month: string): Promise<SalaryPayment[]> {
  return db.payments.where("[household_id+pay_month]").equals([householdId, month]).toArray();
}

export async function addPayment(p: Omit<SalaryPayment, "id" | "created_at"> & { id?: string }): Promise<SalaryPayment> {
  const rec: SalaryPayment = { ...p, id: p.id ?? uid("p"), amount: Math.max(0, Math.round(p.amount)), created_at: new Date().toISOString() };
  await db.payments.put(rec);
  return rec;
}

export async function editPayment(id: string, patch: Partial<Pick<SalaryPayment, "amount" | "date" | "pay_month" | "note">>, note: string): Promise<void> {
  await db.transaction("rw", db.payments, async () => {
    const p = await db.payments.get(id);
    if (!p) return;
    const v: PaymentVersion = { at: new Date().toISOString(), amount: p.amount, date: p.date, pay_month: p.pay_month, note };
    const amount = patch.amount != null ? Math.max(0, Math.round(patch.amount)) : p.amount;
    await db.payments.put({ ...p, ...patch, amount, history: [...(p.history ?? []), v] });
  });
}

export async function deletePayment(id: string): Promise<void> {
  await editPayment(id, {}, "deleted");
  await db.payments.update(id, { deleted: true });
}

export async function restorePayment(id: string): Promise<void> {
  await db.payments.update(id, { deleted: false });
}

// ---------------------------------------------------------------- pay terms

/** New pay terms from `fromMonth` on. Earlier months keep their own terms and settled figures. */
export async function setHouseholdTerms(id: string, next: Omit<PayTerms, "from_month" | "set_at">, fromMonth: string): Promise<void> {
  await db.transaction("rw", db.households, async () => {
    const h = await db.households.get(id);
    if (!h) return;
    await db.households.put(withTerms(h, next, fromMonth));
  });
}

// ---------------------------------------------------------------- meta

export async function getMeta<T>(key: string, fallback: T): Promise<T> {
  return ((await db.meta.get(key))?.value as T) ?? fallback;
}

export async function setMeta(key: string, value: unknown): Promise<void> {
  await db.meta.put({ key, value });
}

// ---------------------------------------------------------------- money going out (v4)

export interface LedgerDraftSave {
  id: string; // stable draft id: saving twice writes the same row
  kind: LedgerEntry["kind"];
  party_id: string | null;
  new_party_name: string | null; // a person not saved yet; created in the same transaction
  amount: number;
  date: string;
  label: string;
  settles: string | null;
  raw_text: string;
  language: ScreenLang;
  source: LedgerEntry["source"];
  note?: string;
  /** An expense name in English, when the AI gave one. */
  label_en?: string;
  /** Outside Personal expenses a spending heading is not listed among her people. */
  no_person?: boolean;
}

/** Saves one confirmed draft exactly once (and the new person it names, if any) in one transaction. */
export async function saveLedgerDraft(d: LedgerDraftSave): Promise<LedgerEntry> {
  if (!(d.amount > 0) || !Number.isSafeInteger(d.amount) || !/^\d{4}-\d{2}-\d{2}$/.test(d.date)) throw new Error("incomplete");
  return db.transaction("rw", db.ledger, db.households, async () => {
    const prev = await db.ledger.get(d.id);
    if (prev) return prev;
    let party = d.party_id;
    if (!party) {
      const name = (d.new_party_name ?? "").trim();
      if (!name) throw new Error("no party");
      party = `p-${d.id}`;
      if (!(await db.households.get(party))) await db.households.put(newHousehold(name, 0, { id: party, role: "person", agreed_tasks: [], terms: [] }));
    } else if (party.startsWith("spend-") && !d.no_person && !(await db.households.get(party))) {
      // A spending head (Rent, Ration…) used for the first time: kept as a person she pays, like saveSpend.
      await db.households.put(newHousehold((d.new_party_name ?? "").trim() || party.slice(6), 0, { id: party, role: "person", agreed_tasks: [], terms: [] }));
    }
    if (d.settles) {
      const o = await db.ledger.get(d.settles);
      if (!o || o.kind !== "obligation" || o.party_id !== party) throw new Error("bad settle target");
    }
    const row: LedgerEntry = {
      id: d.id, party_id: party, kind: d.kind, amount: d.amount, date: d.date, label: d.label, ...(d.label_en ? { label_en: d.label_en } : {}), note: d.note ?? "", settles: d.kind === "payment_out" ? d.settles : null,
      raw_text: d.raw_text, language: d.language, created_at: new Date().toISOString(), source: d.source,
    };
    await db.ledger.add(row);
    return row;
  });
}

export async function editLedger(id: string, patch: Partial<Pick<LedgerEntry, "amount" | "date" | "settles" | "note">>, note: string): Promise<void> {
  await db.transaction("rw", db.ledger, async () => {
    const r = await db.ledger.get(id);
    if (!r) return;
    const v = { at: new Date().toISOString(), amount: r.amount, date: r.date, settles: r.settles, note };
    const amount = patch.amount != null ? Math.max(0, Math.round(patch.amount)) : r.amount;
    await db.ledger.put({ ...r, ...patch, amount, history: [...(r.history ?? []), v] });
  });
}

export async function deleteLedger(id: string): Promise<void> {
  await editLedger(id, {}, "deleted");
  await db.ledger.update(id, { deleted: true });
}

export async function restoreLedger(id: string): Promise<void> {
  await db.ledger.update(id, { deleted: false });
}

/** Personal expenses: one tap on a head (Ration, Rent…) and an amount. Each head is kept as a person she
 *  pays, so the money-out maths, the records list and backups all work unchanged. */
export async function saveSpend(head: string, name: string, amount: number, date: string, language: ScreenLang): Promise<LedgerEntry> {
  if (!(amount > 0) || !Number.isSafeInteger(amount) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error("incomplete");
  const party = `spend-${head}`;
  return db.transaction("rw", db.ledger, db.households, async () => {
    if (!(await db.households.get(party))) await db.households.put(newHousehold(name, 0, { id: party, role: "person", agreed_tasks: [], terms: [] }));
    const row: LedgerEntry = {
      id: uid("l"), party_id: party, kind: "payment_out", amount, date, label: "spend", note: "", settles: null,
      raw_text: "(tap)", language, created_at: new Date().toISOString(), source: "manual",
    };
    await db.ledger.add(row);
    return row;
  });
}

/** A salary payment from a voice "hisaab barabar" draft; the id comes from the draft so it saves once. */
export async function saveSalaryOnce(p: Omit<SalaryPayment, "created_at">): Promise<void> {
  await db.transaction("rw", db.payments, async () => {
    if (await db.payments.get(p.id)) return;
    await db.payments.add({ ...p, amount: Math.max(0, Math.round(p.amount)), created_at: new Date().toISOString() });
  });
}

/** Removes one person and everything written under them, for good (the screen asks her first). */
export async function deletePerson(id: string): Promise<void> {
  await db.transaction("rw", db.households, db.entries, db.payments, db.ledger, async () => {
    await db.entries.where("household_id").equals(id).delete();
    await db.payments.where("household_id").equals(id).delete();
    await db.ledger.where("party_id").equals(id).delete();
    await db.households.delete(id);
  });
}

// ---------------------------------------------------------------- backup: export / restore

export async function saveServiceBatch(batch: ServiceBatch): Promise<void> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(batch.date) || !batch.rows.length || !batch.rows.every(completeRow)) throw new Error("Incomplete job");
  await db.transaction("rw", db.services, async () => {
    const at = batch.credit ? new Date().toISOString() : undefined;
    const rows = batch.rows.map((row, i) => ({ ...row, id: batch.id + "/" + i, date: batch.date, raw: batch.raw, ...(at ? { at } : {}), ...(i === 0 && batch.items?.length && row.charged ? { items: batch.items } : {}) }));
    if (await db.services.get(rows[0].id)) return; // an earlier attempt committed the whole transaction
    await db.services.bulkAdd(rows);
  });
}

export const BACKUP_VERSION = 4;

/** Everything she recorded. Provider keys (meta "keys") are never included. */
export async function exportAll(): Promise<string> {
  const [worker, households, entries, payments, services, ledger] = await Promise.all([getWorker(), db.households.toArray(), db.entries.toArray(), db.payments.toArray(), db.services.toArray(), db.ledger.toArray()]);
  return JSON.stringify({ app: "mera-hisaab", version: BACKUP_VERSION, exported_at: new Date().toISOString(), worker, households, entries, payments, services, ledger }, null, 2);
}

export interface Backup {
  version: number;
  exported_at: string | null;
  worker: Worker | null;
  households: Household[];
  entries: Entry[];
  payments: SalaryPayment[];
  services: ServiceJob[];
  ledger: LedgerEntry[];
}

export type BackupCheck = { ok: true; backup: Backup } | { ok: false; error: string };

const isStr = (v: unknown): v is string => typeof v === "string";
const isNum = (v: unknown): v is number => typeof v === "number" && Number.isFinite(v);
const isDate = (v: unknown) => isStr(v) && /^\d{4}-\d{2}-\d{2}$/.test(v);
const isMonth = (v: unknown) => isStr(v) && /^\d{4}-\d{2}$/.test(v);
const TYPES = new Set(["work", "leave", "advance", "extra"]);

/** Validates format and version before anything is written. Returns a clean copy, or the first problem. */
export function parseBackup(text: string): BackupCheck {
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "not-json" };
  }
  if (!raw || typeof raw !== "object" || raw.app !== "mera-hisaab") return { ok: false, error: "not-mera-hisaab" };
  const version = raw.version;
  if (!isNum(version) || version < 1 || version > BACKUP_VERSION) return { ok: false, error: "version" };
  const hs = raw.households, es = raw.entries, ps = raw.payments ?? [];
  if (!Array.isArray(hs) || !Array.isArray(es) || !Array.isArray(ps)) return { ok: false, error: "shape" };

  const households: Household[] = [];
  for (const h of hs as Record<string, unknown>[]) {
    if (!h || !isStr(h.id) || !isStr(h.display_name) || !isNum(h.monthly_pay)) return { ok: false, error: "household" };
    const rec: Household = {
      id: h.id, display_name: h.display_name, aliases: Array.isArray(h.aliases) ? h.aliases.filter(isStr) : [],
      monthly_pay: Math.round(h.monthly_pay), agreed_tasks: Array.isArray(h.agreed_tasks) ? h.agreed_tasks.filter(isStr) : [],
      allowed_leave_days: isNum(h.allowed_leave_days) ? h.allowed_leave_days : 2,
      working_days_per_month: isNum(h.working_days_per_month) && h.working_days_per_month > 0 ? h.working_days_per_month : 30,
      deduct_leave: h.deduct_leave === true,
      employer_language: isScreenLang(h.employer_language) ? h.employer_language : "hi",
      created_at: isStr(h.created_at) ? h.created_at : new Date().toISOString(),
      demo: h.demo === true ? true : undefined,
      role: h.role === "person" ? "person" : undefined,
    };
    const terms = Array.isArray(h.terms)
      ? (h.terms as Record<string, unknown>[]).filter((t) => t && (isMonth(t.from_month) || t.from_month === FROM_START) && isNum(t.monthly_pay))
      : [];
    rec.terms = rec.role === "person" ? [] : terms.length
      ? terms.map((t) => ({
          from_month: t.from_month as string, monthly_pay: Math.round(t.monthly_pay as number),
          allowed_leave_days: isNum(t.allowed_leave_days) ? t.allowed_leave_days : rec.allowed_leave_days,
          working_days_per_month: isNum(t.working_days_per_month) && t.working_days_per_month > 0 ? t.working_days_per_month : rec.working_days_per_month,
          deduct_leave: t.deduct_leave === true, set_at: isStr(t.set_at) ? t.set_at : rec.created_at,
        }))
      : [baseTerms(rec)]; // a v1 backup: same migration assumption as the database upgrade
    households.push(rec);
  }
  const entries: Entry[] = [];
  for (const e of es as Record<string, unknown>[]) {
    if (!e || !isStr(e.id) || !isStr(e.household_id) || !isDate(e.date) || !TYPES.has(e.type as string) || !isNum(e.amount) || e.amount < 0) {
      return { ok: false, error: "entry" };
    }
    entries.push({
      id: e.id, household_id: e.household_id, date: e.date as string, type: e.type as Entry["type"],
      tasks: Array.isArray(e.tasks) ? e.tasks.filter(isStr) : [], amount: Math.round(e.amount),
      raw_text: isStr(e.raw_text) ? e.raw_text : "", language: isLang(e.language) ? e.language : "hi",
      confidence: isNum(e.confidence) ? e.confidence : 1, confirmed: e.confirmed === true,
      created_at: isStr(e.created_at) ? e.created_at : new Date().toISOString(),
      source: e.source === "manual" || e.source === "typed" ? e.source : "voice",
      deleted: e.deleted === true ? true : undefined,
      history: Array.isArray(e.history) ? (e.history as EntryVersion[]) : undefined,
    });
  }
  const payments: SalaryPayment[] = [];
  for (const p of ps as Record<string, unknown>[]) {
    if (!p || !isStr(p.id) || !isStr(p.household_id) || !isMonth(p.pay_month) || !isDate(p.date) || !isNum(p.amount) || p.amount < 0) {
      return { ok: false, error: "payment" };
    }
    payments.push({
      id: p.id, household_id: p.household_id, pay_month: p.pay_month as string, date: p.date as string,
      amount: Math.round(p.amount), note: isStr(p.note) ? p.note : "", ...(isStr(p.raw_text) && p.raw_text ? { raw_text: p.raw_text } : {}), created_at: isStr(p.created_at) ? p.created_at : new Date().toISOString(),
      deleted: p.deleted === true ? true : undefined, history: Array.isArray(p.history) ? (p.history as PaymentVersion[]) : undefined,
    });
  }
  const services: ServiceJob[] = [];
  const jobs = version < 3 ? [] : raw.services;
  if (!Array.isArray(jobs)) return {ok:false,error:"services"};
  for (const row of jobs) {
    if (!row || !isStr(row.id) || !isDate(row.date) || !isStr(row.raw) || !isStr(row.name) || !completeRow(row))
      return {ok:false,error:"service"};
    const items = (Array.isArray(row.items) ? (row.items as Record<string, unknown>[]) : []).filter((x) => x && isStr(x.name))
      .map((x) => ({ name: x.name as string, qty: isNum(x.qty) ? x.qty : null, amount: isNum(x.amount) ? x.amount : null }));
    services.push({id:row.id,date:row.date,raw:row.raw,name:row.name,charged:row.charged,received:row.received,unspecified:null, ...(items.length ? { items } : {}), ...(isStr(row.at) ? { at: row.at } : {})});
  }
  const ledger: LedgerEntry[] = [];
  const ls = version < 4 ? [] : raw.ledger ?? [];
  if (!Array.isArray(ls)) return { ok: false, error: "ledger" };
  for (const r of ls as Record<string, unknown>[]) {
    if (!r || !isStr(r.id) || !isStr(r.party_id) || (r.kind !== "obligation" && r.kind !== "payment_out" && r.kind !== "payment_in") || !isDate(r.date) || !isNum(r.amount) || r.amount <= 0) {
      return { ok: false, error: "ledger" };
    }
    ledger.push({
      id: r.id, party_id: r.party_id, kind: r.kind, amount: Math.round(r.amount), date: r.date as string,
      label: isStr(r.label) ? r.label : "", ...(isStr(r.label_en) && r.label_en ? { label_en: r.label_en } : {}), note: isStr(r.note) ? r.note : "",
      settles: r.kind === "payment_out" && isStr(r.settles) ? r.settles : null,
      raw_text: isStr(r.raw_text) ? r.raw_text : "", language: isScreenLang(r.language) ? r.language : "hi",
      created_at: isStr(r.created_at) ? r.created_at : new Date().toISOString(),
      source: r.source === "manual" || r.source === "typed" ? r.source : "voice",
      deleted: r.deleted === true ? true : undefined,
      history: Array.isArray(r.history) ? (r.history as LedgerEntry["history"]) : undefined,
    });
  }
  const w = raw.worker as Record<string, unknown> | null | undefined;
  const worker: Worker | null =
    w && isStr(w.id) ? { id: w.id, name: isStr(w.name) ? w.name : "", language: isScreenLang(w.language) ? w.language : "hi", created_at: isStr(w.created_at) ? w.created_at : new Date().toISOString() } : null;
  return { ok: true, backup: { version, exported_at: isStr(raw.exported_at) ? raw.exported_at : null, worker, households, entries, payments, services, ledger } };
}

export interface RestorePlan {
  households: { add: number; keep: number };
  entries: { add: number; keep: number };
  payments: { add: number; keep: number };
  services: { add: number; keep: number };
  ledger: { add: number; keep: number };
}

async function split<T extends { id: string }>(table: Table<T, string>, rows: T[]): Promise<{ add: T[]; keep: number }> {
  const existing = await table.bulkGet(rows.map((r) => r.id));
  const add = rows.filter((_, i) => !existing[i]);
  return { add, keep: rows.length - add.length };
}

/** What a restore would do. Records already on this phone (same id) are kept as they are. */
export async function planRestore(b: Backup): Promise<RestorePlan> {
  const [h, e, p, s, l] = await Promise.all([split(db.households, b.households), split(db.entries, b.entries), split(db.payments, b.payments), split(db.services, b.services), split(db.ledger, b.ledger)]);
  return { households: { add: h.add.length, keep: h.keep }, entries: { add: e.add.length, keep: e.keep }, payments: { add: p.add.length, keep: p.keep }, services: { add: s.add.length, keep: s.keep }, ledger: { add: l.add.length, keep: l.keep } };
}

/**
 * Adds the records this phone does not have yet. Nothing on the phone is changed or deleted, so
 * restoring the same backup twice adds nothing the second time. One transaction: if any write
 * fails, the diary is left exactly as it was.
 */
export async function restoreBackup(b: Backup): Promise<RestorePlan> {
  return db.transaction("rw", [db.households, db.entries, db.payments, db.services, db.ledger, db.meta], async () => {
    const [h, e, p, s, l] = await Promise.all([split(db.households, b.households), split(db.entries, b.entries), split(db.payments, b.payments), split(db.services, b.services), split(db.ledger, b.ledger)]);
    await db.households.bulkAdd(h.add);
    await db.entries.bulkAdd(e.add);
    await db.payments.bulkAdd(p.add);
    await db.services.bulkAdd(s.add);
    await db.ledger.bulkAdd(l.add);
    if (b.worker && !(await db.meta.get("worker"))) await db.meta.put({ key: "worker", value: b.worker });
    return { households: { add: h.add.length, keep: h.keep }, entries: { add: e.add.length, keep: e.keep }, payments: { add: p.add.length, keep: p.keep }, services: { add: s.add.length, keep: s.keep }, ledger: { add: l.add.length, keep: l.keep } };
  });
}

export async function resetAll(): Promise<void> {
  await db.transaction("rw", [db.meta, db.households, db.entries, db.payments, db.services, db.ledger, db.events, db.utterances], async () => {
    await db.events.clear();
    await db.utterances.clear();
    await db.entries.clear();
    await db.payments.clear();
    await db.households.clear();
    await db.services.clear();
    await db.ledger.clear();
    await db.meta.clear();
  });
  await clearVoiceCache(); // spoken replies can hold household names and amounts
}

/** Saves (or clears, with "") the WhatsApp number of one house, tenant or student. */
export async function setHouseholdWa(id: string, wa: string): Promise<void> {
  await db.transaction("rw", db.households, async () => {
    const h = await db.households.get(id);
    if (!h) return;
    const next = { ...h };
    if (wa) next.wa = wa;
    else delete next.wa;
    await db.households.put(next);
  });
}
