// Who did she mean? Her words for a person ("Abhisek", "Abhi bhai", "अभिषेक", "ಅಭಿಷೇಕ್", "Sharma ji", "usne")
// matched to the people in her diary, with a score for every candidate and a decision:
//   match  - one clear winner: use it and say the name back
//   ask    - close but not sure ("Abhishek? Haan ya na"), or two equally close ("Ramesh doodhwala ya Rajesh driver?")
//   new    - nobody close: ask before opening a new khaata (never created silently when someone is close)
//
// Ranking: an exact name or alias > the same sound key > close sound (Jaro-Winkler) > a nickname / first part
// ("Abhi") > a surname ("Sharma ji"), plus a small boost for the person the conversation is about.
// What she confirms is remembered per profile: "Abhi bhai" = Abhishek next time (an alias), and "alag hai"
// (a different person) is never suggested again for the same words.
import { comparable } from "./normalize";

// ---------------------------------------------------------------- the sound key

/** Honorifics and relation words around a name: dropped before matching ("Ramesh bhai" = "Ramesh"). */
const HONORIFIC = new Set(("ji jee jii bhai bhaiya bhaiyya bhaiyaa didi di tai kaka kaku sahab saheb saab sir madam maam aunty anti uncle " +
  "anna akka amma appa garu gaaru avaru avare seth sethji babu bhau dada mama mami chacha chachi bhabhi bhabi beta bhaisahab mr mrs ms shri sri smt " +
  "जी भाई भैया दीदी ताई काका काकू साहब साहेब सर मैडम आंटी अंकल अन्ना अक्का सेठ बाबू दादा मामा चाचा भाभी श्री " +
  "ಅವರು ಅವರ ಅಣ್ಣ ಅಕ್ಕ ಸರ್ ಮೇಡಂ ಜೀ அண்ணா அக்கா சார் மேடம் ஜி గారు అన్న అక్క సార్ మేడమ్ జీ").split(" "));
/** Case markers and fillers spoken with a name ("Ramesh ko", "Sharma ji ne", "Abhishek ka"). */
const MARKER = new Set(("ne ko se ka ki ke kaa kii pe par wala wali wale waala waali waale vala vali vale ka hisaab hisab khata " +
  "ने को से का की के पे पर वाला वाली वाले").split(" "));
/** Words that describe a person rather than name them: kept as a descriptor ("Ramesh doodhwala", "Rajesh driver"). */
const DESCRIPTOR = /(wala|wali|wale|waala|waali|vala|vali|वाला|वाली|वाले)$|^(driver|dhobi|mali|maali|plumber|electrician|bijliwala|maid|bai|tailor|darzi|darji|painter|mechanic|teacher|master|masterji|tenant|kirayedar|grahak|customer|neighbour|padosi|mistri|carpenter|watchman|guard|chowkidar|ड्राइवर|धोबी|माली|दर्जी|मिस्त्री|पड़ोसी|किरायेदार)$/i;
/** Pronouns that point at the person the conversation is about. */
export const PRONOUNS = new Set(("usne uska uski uske unka unki unke unhone use usko unko unhe usse isne iska iski iske inka inki inke inhone ise isko " +
  "he she him her his their them " +
  "उसने उसका उसकी उसके उनका उनकी उनके उन्होंने उसे उसको उनको उन्हें इसने इसका इसकी त्याने तिने त्याचे तिचे त्यांचे त्याला तिला " +
  "ಅವನು ಅವಳು ಅವರು ಅವನ ಅವಳ ಅವರ ಅವನಿಗೆ ಅವಳಿಗೆ ಅವರಿಗೆ அவன் அவள் அவர் அவரு அவங்க அவனுக்கு அவளுக்கு அவருக்கு వాడు ఆమె ఆయన అతను వాళ్ళు అతని ఆమెకు అతనికి").split(" "));

/**
 * The sound key of one word: the same for every spelling and script of a name.
 * bh->b (all aspirates lose the h), sh/ṣ->s, aa->a, ee->i, oo->u, w->v, z->j, double letters single, final "a" dropped.
 * Abhishek, Abishek, Abhisek, अभिषेक, ಅಭಿಷೇಕ್ -> "abisek".
 */
export function soundKey(word: string): string {
  let k = comparable(word.toLowerCase()).replace(/[^a-z]/g, "");
  k = k.replace(/sh/g, "s").replace(/([kgcjtdpb])h/g, "$1").replace(/ph/g, "f").replace(/x/g, "ks").replace(/ck/g, "k")
    .replace(/ay$/, "ai").replace(/ey$/, "e").replace(/y$/, "i")
    .replace(/(.)\1+/g, "$1");
  if (k.length > 3) k = k.replace(/a$/, "");
  return k;
}

