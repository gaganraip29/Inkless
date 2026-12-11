// Paying back: what a customer owes before a payment is saved, which udhaar entries it clears, and what is
// left after. Pure functions over the saved rows; the conversation and the Mila button use them alike.
import { nameKey, type ServiceJob } from "./services";
import type { LineItem } from "./items";
import { timeOf } from "./when";

/** One udhaar entry that is not fully paid yet. */
export interface OpenEntry {
  id: string;
  date: string;
  time?: string;
  charged: number;
  left: number;
  items?: LineItem[];
}
/** What a payment does to one entry. */
export interface Cleared extends OpenEntry { use: number }

export interface PaybackPlan {
  /** What he owed before this payment. */
  before: number;
  /** What he will owe after it. */
  after: number;
  /** The entries it pays, in the order they are cleared. */
  cleared: Cleared[];
  /** The payment was more than he owed (by this much). */
  over: number;
}

type When = { date: string; time?: string; created_at?: string; id: string };
const byWhen = (a: When, b: When) => a.date.localeCompare(b.date) || (timeOf(a) ?? "").localeCompare(timeOf(b) ?? "") || a.id.localeCompare(b.id);

/**
 * What is left on each udhaar entry. A payment that names the entries it was for pays those first; the
 * rest of it, and every payment that names none, pays the oldest entries first.
 */
export function creditLeft(rows: ServiceJob[]): Map<string, number> {
  const out = new Map<string, number>();
  const byName = new Map<string, ServiceJob[]>();
  for (const j of rows) byName.set(nameKey(j.name), [...(byName.get(nameKey(j.name)) ?? []), j]);
  for (const list of byName.values()) {
    const given = list.filter((j) => j.charged != null).sort(byWhen);
    const left = new Map(given.map((j) => [j.id, j.charged ?? 0]));
    let pool = 0;
    for (const p of list.filter((j) => j.received != null).sort(byWhen)) {
      let money = p.received ?? 0;
      for (const id of p.settles ?? []) {
        const l = left.get(id);
        if (l == null || money <= 0) continue;
        const use = Math.min(l, money);
        left.set(id, l - use);
        money -= use;
      }
      pool += money;
    }
    for (const j of given) {
      const l = left.get(j.id) ?? 0;
      const use = Math.min(pool, l);
      left.set(j.id, l - use);
      pool -= use;
    }
    for (const [id, l] of left) out.set(id, l);
  }
  return out;
}

/** His udhaar entries with something still to pay, oldest first. */
export function openEntries(rows: ServiceJob[], name: string): OpenEntry[] {
  const key = nameKey(name);
  const mine = rows.filter((j) => nameKey(j.name) === key);
  const left = creditLeft(mine);
  return mine
    .filter((j) => j.charged != null && (left.get(j.id) ?? 0) > 0)
    .sort(byWhen)
    .map((j) => ({ id: j.id, date: j.date, ...(timeOf(j) ? { time: timeOf(j)! } : {}), charged: j.charged!, left: left.get(j.id)!, ...(j.items?.length ? { items: j.items } : {}) }));
}

/** What a payment of `amount` clears: the chosen entries first, then the oldest others. */
export function planPayback(amount: number, open: OpenEntry[], chosen: string[] = []): PaybackPlan {
  const before = open.reduce((a, e) => a + e.left, 0);
  const order = [...chosen.map((id) => open.find((e) => e.id === id)).filter((e): e is OpenEntry => !!e), ...open.filter((e) => !chosen.includes(e.id))];
  let money = amount;
  const cleared: Cleared[] = [];
  for (const e of order) {
    if (money <= 0) break;
    const use = Math.min(e.left, money);
    cleared.push({ ...e, use });
    money -= use;
  }
  return { before, after: Math.max(0, before - amount), cleared, over: Math.max(0, amount - before) };
}

// ---------------------------------------------------------------- the person

const TITLE = /(^|\s)(bhai|bhaiya|bhaiyya|bhau|ji|jee|seth|sir|saheb|sahab|anna|akka|tai|didi|mama|kaka|जी|भाई|भैया|भाऊ|सेठ|साहब|ताई|दीदी|काका|मामा|ಅಣ್ಣ|ಅಕ್ಕ|அண்ணா|அக்கா|అన్న|అక్క|గారు)(?=\s|$)/gu;
const plain = (s: string) => nameKey(s.replace(TITLE, " ").replace(/\s+/g, " ").trim() || s);

