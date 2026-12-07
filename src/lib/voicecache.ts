// Sarvam voice replies kept on the phone, so a sentence the app says again ("Likh liya.", the greeting,
// "Aaj Sharma ji ke yahan jhaadu, pocha ho gaya — likh doon?" every day, "Phir suniye") is played from
// here instead of being paid for again. Clips are MP3s (~50 KB, a third of WAV); the oldest unused ones are dropped
// beyond MAX_CLIPS. Replies can hold household names and amounts, so this lives on the phone only and is
// cleared with the diary (resetAll).
import Dexie, { type Table } from "dexie";

export interface Clip {
  key: string;
  url: string; // data: URL
  at: number; // last played
}

class VoiceDB extends Dexie {
  clips!: Table<Clip, string>;
  constructor(name = "mera-hisaab-voice") {
    super(name);
    this.version(1).stores({ clips: "key, at" });
  }
}

export let voiceDb = new VoiceDB();
/** Tests only. */
export function _useVoiceDb(name: string) { voiceDb = new VoiceDB(name); }

export const MAX_CLIPS = 200; // ~50 KB each: about 10 MB at most

export function clipKey(parts: (string | number)[], text: string): string {
  return `${parts.join("|")}|${text.trim()}`;
}

/** A saved clip (and marks it as just used), or null. Never throws. */
export async function cachedClip(key: string): Promise<string | null> {
  try {
    const c = await voiceDb.clips.get(key);
    if (!c) return null;
    void voiceDb.clips.update(key, { at: Date.now() }).catch(() => undefined);
    return c.url;
  } catch {
    return null;
  }
}

/** Saves a clip and drops the least recently used beyond MAX_CLIPS. Never throws. */
export async function saveClip(key: string, url: string): Promise<void> {
  try {
    await voiceDb.clips.put({ key, url, at: Date.now() });
    const extra = (await voiceDb.clips.count()) - MAX_CLIPS;
    if (extra > 0) await voiceDb.clips.orderBy("at").limit(extra).delete();
  } catch { /* storage full or blocked: the voice still plays, it just is not kept */ }
}

export async function clearVoiceCache(): Promise<void> {
  await voiceDb.clips.clear().catch(() => undefined);
}
