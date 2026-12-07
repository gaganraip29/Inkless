// Test lab: an on-device log of every voice turn while test mode is on, for the team testing the app.
// Each "trial" keeps the recording (optional), what the speech engine heard, what the app understood and
// said back, and what happened to the draft (saved / corrected / cancelled). A tester rates it, types what
// was really said, re-runs other engines on the same recording, and exports everything as a ZIP.
//
// Lives in its own IndexedDB database ("mera-hisaab-lab"): never part of the diary, its backups, the demo,
// or the payday totals. Nothing leaves the phone unless the tester exports and shares the ZIP.
import Dexie, { type Table } from "dexie";
import { parseUtterance } from "./parser";
import type { Household, ParseResult, ScreenLang } from "./types";

// ------------------------------------------------------------------ settings

export interface LabSettings {
  /** Test mode: log every voice turn. Off by default; a red "Test recording" bar shows while it is on. */
  enabled: boolean;
  /** Keep the recording of each turn (phone mic, pod, Sarvam). */
  keepAudio: boolean;
  /** Android app, phone mic: record the mic in the app and feed the same recognizer (Android 13+). */
  phoneMicAudio: boolean;
  /** Which speech-to-text to use while testing. "auto" = Sarvam when a key is saved, else the phone's. */
  stt: "auto" | "phone" | "sarvam";
  /** "off" = rules only, never ask an AI model (to measure the keyless parser). */
  llm: "auto" | "off";
  /** How long a pause ends the sentence. */
  silenceMs: number;
  /** Show what was heard, by which engine, after every turn (on the main screen). */
  strip: boolean;
}

export const LAB_DEFAULTS: LabSettings = { enabled: false, keepAudio: true, phoneMicAudio: true, stt: "auto", llm: "auto", silenceMs: 2000, strip: true };
const KEY = "mh-lab";
const listeners = new Set<() => void>();

export function getLab(): LabSettings {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? { ...LAB_DEFAULTS, ...(JSON.parse(raw) as Partial<LabSettings>) } : { ...LAB_DEFAULTS };
  } catch {
    return { ...LAB_DEFAULTS };
  }
}

