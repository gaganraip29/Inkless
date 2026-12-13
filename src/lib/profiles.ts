// Profiles, like an OTT app's "Who's watching?": each profile is ONE kind of work with its own diary.
// A kirana owner who also rents out a room keeps two profiles ("Dukaan", "Kiraya"), so neither screen mixes
// customers with tenants. Each profile's diary is its own IndexedDB database; the first one is the diary that
// was already on the phone ("mera-hisaab"), so nothing moves and nothing is lost when profiles arrive.
//
// The list lives in localStorage (it must be known before any database is opened). Only the first profile is
// copied to the online account: the server keeps one diary per account, and two profiles must never mix there.
import Dexie from "dexie";
import { _useDb, db, HisaabDB } from "./db";
import { categoriesOf, categoryOf } from "./categories";
import { normalize } from "./normalize";
import { jaroWinkler } from "./names";
import type { CategoryId, ScreenLang, Worker } from "./types";

export interface Profile {
  id: string;
  /** What the tile says; empty = the kind of work's own name. */
  name: string;
  /** The ONE kind of work; null until her setup for this profile is finished. */
  category: CategoryId | null;
  /** Tile colour, 0-5. */
  color: number;
  /** IndexedDB database name. */
  db: string;
  created: string;
}

export const MAIN_DB = "mera-hisaab";
const LIST = "mera-hisaab-profiles";
const ACTIVE = "mera-hisaab-profile";
const PICKED = "mera-hisaab-picked"; // sessionStorage: picked once this time the app was opened
export const MAX_PROFILES = 5;

const read = (k: string, store: Storage | undefined = typeof localStorage !== "undefined" ? localStorage : undefined): string | null => {
  try { return store?.getItem(k) ?? null; } catch { return null; }
};
const write = (k: string, v: string | null, store: Storage | undefined = typeof localStorage !== "undefined" ? localStorage : undefined) => {
  try { if (v === null) store?.removeItem(k); else store?.setItem(k, v); } catch { /* private mode */ }
};
const session = () => (typeof sessionStorage !== "undefined" ? sessionStorage : undefined);

const main = (): Profile => ({ id: "main", name: "", category: null, color: 0, db: MAIN_DB, created: new Date(0).toISOString() });

/** Every profile, oldest first. The diary already on the phone is always the first one. */
export function listProfiles(): Profile[] {
  let list: Profile[] = [];
  try { list = JSON.parse(read(LIST) ?? "[]"); } catch { list = []; }
  if (!Array.isArray(list)) list = [];
  list = list.filter((p) => p && typeof p.id === "string" && typeof p.db === "string");
  if (!list.some((p) => p.id === "main")) list.unshift(main());
  return list;
}

function save(list: Profile[]) {
  write(LIST, JSON.stringify(list));
}

export function activeProfile(): Profile {
  const list = listProfiles();
  const id = read(ACTIVE);
  return list.find((p) => p.id === id) ?? list[0];
}

export const isMainProfile = (): boolean => activeProfile().id === "main";

/** Show "Who's using?" first: more than one profile and none picked since the app was opened. */
export function needsPicker(): boolean {
  return listProfiles().length > 1 && read(PICKED, session()) !== "1";
}

// The diary that was open when the app started is the first profile's (the app opens "mera-hisaab" first).
const opened = new Map<string, HisaabDB>(db.name === MAIN_DB ? [[MAIN_DB, db]] : []);
/** The database of a profile (one Dexie instance per name, kept open). */
export function profileDb(p: Profile = activeProfile()): HisaabDB {
  let d = opened.get(p.db);
  if (!d) { d = new HisaabDB(p.db); opened.set(p.db, d); }
  return d;
}

/** Points the whole app at this profile's diary. */
export function openProfile(id: string): Profile {
  const p = listProfiles().find((x) => x.id === id) ?? listProfiles()[0];
  write(ACTIVE, p.id);
  write(PICKED, "1", session());
  _useDb(profileDb(p));
  return p;
}

/** At start: the remembered profile's diary (the main one on a phone that never had profiles). */
export function openActiveProfile(): Profile {
  const p = activeProfile();
  if (db.name !== p.db) _useDb(profileDb(p));
  return p;
}

/** A new, empty profile (her setup asks its one kind of work next). */
export function addProfile(name = ""): Profile {
  const list = listProfiles();
  const used = new Set(list.map((p) => p.color));
  const id = `p${Date.now().toString(36)}`;
  const p: Profile = { id, name: name.trim().slice(0, 24), category: null, color: [0, 1, 2, 3, 4, 5].find((c) => !used.has(c)) ?? list.length % 6, db: `${MAIN_DB}-${id}`, created: new Date().toISOString() };
  save([...list, p]);
  return p;
}

/** A profile brought back by a restore: the same id (and so the same database) it had. */
export function restoredProfile(p: { id: string; name: string; category: CategoryId | null; color: number }): Profile {
  const next: Profile = { id: p.id, name: String(p.name ?? "").slice(0, 24), category: p.category, color: p.color, db: `${MAIN_DB}-${p.id}`, created: new Date().toISOString() };
  save([...listProfiles(), next]);
  return next;
}

