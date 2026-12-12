// The diary's audit trail and her voice receipts (in the open profile's own database):
//   events      append-only: one "save" per record written, one "undo" per record taken back (never edited)
//   utterances  each sentence that wrote something: her words, her voice (when the app has the recording),
//               what the model proposed, the checks and the decision; tap a record to hear what she said
//   name memory what she confirmed about names ("Abhi bhai" = Abhishek) and what she said is someone else
import { db, getMeta, setMeta, uid, type DiaryEvent, type Utterance } from "./db";
import { emptyMemory, type NameMemory } from "./names";

export async function logEvent(e: Omit<DiaryEvent, "seq" | "at">): Promise<number> {
  return db.events.add({ ...e, at: new Date().toISOString() });
}

/** The undo of a save: a new event that names the save, with a copy of what was taken back. */
export async function logUndo(recordId: string, table: DiaryEvent["table"], snapshot: unknown, utteranceId: string | null): Promise<void> {
  const saves = await db.events.where("record_id").equals(recordId).toArray();
  const save = saves.filter((x) => x.kind === "save").pop();
  await logEvent({ kind: "undo", table, record_id: recordId, amount: -(save?.amount ?? 0), party: save?.party ?? "", reverses: save?.seq, utterance_id: utteranceId, snapshot });
}

export async function saveUtterance(u: Omit<Utterance, "id" | "at"> & { id?: string }): Promise<string> {
  const id = u.id ?? uid("u");
  await db.utterances.put({ ...u, id, at: new Date().toISOString() });
  return id;
}

/** What she said when this record was written (her words, and her voice when it was kept). */
export async function receiptFor(recordId: string): Promise<Utterance | null> {
  const ev = (await db.events.where("record_id").equals(recordId).toArray()).filter((e) => e.kind === "save").pop();
  if (!ev?.utterance_id) return null;
  return (await db.utterances.get(ev.utterance_id)) ?? null;
}

export async function recentEvents(limit = 50): Promise<DiaryEvent[]> {
  return (await db.events.orderBy("seq").reverse().limit(limit).toArray());
}

const MEMORY = "name_memory";
export async function getNameMemory(): Promise<NameMemory> {
  const m = await getMeta<NameMemory | null>(MEMORY, null);
  return m && typeof m === "object" && m.aliases && Array.isArray(m.notSame) ? m : emptyMemory();
}
export async function setNameMemory(m: NameMemory): Promise<void> {
  await setMeta(MEMORY, m);
}

let playing: HTMLAudioElement | null = null;
/** Her voice for this sentence, when the app kept it (Sarvam turns keep the recording). */
export async function receiptAudio(utteranceId: string): Promise<Blob | null> {
  try { return (await db.utterances.get(utteranceId))?.audio ?? null; } catch { return null; }
}
/** Plays her own words back: what she said when the record was written. */
export async function playReceipt(utteranceId: string): Promise<boolean> {
  const audio = await receiptAudio(utteranceId);
  if (!audio) return false;
  playing?.pause();
  const url = URL.createObjectURL(audio);
  const a = new Audio(url);
  playing = a;
  a.onended = () => URL.revokeObjectURL(url);
  try { await a.play(); return true; } catch { URL.revokeObjectURL(url); return false; }
}