export interface Spoken { words: string[]; key: string; descriptor: string | null; pronoun: boolean }

/** Her words for a person, cleaned: honorifics and case markers out, a descriptor kept aside. */
export function spokenName(said: string): Spoken {
  const raw = said.toLowerCase().replace(/[?.!।,"“”]/g, " ").split(/\s+/).filter(Boolean);
  if (raw.length && raw.every((w) => PRONOUNS.has(w) || MARKER.has(w))) return { words: [], key: "", descriptor: null, pronoun: raw.some((w) => PRONOUNS.has(w)) };
  let descriptor: string | null = null;
  const words: string[] = [];
  for (const w of raw) {
    if (HONORIFIC.has(w) || MARKER.has(w) || PRONOUNS.has(w)) continue;
    if (DESCRIPTOR.test(w) && words.length) { descriptor = w; continue; }
    words.push(w);
  }
  return { words, key: words.map(soundKey).filter(Boolean).join(" "), descriptor, pronoun: false };
}

// ---------------------------------------------------------------- similarity

/** Jaro-Winkler similarity, 0..1 (1 = same). */
export function jaroWinkler(a: string, b: string): number {
  if (a === b) return 1;
  if (!a.length || !b.length) return 0;
  const range = Math.max(0, Math.floor(Math.max(a.length, b.length) / 2) - 1);
  const am = new Array(a.length).fill(false), bm = new Array(b.length).fill(false);
  let m = 0;
  for (let i = 0; i < a.length; i++) {
    for (let j = Math.max(0, i - range); j < Math.min(b.length, i + range + 1); j++) {
      if (bm[j] || a[i] !== b[j]) continue;
      am[i] = bm[j] = true; m++; break;
    }
  }
  if (!m) return 0;
  let t = 0, k = 0;
  for (let i = 0; i < a.length; i++) {
    if (!am[i]) continue;
    while (!bm[k]) k++;
    if (a[i] !== b[k]) t++;
    k++;
  }
  const jaro = (m / a.length + m / b.length + (m - t / 2) / m) / 3;
  let p = 0;
  while (p < 4 && p < a.length && p < b.length && a[p] === b[p]) p++;
  return jaro + p * 0.1 * (1 - jaro);
}

// ---------------------------------------------------------------- the people and what she taught the app

export interface Person {
  id: string;
  /** The name shown in her diary. */
  name: string;
  /** Other names for the same person (other scripts, nicknames, what she confirmed). */
  aliases: string[];
  /** "doodhwala", "driver", "tenant": said in a question that has two close names. */
  descriptor?: string | null;
  /** Where this person lives in the diary (a house / tenant / customer / someone she pays). */
  kind?: "house" | "tenant" | "customer" | "person";
}

export interface NameMemory {
  /** heard sound key -> person id, learned when she said yes to "Abhishek?" */
  aliases: Record<string, string>;
  /** "heard key|person id": she said this is someone else ("alag hai"). */
  notSame: string[];
}
export const emptyMemory = (): NameMemory => ({ aliases: {}, notSame: [] });

export interface Candidate { id: string; name: string; score: number; why: string; descriptor?: string | null }
export interface Resolution {
  heard: string;
  key: string;
  decision: "match" | "ask" | "new" | "none";
  confidence: "high" | "medium" | "low";
  best: Candidate | null;
  /** Two close candidates: ask with both (and their descriptors). */
  second: Candidate | null;
  candidates: Candidate[];
  descriptor: string | null;
  why: string;
}

export const HIGH = 0.92;
export const MEDIUM = 0.8;
const GAP = 0.06;

function scorePerson(s: Spoken, p: Person, mem: NameMemory): Candidate | null {
  if (!s.key) return null;
  if (mem.notSame.includes(`${s.key}|${p.id}`)) return null;
  const names = [p.name, ...p.aliases].filter((n) => n && n.trim());
  const keys = names.map((n) => spokenName(n).key).filter(Boolean);
  const heard = s.key;
  const said = s.words.join(" ");
  let score = 0, why = "";
  const take = (v: number, w: string) => { if (v > score) { score = v; why = w; } };
  if (mem.aliases[heard] === p.id) take(1, "learned");
  if (names.some((n) => n.toLowerCase().replace(/\s+(ji|jee|जी)$/i, "").trim() === said)) take(1, "exact");
  for (const k of keys) {
    if (k === heard) take(0.97, "same sound");
    const kw = k.split(" "), hw = heard.split(" ");
    // "Abhishek" for "Abhishek Kumar": the first name
    if (hw.length === 1 && kw.length > 1 && kw[0] === hw[0]) take(0.93, "first name");
    // "Sharma ji" for "Rakesh Sharma": the surname
    if (hw.length === 1 && kw.length > 1 && kw[kw.length - 1] === hw[0]) take(0.86, "surname");
    // "Abhi" for "Abhishek": a nickname (the start of the name, 3+ letters)
    if (hw.length === 1 && hw[0].length >= 3 && kw[0].length > hw[0].length + 1 && kw[0].startsWith(hw[0])) take(0.84, "nickname");
    // close sound, whole name or first names
    const jw = Math.max(jaroWinkler(k, heard), hw.length === 1 ? jaroWinkler(kw[0], hw[0]) : 0);
    if (jw >= 0.84) take(Math.min(0.95, jw * 0.96), "sounds like");
  }
  if (!score) return null;
  // "Ramesh doodhwala" when she has a Ramesh doodhwala: the descriptor confirms
  if (s.descriptor && p.descriptor && soundKey(s.descriptor) === soundKey(p.descriptor)) score = Math.min(1, score + 0.05);
  return { id: p.id, name: p.name, score: Math.round(score * 1000) / 1000, why, descriptor: p.descriptor ?? null };
}

/**
 * Who she meant. `recent` = ids of the people the conversation was just about (most recent first): a small boost,
 * and the answer to "usne / uska / him".
 */
export function resolvePerson(said: string | null | undefined, people: Person[], mem: NameMemory = emptyMemory(), recent: string[] = []): Resolution {
  const s = spokenName(said ?? "");
  const base = { heard: said ?? "", key: s.key, descriptor: s.descriptor };
  if (s.pronoun || (!s.key && recent.length)) {
    const p = people.find((x) => x.id === recent[0]);
    if (p) {
      const c = { id: p.id, name: p.name, score: 0.95, why: "the person just talked about", descriptor: p.descriptor ?? null };
      return { ...base, decision: "match", confidence: "high", best: c, second: null, candidates: [c], why: `"${said}" = ${p.name}, the person the conversation is about` };
    }
  }
  if (!s.key) return { ...base, decision: "none", confidence: "low", best: null, second: null, candidates: [], why: "no name in her words" };
  const cands = people.map((p) => scorePerson(s, p, mem)).filter((c): c is Candidate => !!c);
  for (const c of cands) { const i = recent.indexOf(c.id); if (i >= 0 && i < 3) c.score = Math.min(1, Math.round((c.score + 0.03 - i * 0.01) * 1000) / 1000); }
  cands.sort((a, b) => b.score - a.score);
  const [best, second] = cands;
  if (!best || best.score < MEDIUM) {
    return { ...base, decision: "new", confidence: "low", best: best ?? null, second: null, candidates: cands.slice(0, 5), why: best ? `closest is ${best.name} (${best.score}), too far: ask before a new khaata` : "nobody in the diary sounds like this: ask before a new khaata" };
  }
  const close = second && second.score >= MEDIUM && best.score - second.score < GAP ? second : null;
  if (close) {
    return { ...base, decision: "ask", confidence: "medium", best, second: close, candidates: cands.slice(0, 5), why: `${best.name} (${best.score}) and ${close.name} (${close.score}) are equally close: ask which` };
  }
  if (best.score >= HIGH) {
    return { ...base, decision: "match", confidence: "high", best, second: null, candidates: cands.slice(0, 5), why: `${best.name}: ${best.why} (${best.score})` };
  }
  return { ...base, decision: "ask", confidence: "medium", best, second: null, candidates: cands.slice(0, 5), why: `${best.name} is close (${best.why}, ${best.score}) but not sure: ask` };
}

// ---------------------------------------------------------------- learning

/** She said yes to "Abhishek?" after saying "Abhi bhai": next time "Abhi bhai" is Abhishek at once. */
export function learnAlias(mem: NameMemory, heard: string, personId: string): NameMemory {
  const key = spokenName(heard).key;
  if (!key) return mem;
  return { aliases: { ...mem.aliases, [key]: personId }, notSame: mem.notSame.filter((x) => x !== `${key}|${personId}`) };
}

/** She said "alag hai" / "nahi, doosra": these words never mean that person again. */
export function learnNotSame(mem: NameMemory, heard: string, personId: string): NameMemory {
  const key = spokenName(heard).key;
  if (!key) return mem;
  const pair = `${key}|${personId}`;
  const aliases = { ...mem.aliases };
  if (aliases[key] === personId) delete aliases[key];
  return { aliases, notSame: mem.notSame.includes(pair) ? mem.notSame : [...mem.notSame, pair].slice(-200) };
}
