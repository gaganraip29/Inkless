// Voice notes kept while there is no internet.
//
// With no connection the app does not guess: it keeps her own recording on the phone (with the profile it was said
// in) and tells her it will call her back. When the internet returns, the words are written out by Sarvam (the best
// quality), and the app "calls" her: it reads each one back and saves it only on her yes. She can say "call me in
// 30 minutes", or reject the call (the notes stay on Today to check by hand), and play her own words if she forgot.
//
// Settings → "Without internet": "later" (default, the above) or "now" (the phone writes it at once with its own
// offline listening, as before: quicker, less accurate).
import Dexie, { type Table } from "dexie";
import type { ScreenLang } from "./types";
import type { SttLang } from "./upgrades";
import { isQuestion } from "./services";
import { parseCommand } from "./commands";

export type NoteState = "waiting" | "ready" | "done";
export interface VoiceNote {
  id: string;
  profileId: string;
  /** When she said it (ms). */
  at: number;
  /** Her recording (none when the phone's own listening wrote it and could not keep the sound: Android 12). */
  audio: Blob | null;
  /** The language she was speaking, and the one to write it out in. */
  lang: ScreenLang;
  stt: SttLang;
  by: "mic" | "pod";
  /** waiting: not written out yet (no internet); ready: her words are known, to read back; done: handled. */
  state: NoteState;
  text?: string;
  heard?: ScreenLang;
  /** "Call me in 30 minutes": no call before this time. */
  snoozeUntil?: number;
  /** She rejected the call: no more calls about it; it stays on Today to check. */
  quiet?: boolean;
  /** Writing it out failed this many times (no answer from the server): tried again later. */
  tries?: number;
  /** The last call about it, and how many times it rang (a missed call rings once more, then waits on Today). */
  rangAt?: number;
  rings?: number;
}

class NotesDB extends Dexie {
  notes!: Table<VoiceNote, string>;
  constructor() {
    super("mera-hisaab-notes");
    this.version(1).stores({ notes: "id, profileId, state, at" });
  }
}
export const notesDb = new NotesDB();

export async function addNote(n: Omit<VoiceNote, "id" | "state"> & { state?: NoteState }): Promise<VoiceNote> {
  const note: VoiceNote = { state: "waiting", ...n, id: `note-${n.at.toString(36)}-${Math.random().toString(36).slice(2, 7)}` };
  await notesDb.notes.put(note);
  return note;
}

/** Her notes still to handle in this profile, oldest first. */
export async function openNotes(profileId: string): Promise<VoiceNote[]> {
  const all = await notesDb.notes.where("profileId").equals(profileId).toArray();
  return all.filter((n) => n.state !== "done").sort((a, b) => a.at - b.at);
}

export async function updateNote(id: string, patch: Partial<VoiceNote>): Promise<void> {
  await notesDb.notes.update(id, patch);
}

/** Handled notes are not kept (a saved entry keeps her voice with it when recordings are kept). */
export async function dropDone(): Promise<void> {
  await notesDb.notes.where("state").equals("done").delete();
}
export async function deleteNote(id: string): Promise<void> {
  await notesDb.notes.delete(id);
}

const MODE_KEY = "mh-offline-mode";
export type OfflineMode = "later" | "now";

const HOW_MUCH = /kitna|kitne|kitni|how much|baaki|baki|hisaab|hisab|कितना|कितने|कितनी|बाकी|हिसाब|किती|हिशोब|ಎಷ್ಟ|ಬಾಕಿ|ಲೆಕ್ಕ|எவ்வளவு|பாக்கி|கணக்கு|ఎంత|బాకీ|లెక్క/iu;
/**
 * With no internet, a question ("kitna hua?", "Ramesh ka baaki?") or a command ("records dikhao") is answered at
 * once from the records on the phone. Only new entries (money, work) wait for the call back.
 */
export function wantsAnswer(text: string): boolean {
  const t = text.trim();
  return !!t && (isQuestion(t) || HOW_MUCH.test(t) || parseCommand(t) !== null);
}
/** What the mic does with no internet: keep a voice note and call back (default), or write it now on the phone. */
export function offlineMode(): OfflineMode {
  try { return localStorage.getItem(MODE_KEY) === "now" ? "now" : "later"; } catch { return "later"; }
}
export function setOfflineMode(m: OfflineMode): void {
  try { localStorage.setItem(MODE_KEY, m); } catch { /* private mode: the default stays */ }
}

const YESTERDAY: Record<ScreenLang, string> = { en: "yesterday", hi: "kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" };
/** When she said it: "2:15 pm", "yesterday 7:10 pm", "9/12 7:10 pm" (speech: Hindi in Devanagari). */
export function clock(at: number, lang: ScreenLang, speech = false): string {
  const d = new Date(at);
  const today = new Date();
  const time = d.toLocaleTimeString(lang === "en" ? "en-IN" : `${lang}-IN`, { hour: "numeric", minute: "2-digit" });
  if (d.toDateString() === today.toDateString()) return time;
  const y = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  if (d.toDateString() === y.toDateString()) return `${lang === "hi" && speech ? "कल" : YESTERDAY[lang]} ${time}`;
  return `${d.getDate()}/${d.getMonth() + 1} ${time}`;
}

let playing: HTMLAudioElement | null = null;
/** Plays her own recording; resolves when it has finished (false when it could not play). */
export function playNote(n: Pick<VoiceNote, "audio">): Promise<boolean> {
  if (!n.audio) return Promise.resolve(false);
  playing?.pause();
  const url = URL.createObjectURL(n.audio!);
  const a = new Audio(url);
  playing = a;
  return new Promise((done) => {
    const end = (ok: boolean) => { URL.revokeObjectURL(url); if (playing === a) playing = null; done(ok); };
    a.onended = () => end(true);
    a.onerror = () => end(false);
    a.play().catch(() => end(false));
  });
}
export function stopNote(): void { playing?.pause(); playing = null; }