function distance(a: string, b: string): number {
  const d = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = d[0];
    d[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const keep = d[j];
      d[j] = Math.min(d[j] + 1, d[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = keep;
    }
  }
  return d[b.length];
}
const near = (a: string, b: string) => {
  const n = Math.min(a.length, b.length);
  const allowed = n >= 8 ? 2 : n >= 5 ? 1 : 0;
  return distance(a, b) <= allowed;
};

/**
 * Which of her customers this name is: the same name first ("Rushikesh"), then the same without "bhai/ji",
 * the same first name ("Rushikesh Patil"), or one sound off ("Rishikesh"). Several close ones: all of them,
 * so she is asked.
 */
export function matchCustomer<T extends { name: string }>(name: string, customers: T[]): T[] {
  const k = nameKey(name);
  const same = customers.filter((c) => nameKey(c.name) === k);
  if (same.length) return same;
  const p = plain(name);
  const titled = customers.filter((c) => plain(c.name) === p);
  if (titled.length) return titled;
  const first = p.split(" ")[0];
  const firstHits = first.length > 2 ? customers.filter((c) => plain(c.name).split(" ")[0] === first) : [];
  if (firstHits.length) return firstHits;
  return customers.filter((c) => near(plain(c.name).split(" ")[0], first) || near(plain(c.name), p));
}

// ---------------------------------------------------------------- "which one?"

const ORDINAL: Record<string, number> = {
  pehla: 0, pahla: 0, pehle: 0, pehli: 0, first: 0, ek: 0, "पहला": 0, "पहली": 0, "पहिला": 0, "पहिली": 0,
  doosra: 1, dusra: 1, doosri: 1, dusri: 1, second: 1, do: 1, "दूसरा": 1, "दूसरी": 1, "दुसरा": 1, "दुसरी": 1,
  teesra: 2, tisra: 2, teesri: 2, tisri: 2, third: 2, teen: 2, "तीसरा": 2, "तीसरी": 2, "तिसरा": 2, "तिसरी": 2,
  chautha: 3, chauthi: 3, fourth: 3, "चौथा": 3, "चौथी": 3,
  "ಮೊದಲನೆಯದು": 0, "ಮೊದಲ": 0, "ಎರಡನೆಯದು": 1, "ಮೂರನೆಯದು": 2, "முதல்": 0, "முதலாவது": 0, "இரண்டாவது": 1, "மூன்றாவது": 2,
  "మొదటిది": 0, "మొదటి": 0, "రెండవది": 1, "మూడవది": 2,
};
const ALL = /(^|\s)(sab|sabhi|saare|sare|saara|sara|poora|pura|puri|poori|all|everything|both|dono|सब|सभी|सारे|पूरा|पूरी|दोनों|सगळे|सगळं|दोन्ही|ಎಲ್ಲಾ|எல்லாம்|అన్నీ)(?=\s|$)/u;
const LAST = /(^|\s)(last|aakhri|akhri|aakhiri|latest|naya|nayi|wala naya|आखिरी|नया|नयी|शेवटचा)(?=\s|$)/u;

/**
 * Her answer to "kaunsa?": "doosra", "2", "chai wala", "10 tarikh wala", "aakhri", or "sab" (oldest first).
 * The index of the entry, "all", or null when it is not clear.
 */
export function pickEntry(text: string, open: OpenEntry[], today: Date = new Date()): number | "all" | null {
  const t = text.toLowerCase().replace(/[.?!।,]/g, " ").replace(/\s+/g, " ").trim();
  if (!t) return null;
  if (ALL.test(t)) return "all";
  const num = t.match(/^(?:no\.?\s*|number\s*|नंबर\s*)?(\d)(?:\s*(?:wala|vala|वाला|nambar|number))?$/);
  if (num) { const i = Number(num[1]) - 1; if (i >= 0 && i < open.length) return i; }
  for (const w of t.split(" ")) if (w in ORDINAL) return ORDINAL[w] < open.length ? ORDINAL[w] : null;
  if (LAST.test(t)) return open.length - 1;
  // "10 tarikh wala", "8 wala": the day of the month.
  const day = t.match(/(\d{1,2})\s*(?:tarikh|tareekh|tarik|तारीख|ತಾರೀಖು|தேதி|తేదీ|wala|vala|वाला|ko|को)?/);
  if (day) {
    const hits = open.map((e, i) => (Number(e.date.slice(8, 10)) === Number(day[1]) ? i : -1)).filter((i) => i >= 0);
    if (hits.length === 1) return hits[0];
  }
  // "kal wala", "aaj wala"
  const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const y = new Date(today); y.setDate(y.getDate() - 1);
  const rel = /(^|\s)(kal|कल|yesterday)(\s|$)/.test(t) ? iso(y) : /(^|\s)(aaj|आज|today)(\s|$)/.test(t) ? iso(today) : null;
  if (rel) {
    const hits = open.map((e, i) => (e.date === rel ? i : -1)).filter((i) => i >= 0);
    if (hits.length === 1) return hits[0];
  }
  // "chai wala", "vada pav": an item only one entry has.
  const words = t.split(" ").filter((w) => w.length > 2 && !/^(wala|vala|wali|vali|वाला|वाली|ka|ki|ke|for|the)$/.test(w));
  const hits = open.map((e, i) => (e.items?.some((it) => words.some((w) => nameKey(it.name).split(" ").some((p) => p === nameKey(w) || (p.length > 3 && p.startsWith(nameKey(w)))))) ? i : -1)).filter((i) => i >= 0);
  if (hits.length === 1) return hits[0];
  // "70 wala": the amount of only one entry.
  const amt = t.match(/(\d{2,})/);
  if (amt) {
    const a = Number(amt[1]);
    const byAmt = open.map((e, i) => (e.charged === a || e.left === a ? i : -1)).filter((i) => i >= 0);
    if (byAmt.length === 1) return byAmt[0];
  }
  return null;
}
