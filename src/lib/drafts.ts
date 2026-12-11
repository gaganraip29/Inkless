// Turning one confirmed draft into stored entries - shared by voice, typing and the quick buttons,
// so every path saves the same way.
import { stampTime } from "./when";
import type { Draft, Entry, Lang } from "./types";
import { EXTRA_TASKS } from "./parser";
import { saveDraftEntries, uid } from "./db";

export function ensureDraftId(d: Draft): Draft {
  return d.id ? d : { ...d, id: uid("d") };
}

/**
 * One draft -> one or two entries. Entry ids are `${draft.id}-0`, `${draft.id}-1`, so writing the same
 * draft twice overwrites rather than duplicates.
 * "jhaadu-bartan ho gaya, paanch sau advance mila" = a work entry + an advance entry.
 */
export function buildEntries(draft: Draft, opts: { source: Entry["source"]; confirmed: boolean; language: Lang; now?: string }): Entry[] {
  const d = ensureDraftId(draft);
  if (!d.household_id || !d.type) throw new Error("incomplete draft");
  const time = stampTime(d.date, d.time, opts.now ? new Date(opts.now) : new Date());
  const base = {
    household_id: d.household_id, date: d.date, raw_text: d.raw_text, language: opts.language,
    confidence: d.confidence, confirmed: opts.confirmed, created_at: opts.now ?? new Date().toISOString(), source: opts.source,
    ...(time ? { time } : {}),
  } as const;
  const parts: Omit<Entry, keyof typeof base | "id">[] = [];
  if (d.type === "advance" && d.tasks.length) {
    parts.push({ type: "work", tasks: d.tasks, amount: 0 });
    parts.push({ type: "advance", tasks: [], amount: d.amount ?? 0 });
  } else if (d.type === "extra") {
    const regular = d.tasks.filter((t) => !EXTRA_TASKS.has(t));
    const extraTasks = d.tasks.filter((t) => EXTRA_TASKS.has(t));
    if (regular.length && extraTasks.length) parts.push({ type: "work", tasks: regular, amount: 0 });
    parts.push({ type: "extra", tasks: extraTasks.length ? extraTasks : regular, amount: d.amount ?? 0 });
  } else {
    parts.push({ type: d.type, tasks: d.type === "leave" ? [] : d.tasks, amount: d.type === "work" || d.type === "leave" ? 0 : d.amount ?? 0 });
  }
  return parts.map((p, i) => ({ ...base, ...p, amount: Math.max(0, Math.round(p.amount)), id: `${d.id}-${i}` }));
}

export function draftComplete(d: Draft): boolean {
  if (!d.household_id || !d.type) return false;
  if ((d.type === "advance" || d.type === "extra") && (d.amount == null || !(d.amount > 0))) return false;
  return true;
}

/**
 * Saves a draft exactly once. Concurrent calls for the same draft (double tap, a spoken "haan" racing a
 * tap) share one write; a failed write rejects so the caller keeps the draft on screen.
 */
const inFlight = new Map<string, Promise<void>>();
export function saveDraftOnce(draft: Draft, opts: { source: Entry["source"]; confirmed: boolean; language: Lang }): Promise<void> {
  const d = ensureDraftId(draft);
  const key = `${d.id}:${opts.confirmed}`;
  const running = inFlight.get(key);
  if (running) return running;
  const p = saveDraftEntries(buildEntries(d, opts)).finally(() => inFlight.delete(key));
  inFlight.set(key, p);
  return p;
}