export function renameProfile(id: string, name: string): void {
  save(listProfiles().map((p) => (p.id === id ? { ...p, name: name.trim().slice(0, 24) } : p)));
}

/**
 * "Personal expenses" is now "Income diary". Rewrites the old stored name in the profile list and in every
 * profile's diary, so the phone (and the next backup) says the new one. Safe to run at every start.
 */
export async function renameStoredKinds(): Promise<void> {
  const renamed = (c: CategoryId): CategoryId => (c === "personal_expenses" ? "income_diary" : c);
  const list = listProfiles();
  if (list.some((p) => p.category === "personal_expenses")) save(list.map((p) => (p.category ? { ...p, category: renamed(p.category) } : p)));
  for (const p of list) {
    const d = profileDb(p);
    const w = (await d.meta.get("worker"))?.value as Worker | undefined;
    if (w?.categories?.includes("personal_expenses")) await d.meta.put({ key: "worker", value: { ...w, categories: w.categories.map(renamed) } });
  }
}

/** Keeps the tile in step with the profile's own diary (its kind of work, its name). */
/** Returns the profile when it changed (so the screen can show its new tile), else null. */
export function syncProfile(w: Worker, id = activeProfile().id): Profile | null {
  const cat = categoriesOf(w)[0] ?? null;
  const list = listProfiles();
  const p = list.find((x) => x.id === id);
  if (!p || (p.category === cat && (p.name || !w.name))) return null;
  const next = { ...p, category: cat, name: p.name || w.name || "" };
  save(list.map((x) => (x.id === id ? next : x)));
  return next;
}

/**
 * Deletes a profile and its whole diary (never the first one). The caller asks her first.
 * Back to the first profile when it was the open one.
 */
export async function deleteProfile(id: string): Promise<void> {
  if (id === "main") throw new Error("The first profile cannot be deleted.");
  const list = listProfiles();
  const p = list.find((x) => x.id === id);
  if (!p) return;
  if (activeProfile().id === id) openProfile("main");
  const d = opened.get(p.db);
  if (d) { d.close(); opened.delete(p.db); }
  await Dexie.delete(p.db);
  save(list.filter((x) => x.id !== id));
}

/** A profile left without a kind of work (setup closed half-way): removed so the picker never shows an empty tile. */
export async function dropUnfinished(): Promise<void> {
  for (const p of listProfiles()) if (p.id !== "main" && !p.category && p.id !== activeProfile().id) await deleteProfile(p.id);
}

/** For "Switch profile": show the picker again. */
export function forgetPicked(): void {
  write(PICKED, null, session());
}

// ---------------------------------------------------------------- by voice

const MY_DIARY: Record<ScreenLang, string> = { en: "My diary", hi: "मेरी डायरी", mr: "माझी वही", kn: "ನನ್ನ ಡೈರಿ", ta: "என் டைரி", te: "నా డైరీ" };
/** The profile's name as said in a language: its own name, else its kind of work. */
export function profileName(p: Profile, l: ScreenLang = "en"): string {
  return p.name || (p.category ? categoryOf(p.category).name[l] ?? categoryOf(p.category).name.en : MY_DIARY[l]);
}

// words that say "profile" or "open", not which one
const NOT_A_NAME = new Set(normalize("profile profiles wala wali wale ka ki ke kholo khol open switch badlo badal change karo kar do mein me par pe the to my mera meri vala vali प्रोफाइल प्रोफ़ाइल वाला वाली का की के खोलो बदलो में मेरा मेरी ಪ್ರೊಫೈಲ್ ತೆರೆ ಬದಲಿಸಿ சுயவிவரம் திற మార్చు ప్రొఫైల్ తెరువు").split(" "));

/** The profile she named ("tuition wala profile", "Sunita", "dukaan"): by its name or its kind of work, in any language. */
export function findProfile(said: string, list: Profile[] = listProfiles()): Profile | null {
  const words = (x: string) => normalize(x).split(" ").filter((w) => w.length >= 3);
  const want = words(said).filter((w) => !NOT_A_NAME.has(w));
  if (!want.length) return null;
  let best: { p: Profile; score: number } | null = null;
  for (const p of list) {
    const c = p.category ? categoryOf(p.category) : null;
    // Its name, its kind of work (and the kinds merged into it: "tuition" finds "Fees & rent"), and older ids.
    const have = [p.name, ...(c ? [...Object.values(c.name), ...Object.values(c.hint), c.id.replace(/_/g, " "), (p.category ?? "").replace(/_/g, " ")] : []),
      ...(p.id === "main" ? Object.values(MY_DIARY) : [])].flatMap((x) => words(x ?? ""));
    const score = want.filter((w) => have.some((h) => h === w || (w.length >= 4 && (h.startsWith(w) || w.startsWith(h))) || jaroWinkler(w, h) >= 0.9)).length;
    if (score > (best?.score ?? 0)) best = { p, score };
  }
  return best?.p ?? null;
}