export function setLab(patch: Partial<LabSettings>): LabSettings {
  const next = { ...getLab(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  listeners.forEach((f) => f());
  return next;
}

export function onLabChange(f: () => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** The controls that change how the app behaves. They apply only while test mode is on. */
export function labControls(): Pick<LabSettings, "stt" | "llm" | "silenceMs"> {
  const s = getLab();
  return s.enabled ? { stt: s.stt, llm: s.llm, silenceMs: s.silenceMs } : { stt: "auto", llm: "auto", silenceMs: LAB_DEFAULTS.silenceMs };
}

export function wantAudio(): boolean {
  const s = getLab();
  return s.enabled && s.keepAudio;
}

// ------------------------------------------------------------------ storage

export type Outcome = "saved" | "corrected" | "cancelled" | "pending" | "answered" | "not-understood" | "no-speech" | "error" | "info";

export interface Rerun {
  engine: string;
  text: string;
  error?: string;
  ms: number;
  at: string;
}

export interface Trial {
  id: string;
  at: string; // ISO time
  source: "mic" | "pod" | "typed" | "import";
  engine: string; // browser | android | sarvam | pod-sarvam | pod-android | pod-android-on-device | typed | import
  lang: ScreenLang; // microphone language
  awaiting: string; // what the app was waiting for (command, confirm, amount...)
  heard: string; // the words the app worked with
  error?: string; // speech error code
  listenMs?: number; // mic open -> words ready
  sttMs?: number; // upload -> transcript (Sarvam)
  handleMs?: number; // words -> reply finished
  audio?: Blob | null;
  audioType?: string;
  audioMs?: number | null;
  replies: { text: string; kind?: string; via?: string }[];
  result?: { kind: string; summary: string };
  draftId?: string;
  outcome?: Outcome;
  // the tester's review
  expected?: string; // what was really said
  heardOk?: boolean; // speech-to-text right?
  understoodOk?: boolean; // the app understood (draft / answer) right?
  note?: string;
  reruns?: Rerun[];
}

class LabDB extends Dexie {
  trials!: Table<Trial, string>;
  meta!: Table<{ key: string; value: unknown }, string>;
  constructor(name = "mera-hisaab-lab") {
    super(name);
    this.version(1).stores({ trials: "id, at, draftId", meta: "key" });
  }
}

export let labDb = new LabDB();
/** Tests only. */
export function _useLabDb(name: string) { labDb = new LabDB(name); }

// ------------------------------------------------------------------ reading script

/** Sentences a tester reads aloud, one per turn: each becomes the "expected" text of the next spoken turn. */
export interface LabScript { on: boolean; lines: string[]; i: number }
const SCRIPT_KEY = "mh-lab-script";

export function getScript(): LabScript {
  try {
    const raw = localStorage.getItem(SCRIPT_KEY);
    if (raw) return { on: false, lines: [], i: 0, ...(JSON.parse(raw) as Partial<LabScript>) };
  } catch { /* storage blocked */ }
  return { on: false, lines: [], i: 0 };
}

export function setScript(patch: Partial<LabScript>): LabScript {
  const next = { ...getScript(), ...patch };
  try { localStorage.setItem(SCRIPT_KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  listeners.forEach((f) => f());
  return next;
}

/** The line to say next (null when the script is off or finished). */
export function scriptLine(): { text: string; n: number; of: number } | null {
  const s = getScript();
  return s.on && s.i < s.lines.length ? { text: s.lines[s.i], n: s.i + 1, of: s.lines.length } : null;
}

/** A new spoken sentence (not an answer like "haan") takes the next script line as its expected text. */
function takeScriptLine(source: Trial["source"], awaiting: string): string | undefined {
  if (source !== "mic" && source !== "pod") return undefined;
  if (awaiting !== "command") return undefined;
  const line = scriptLine();
  if (!line) return undefined;
  const s = getScript();
  setScript({ i: s.i + 1, on: s.i + 1 < s.lines.length });
  return line.text;
}

let n = 0;
const labId = () => `t${Date.now().toString(36)}${(++n).toString(36)}`;
const live = new Map<string, { t: Trial; started: number }>();

export interface BeginInput {
  text: string;
  source: Trial["source"];
  engine: string;
  lang: ScreenLang;
  awaiting?: string;
  audio?: Blob | null;
  audioMs?: number | null;
  listenMs?: number;
  sttMs?: number;
  error?: string;
  households?: Household[];
}

/** Starts logging one turn. Returns its id, or null when test mode is off. */
export function beginTrial(i: BeginInput): string | null {
  const s = getLab();
  if (!s.enabled) return null;
  const audio = s.keepAudio && i.audio && i.audio.size > 0 ? i.audio : null;
  const t: Trial = {
    id: labId(), at: new Date().toISOString(), source: i.source, engine: i.engine, lang: i.lang, awaiting: i.awaiting ?? "command",
    heard: i.text.trim(), replies: [], audio, audioType: audio?.type || undefined, audioMs: audio ? i.audioMs ?? null : null,
    ...(i.listenMs != null ? { listenMs: i.listenMs } : {}), ...(i.sttMs != null ? { sttMs: i.sttMs } : {}), ...(i.error ? { error: i.error } : {}),
  };
  const expected = i.error || !t.heard ? undefined : takeScriptLine(t.source, t.awaiting);
  if (expected) t.expected = expected;
  live.set(t.id, { t, started: Date.now() });
  void labDb.trials.put(t).catch(() => undefined);
  if (i.households?.length) void snapshotHouseholds(i.households);
  return t.id;
}

export function trialReply(id: string | null, r: { text: string; kind?: string; via?: string }) {
  if (id) live.get(id)?.t.replies.push(r);
}

/** Ends a turn: what the app had on screen afterwards, and what kind of turn it was. */
export async function finishTrial(id: string | null, after: { result?: { kind: string; summary: string; draftId?: string } | null }): Promise<void> {
  if (!id) return;
  const l = live.get(id);
  if (!l) return;
  live.delete(id);
  const t = l.t;
  t.handleMs = Date.now() - l.started;
  if (after.result) { t.result = { kind: after.result.kind, summary: after.result.summary }; t.draftId = after.result.draftId; }
  t.outcome = outcomeOf(t);
  await labDb.trials.put(t).catch(() => undefined);
}

export function outcomeOf(t: Pick<Trial, "heard" | "error" | "replies" | "result">): Outcome {
  if (t.error) return "error";
  if (!t.heard) return "no-speech";
  const kinds = t.replies.map((r) => r.kind);
  if (kinds.includes("saved")) return "saved";
  if (t.result) return "pending";
  if (kinds.includes("error")) return "not-understood";
  if (kinds.includes("answer")) return "answered";
  return "info";
}

/** A turn where the speech engine failed (no words at all). */
export async function logSpeechError(i: BeginInput): Promise<void> {
  const id = beginTrial(i);
  await finishTrial(id, {});
}

/** The draft from earlier turns was saved or cancelled (by voice or a tap). */
export async function markDraft(draftId: string | undefined, outcome: "saved" | "cancelled"): Promise<void> {
  if (!draftId || !getLab().enabled) return;
  try {
    const ts = (await labDb.trials.where("draftId").equals(draftId).sortBy("at"));
    for (let i = 0; i < ts.length; i++) {
      const t = ts[i];
      const last = i === ts.length - 1;
      const next: Outcome = last ? outcome : t.outcome === "pending" ? "corrected" : t.outcome ?? "corrected";
      if (t.outcome !== next) await labDb.trials.update(t.id, { outcome: next });
    }
  } catch { /* the log is best effort */ }
}

export async function updateTrial(id: string, patch: Partial<Trial>): Promise<void> {
  await labDb.trials.update(id, patch);
}

export async function addRerun(id: string, r: Rerun): Promise<void> {
  const t = await labDb.trials.get(id);
  if (!t) return;
  await labDb.trials.update(id, { reruns: [...(t.reruns ?? []).filter((x) => x.engine !== r.engine), r] });
}

async function snapshotHouseholds(hs: Household[]): Promise<void> {
  await labDb.meta.put({ key: "households", value: hs.filter((h) => !h.demo) }).catch(() => undefined);
}

export async function labHouseholds(): Promise<Household[]> {
  return ((await labDb.meta.get("households"))?.value as Household[] | undefined) ?? [];
}

export async function setLabHouseholds(hs: Household[]): Promise<void> {
  await labDb.meta.put({ key: "households", value: hs });
}

// ------------------------------------------------------------------ measuring

/** Words for comparing speech-to-text: lower case, no punctuation, one space. */
export function words(s: string): string[] {
  return s
    .toLowerCase()
    .normalize("NFC")
    .replace(/[.,!?;:"'“”‘’()[\]{}।॥|/\\_-]+/g, " ")
    .replace(/₹/g, " ")
    .split(/\s+/)
    .filter(Boolean);
}

/** Word error rate of `hyp` against `ref` (0 = perfect, 1 = every word wrong; can exceed 1). */
export function wer(ref: string, hyp: string): number {
  const r = words(ref);
  const h = words(hyp);
  if (!r.length) return h.length ? 1 : 0;
  let prev = Array.from({ length: h.length + 1 }, (_, j) => j);
  for (let i = 1; i <= r.length; i++) {
    const cur = [i];
    for (let j = 1; j <= h.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] === h[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[h.length] / r.length;
}

/** What the keyless rule parser makes of a sentence, as one short line (to compare two transcripts). */
export function understanding(text: string, households: Household[], today = new Date()): { line: string; result: ParseResult } {
  const result = parseUtterance(text, { households, today });
  return { line: describeParse(result, households), result };
}

export function describeParse(r: ParseResult, households: Household[]): string {
  const name = (id: string | null | undefined) => (id ? households.find((h) => h.id === id)?.display_name ?? id : null);
  if (r.intent === "log" && r.draft) {
    const d = r.draft;
    return [
      "log",
      name(d.household_id) ?? (d.household_guess ? `? ${d.household_guess}` : "? house"),
      d.type ?? "? type",
      d.tasks.length ? d.tasks.join("+") : null,
      d.amount != null ? `₹${d.amount}` : null,
      d.date,
    ].filter(Boolean).join(" · ");
  }
  if (r.intent === "add_household" && r.householdDraft) {
    const h = r.householdDraft;
    return ["add house", h.display_name || "? name", h.monthly_pay != null ? `₹${h.monthly_pay}/month` : null].filter(Boolean).join(" · ");
  }
  if (r.intent === "total") return ["total", name(r.household_id) ?? "all houses", r.month].filter(Boolean).join(" · ");
  if (r.intent === "today") return ["today", r.date].filter(Boolean).join(" · ");
  return r.intent;
}

/** One line for the draft (or answer) the app had on screen after a turn. */
export function pendingSummary(
  p: { kind: string; draft?: { id?: string; household_id: string | null; household_guess: string | null; type: string | null; tasks: string[]; amount: number | null; date: string };
    ledger?: { id: string; kind: string; party_name: string | null; amount: number | null; date: string };
    batch?: { id: string; rows: { name: string; charged: number | null; received: number | null; unspecified: number | null }[] };
    hd?: { id?: string; display_name: string; monthly_pay: number | null };
    salary?: { id: string; household_id: string; amount: number; pay_month: string } } | null,
  households: Household[],
): { kind: string; summary: string; draftId?: string } | null {
  if (!p) return null;
  const name = (id: string | null) => (id ? households.find((h) => h.id === id)?.display_name ?? id : null);
  if (p.draft) {
    const d = p.draft;
    return { kind: "entry", draftId: d.id, summary: [name(d.household_id) ?? (d.household_guess ? `? ${d.household_guess}` : "? house"), d.type ?? "? type", d.tasks.length ? d.tasks.join("+") : null, d.amount != null ? `₹${d.amount}` : null, d.date].filter(Boolean).join(" · ") };
  }
  if (p.ledger) {
    const d = p.ledger;
    return { kind: "ledger", draftId: d.id, summary: [d.kind, d.party_name ?? "? who", d.amount != null ? `₹${d.amount}` : "? amount", d.date].join(" · ") };
  }
  if (p.batch) {
    return { kind: "services", draftId: p.batch.id, summary: p.batch.rows.map((r) => [r.name || "?", r.charged != null ? `price ₹${r.charged}` : null, r.received != null ? `got ₹${r.received}` : null, r.unspecified != null ? `₹${r.unspecified}` : null].filter(Boolean).join(" ")).join("; ") };
  }
  if (p.hd) return { kind: "household", draftId: p.hd.id, summary: [p.hd.display_name || "? name", p.hd.monthly_pay != null ? `₹${p.hd.monthly_pay}/month` : "? pay"].join(" · ") };
  if (p.salary) return { kind: "salary", draftId: p.salary.id, summary: [name(p.salary.household_id), `₹${p.salary.amount}`, p.salary.pay_month].join(" · ") };
  return { kind: p.kind, summary: p.kind };
}

export interface EngineStats {
  engine: string;
  trials: number;
  heardRated: number;
  heardRight: number;
  understoodRated: number;
  understoodRight: number;
  werN: number;
  werAvg: number | null;
  msAvg: number | null;
}

/** Accuracy by engine. Re-runs count under their own engine name ("rerun: sarvam"). */
export function stats(trials: Trial[]): { all: EngineStats; byEngine: EngineStats[] } {
  const make = (engine: string): EngineStats => ({ engine, trials: 0, heardRated: 0, heardRight: 0, understoodRated: 0, understoodRight: 0, werN: 0, werAvg: null, msAvg: null });
  const sums = new Map<string, { s: EngineStats; wer: number; ms: number; msN: number }>();
  const add = (engine: string, f: (s: EngineStats) => void, w?: number, ms?: number) => {
    const e = sums.get(engine) ?? { s: make(engine), wer: 0, ms: 0, msN: 0 };
    sums.set(engine, e);
    f(e.s);
    if (w != null) { e.s.werN++; e.wer += w; }
    if (ms != null) { e.msN++; e.ms += ms; }
  };
  for (const t of trials) {
    const w = t.expected?.trim() && t.source !== "typed" && !(t.source === "import" && !t.heard) ? wer(t.expected, t.heard) : undefined;
    const ms = t.sttMs ?? t.listenMs;
    const count = (s: EngineStats) => {
      s.trials++;
      if (t.heardOk != null) { s.heardRated++; if (t.heardOk) s.heardRight++; }
      if (t.understoodOk != null) { s.understoodRated++; if (t.understoodOk) s.understoodRight++; }
    };
    add(t.engine, count, w, ms);
    add("all", count, w, ms);
    for (const r of t.reruns ?? []) {
      const rw = t.expected?.trim() && !r.error ? wer(t.expected, r.text) : undefined;
      add(`rerun: ${r.engine}`, (s) => { s.trials++; }, rw, r.error ? undefined : r.ms);
    }
  }
  const done = [...sums.values()].map(({ s, wer: w, ms, msN }) => ({ ...s, werAvg: s.werN ? w / s.werN : null, msAvg: msN ? ms / msN : null }));
  const all = done.find((s) => s.engine === "all") ?? make("all");
  return { all, byEngine: done.filter((s) => s.engine !== "all").sort((a, b) => b.trials - a.trials) };
}

// ------------------------------------------------------------------ export

const CSV_COLS = ["id", "at", "source", "engine", "lang", "awaiting", "heard", "expected", "wer", "heard_ok", "understood_ok", "result", "outcome", "replies", "listen_ms", "stt_ms", "handle_ms", "audio_file", "reruns", "note", "error"] as const;

function csvCell(v: unknown): string {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function audioFileName(t: Pick<Trial, "id" | "audioType">, ext: string): string {
  return `audio/${t.id}.${ext}`;
}

/** The rows of trials.csv (opens in Excel / Google Sheets; UTF-8 with BOM so Devanagari shows). */
export function toCsv(trials: (Trial & { audioFile?: string })[]): string {
  const rows = trials.map((t) => [
    t.id, t.at, t.source, t.engine, t.lang, t.awaiting, t.heard, t.expected ?? "",
    t.expected?.trim() ? wer(t.expected, t.heard).toFixed(2) : "",
    t.heardOk == null ? "" : t.heardOk ? "yes" : "no",
    t.understoodOk == null ? "" : t.understoodOk ? "yes" : "no",
    t.result?.summary ?? "", t.outcome ?? "", t.replies.map((r) => r.text).join(" | "),
    t.listenMs ?? "", t.sttMs ?? "", t.handleMs ?? "", t.audioFile ?? "",
    (t.reruns ?? []).map((r) => `${r.engine}: ${r.error ? `(${r.error})` : r.text}`).join(" | "),
    t.note ?? "", t.error ?? "",
  ].map(csvCell).join(","));
  return "﻿" + [CSV_COLS.join(","), ...rows].join("\r\n");
}
