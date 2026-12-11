import { credit } from "./replies/credit";
import { normalize, comparable } from "./normalize";
import { findNumbers, formatINR, isMoneyRun, spokenNumber } from "./numbers";
import { resolveDate } from "./dates";
import type { ScreenLang } from "./types";
import { southernScript } from "./langs";
import type { PhraseFn } from "./phrases";
import { itemsSum, itemsText, type LineItem } from "./items";

export interface ServiceRow {
  name: string;
  charged: number | null;
  received: number | null;
  unspecified: number | null;
  /** What was taken, sold or done, item by item (2 × Bun maska, 1 × Chai). The amounts above stay the totals. */
  items?: LineItem[];
  /** A payment back: the udhaar entries (ids) it was for, paid first. Others are paid oldest first. */
  settles?: string[];
}
export interface ServiceBatch {
  id: string;
  date: string;
  raw: string;
  language: ScreenLang;
  rows: ServiceRow[];
  /** Credit book (udhaar): "price" is credit she gave, "received" is what came back. Read back as udhaar. */
  credit?: boolean;
  /** The item prices add up to this, not to the total she said: the read-back mentions it. */
  mismatch?: number;
  /** The amount was not said: the next number she says goes in this column. */
  ask?: "charged" | "received";
  /** A cash sale from the shop ("3 samosa li, 60 diye"), not a repair job. */
  sale?: boolean;
  /** A clock time she said ("shaam 5 baje"); otherwise the moment she confirms is used. */
  time?: string;
  /** A payment back, looked up against what he owes: shown on the card and read back before saving. */
  payback?: PaybackView;
  /** "Sab chuka diya": no amount said; it is everything he owes. */
  payAll?: boolean;
}
/** What a payment back does, for the read-back and the draft card. */
export interface PaybackView {
  before: number;
  after: number;
  cleared: { id: string; date: string; time?: string; charged: number; left: number; use: number; items?: LineItem[] }[];
  /** She said more than he owed; the amount was brought down to what he owed. */
  said?: number;
  /** Several entries are open and she picked one (or "sab"): no need to ask again. */
  picked?: boolean;
  /** Waiting for her to say which entry the money is for: these are the open ones. */
  choose?: { id: string; date: string; time?: string; charged: number; left: number; items?: LineItem[] }[];
  /** He owed nothing (or is not in the book). */
  none?: boolean;
}
export interface ServiceJob extends ServiceRow {
  id: string;
  date: string;
  raw: string;
  /** When it happened, "HH:MM" 24-hour: the time she said, or the moment she confirmed it (today). */
  time?: string;
  /** When it was written down; missing on rows saved before Phase 2. */
  created_at?: string;
  /** Credit book (udhaar): charged = credit given, received = paid back. Missing on older rows. */
  credit?: boolean;
  /** A cash sale (bought and paid), not a repair job. */
  sale?: boolean;
  /** Taken back by her: kept (with her words) and restorable, but counted nowhere. */
  deleted?: boolean;
  /** What happened to it after it was saved: deleted, restored. */
  history?: { at: string; note: string }[];
}

export function validMoney(n: unknown): n is number {
  return typeof n === "number" && Number.isSafeInteger(n) && n >= 0;
}
export function completeRow(r: ServiceRow): boolean {
  return !!r.name.trim() && r.unspecified === null &&
    (validMoney(r.charged) || validMoney(r.received)) &&
    [r.charged, r.received].every(n => n === null || validMoney(n));
}
/**
 * "Nahi, 50" with one entry on screen (blueprint Screen 09): the new amount replaces that entry's amount, in the
 * column it already had (udhaar given stays udhaar, money received stays received), unless she names the column
 * ("50 mile"). Only a short reply counts; a longer sentence is something else. null = not this kind of correction.
 */
export function amendOneRow(batch: ServiceBatch, amount: number | null, kind: "charged" | "received" | "unspecified", words: number): ServiceBatch | null {
  if (batch.rows.length !== 1 || amount == null || words > 5 || batch.payback) return null;
  const row = batch.rows[0];
  const field = kind !== "unspecified" ? kind : row.charged !== null ? "charged" : row.received !== null ? "received" : "unspecified";
  if (row[field] === amount) return null;
  const sum = itemsSum(row.items);
  const next: ServiceRow = field === "unspecified" ? { ...row, unspecified: amount } : { ...row, unspecified: null, [field]: amount };
  return { ...batch, rows: [next], mismatch: sum != null && field === "charged" && sum !== amount ? sum : undefined };
}
export function languageOf(s: string, fallback: ScreenLang): ScreenLang {
  const south = southernScript(s);
  if (south) return south;
  if (/किती|मिळ|उचल|आजचे|केले|झाल|आहे|माझ|पैसे आले|\b(kiti|milale|majhe)\b/i.test(s)) return "mr";
  if (/कितन|मिले|किया|हुआ|रुपये मिले|\b(kitn[aei]|mila|mile|hua|batao)\b/i.test(s)) return "hi";
  if (/\b(what|how much|did|received|charged|paid|price|outstanding|show me)\b/i.test(s)) return "en";
  return fallback;
}
export const isQuestion = (s: string) => /[?？]|^did\b|\b(what|how much|how many|which|show|tell|retrieve|find|dikhao|kitn\w*|kiti|batao|bataiye)\b|कित[नीत]|कितना|बताओ|दिखाओ|दिखाइए|दाखव|सांग|क्या|काय|\bkya\b|ಎಷ್ಟು|ಏನು|ಯಾವ|ತೋರಿಸು|ಹೇಳಿ|எவ்வளவு|எவ்ளோ|என்ன|எந்த|காட்டு|சொல்லுங்க|ఎంత|ఏమి|ఏం|ఏ |చూపించు|చెప్పండి/i.test(s);

const paid = /\b(paid|received|mila|mile|milale|got)\b|मिल[ेाी]|मिळाल[ेी]|जमा|ಸಿಕ್ಕ|ಬಂತು|ಕೊಟ್ಟರು|கிடைச்ச|கிடைத்த|வந்தது|వచ్చింది|ఇచ్చారు/i;
const price = /\b(charged?|price|cost|rate|daam|kimat)\b|कीमत|किंमत|शुल्क|दाम|दर|ಬೆಲೆ|ಚಾರ್ಜ್|விலை|சார்ஜ்|ధర|చార్జ్/iu;
export function moneyKind(s: string): "charged" | "received" | "unspecified" {
  return paid.test(s) ? "received" : price.test(s) ? "charged" : "unspecified";
}

// Orthographic aliases only. All other names come from the user's records.
const variants = [["activa", "अ‍ॅक्टिव्हा", "ॲक्टिव्हा", "एक्टिवा", "ऐक्टिवा", "अॅक्टिवा", "अ‍ॅक्टिवा"], ["splendor", "splendour", "स्प्लेंडर", "स्प्लें डोर", "स्प्लेंडर"], ["royal enfield", "रॉयल एनफील्ड", "रॉयल एनफ़ील्ड"]];
function baseName(s: string) {
  return normalize(s.replace(/[\u200c\u200d]/g, "")).split(" ").map(comparable).join(" ");
}
export function nameKey(s: string) {
  const key = baseName(s.replace(/(?:ाचे|ा[चस]ाठी|च्या|चे|चा|ची|ला)$/u, m => m.startsWith("ा") ? "ा" : ""));
  return variants.find(group => group.some(alias => baseName(alias) === key))?.[0] ?? key;
}
/**
 * The same person, whatever the script or spelling: "Abhishek" = "अभिषेक" = "ಅಭಿಷೇಕ್" = "abhishek ji".
 * (Not "Sharma" = "Sharma aunty": the whole name must match.)
 */
export function sameName(a: string, b: string): boolean {
  const bare = (s: string) => s.trim().replace(/[\s,]+(ji|jee|जी|ಜಿ|ಅವರು|ಅವರ|ஜி|గారు)$/iu, "");
  // ऋ is read "ri" but names with it are spelt "Ru" as often ("ऋषिकेश" = Rushikesh / Rishikesh).
  const key = (s: string) => nameKey(bare(s)).replace(/(^| )r[iu](?=[^aeiou ])/g, "$1r");
  const ka = key(a), kb = key(b);
  return !!ka && ka === kb;
}
export function mentions(text: string, name: string) {
  const words = normalize(text).split(" ");
  const count = normalize(name).split(" ").length;
  return words.some((_, i) => nameKey(words.slice(i, i + count).join(" ")) === nameKey(name));
}

const filler = new Set("i they me for the paid received charged price cost is was it s rs of and about around today yesterday aaj kal ke ka ki ko ne se nahi got रुपये रुपए के का की को ने से आज कल नहीं चे चा ची पैसे मिळाले साठी on I मैंने मुझे मला".toLowerCase().split(" "));
export function parseServices(raw: string): ServiceRow[] | null {
  if (isQuestion(raw) || /advance|एडवांस|उचल|अग्रिम|salary|वेतन|नया घर|naya ghar|extra|एक्स्ट्रा|ज्यादा/i.test(raw)) return null;
  const sharedReceipt = /i received these amounts|मुझे ये रकम|मला मिळालेल्या/i.test(raw);
  const body = raw.replace(/\b\d{4}-\d{2}-\d{2}\b/g, "").replace(/^(?:.*?(?:ठीक कीं|ठीक किए|दुरुस्त केल्या|repaired today))\s*[।:,.]?\s*/iu, "")
    .replace(/i received these amounts[:\s]*/i, "").replace(/(?<=\d),(?=\d{2,3}(?:\D|$))/g, "");
  const parts = body.split(/\s*(?:[,;।]|\s+(?:and|aur|और|आणि)\s+)\s*/iu).filter(Boolean);
  // Recognizers often omit a comma between jobs. Keep the trailing payment verb
  // with its own amount, then start the next row at the following name.
  const clauses = parts.flatMap(part => {
    const words = normalize(part).split(" ");
    const amounts = findNumbers(words);
    if (amounts.length < 2) return [part];
    const cuts = [0];
    for (const amount of amounts.slice(0, -1)) {
      let i = amount.end + 1;
      while (i < words.length && /^(mile|mila|मिले|मिळाले|rupees|रुपये)$/.test(words[i])) i++;
      cuts.push(i);
    }
    return cuts.map((start, i) => words.slice(start, cuts[i + 1] ?? words.length).join(" "));
  });
  const rows: ServiceRow[] = [];
  for (const clause of clauses) {
    const words = normalize(clause).split(" ");
    const numbers = findNumbers(words).filter(n => isMoneyRun(words, n)); // "ek hafta" is not ₹1
    if (!numbers.length) {
      const zero = words.findIndex(w => /^(0|zero|शून्य)$/.test(w));
      if (zero >= 0) numbers.push({ start: zero, end: zero, value: 0, hasDigits: true, hasMultiplier: false });
    }
    if (numbers.length !== 1) return null;
    const run = numbers[0];
    let label = words.slice(0, run.start).filter(w => w !== "₹" && !filler.has(w)).join(" ");
    if (!label && /\bfor\s+/i.test(clause)) label = clause.split(/\bfor\s+/i).pop()!.trim();
    const kind = moneyKind(clause);
    if (!label && rows.length && kind !== "unspecified" && rows[rows.length - 1][kind] === null) {
      rows[rows.length - 1][kind] = run.value;
      continue;
    }
    if ((!label && kind === "unspecified") || !validMoney(run.value)) return null;
    const name = label.replace(/^\p{Ll}/u, c => c.toUpperCase());
    rows.push({ name, charged: null, received: null, unspecified: null, [kind]: run.value });
  }
  // In the Hindi/Marathi list construction, one trailing verb governs all the amounts.
  if (sharedReceipt || (/\s(?:मिले|मिळाले|mile)[।.!\s]*$/i.test(body) && rows.every(r => r.charged === null))) {
    for (const row of rows) if (row.unspecified !== null) { row.received = row.unspecified; row.unspecified = null; }
  }
  return rows.length ? rows : null;
}

export const copy = {
  service: { en: "Service jobs", hi: "Service kaam", mr: "सेवेची कामे", kn: "ಸೇವಾ ಕೆಲಸಗಳು", ta: "சேவை வேலைகள்", te: "సేవా పనులు" },
  name: { en: "Job or item", hi: "Kaam ya item", mr: "काम किंवा वस्तू", kn: "ಕೆಲಸ ಅಥವಾ ವಸ್ತು", ta: "வேலை அல்லது பொருள்", te: "పని లేదా వస్తువు" },
  charged: { en: "Price", hi: "कीमत", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" },
  received: { en: "Received", hi: "मिले", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" },
  unspecified: { en: "Price or receipt?", hi: "कीमत या मिले हुए पैसे?", mr: "किंमत की मिळाले?", kn: "ಬೆಲೆಯೋ, ಸಿಕ್ಕ ಹಣವೋ?", ta: "விலையா, கிடைத்த பணமா?", te: "ధరా, వచ్చిన డబ్బా?" },
  total: { en: "Total", hi: "कुल", mr: "एकूण", kn: "ಒಟ್ಟು", ta: "மொத்தம்", te: "మొత్తం" },
  add: { en: "Add job", hi: "Kaam jodein", mr: "काम जोडा", kn: "ಕೆಲಸ ಸೇರಿಸಿ", ta: "வேலையைச் சேர்", te: "పని చేర్చు" },
  review: { en: "Review jobs", hi: "Kaam jaanchein", mr: "कामे तपासा", kn: "ಕೆಲಸಗಳನ್ನು ನೋಡಿ", ta: "வேலைகளைப் பாருங்கள்", te: "పనులు చూడండి" },
  history: { en: "Service history", hi: "Pichhle kaam", mr: "कामांचा इतिहास", kn: "ಸೇವೆಯ ಇತಿಹಾಸ", ta: "சேவை வரலாறு", te: "సేవ చరిత్ర" },
  edit: { en: "Edit", hi: "Badlein", mr: "बदला", kn: "ಬದಲಿಸಿ", ta: "மாற்று", te: "మార్చు" },
  date: { en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" },
};
/** The Hinglish screen is written in Latin letters; spoken Hindi keeps the Devanagari words in copy above. */
const SCREEN_HI = { charged: "Keemat", received: "Mile", unspecified: "Keemat ya mile hue paise?", total: "Kul" } as const;
export function copyWord(k: keyof typeof SCREEN_HI, l: ScreenLang, speech = false): string {
  return !speech && l === "hi" ? SCREEN_HI[k] : copy[k][l];
}
export function localized(fn: (l: ScreenLang, speech: boolean) => string, language: ScreenLang): PhraseFn {
  return l => ({ display: fn(l, false), en: fn("en", false), speech: fn(language, true), speechLang: language });
}
export function money(n: number, l: ScreenLang, speech: boolean) {
  return speech ? spokenNumber(n, l) + " " + ({ en: "rupees", hi: "रुपये", mr: "रुपये", kn: "ರೂಪಾಯಿ", ta: "ரூபாய்", te: "రూపాయలు" }[l]) : "₹" + formatINR(n);
}
export function batchPhrase(batch: ServiceBatch): PhraseFn {
  const one = batch.rows.length === 1 ? batch.rows[0] : null;
  const items = one?.items?.length ? one.items : undefined;
  // Items were named but no total: ask for the total, not "how much did he take?".
  if (one && items && one.name.trim() && one.charged == null && one.received == null && one.unspecified == null) return credit.total(batch.language);
  // A sale with items paid now, in full or in part: "Rushikesh ne 2 bun maska aur 1 chai li, ₹70 diye".
  if (one && items && one.name.trim() && one.charged != null && one.received != null) return credit.sold(one.name.trim(), items, one.charged, one.received, batch.language, batch.mismatch);
  if (batch.credit && one) {
    const name = one.name.trim();
    if (!name) return credit.who(batch.language);
    if (one.charged == null && one.received == null) return credit.howMuch(batch.ask === "received" ? null : name, batch.language);
    if (one.charged != null && one.received == null) return credit.took(name, one.charged, items, batch.language, batch.mismatch);
    if (one.received != null && one.charged == null) return credit.paid(name, one.received, batch.language);
  }
  if (one && batch.ask && one.charged == null && one.received == null && one.name.trim()) return credit.howMuch(null, batch.language);
  return localized((l, speech) => {
    const columns = ["charged", "received"] as const;
    const values = (r: ServiceRow) => columns.filter(k => r[k] !== null).map(k => money(r[k]!, l, speech) + " " + copyWord(k, l, speech));
    const label = (r: ServiceRow) => (r.items?.length ? `${r.name} (${itemsText(r.items, l, speech)})` : r.name);
    const text = batch.rows.map(r => [label(r), ...values(r), ...(r.unspecified !== null ? [money(r.unspecified, l, speech)] : [])].join(" · "));
    for (const k of columns) if (batch.rows.some(r => r[k] !== null))
      text.push(copyWord("total", l, speech) + " " + copyWord(k, l, speech) + " " + money(batch.rows.reduce((a, r) => a + (r[k] ?? 0), 0), l, speech));
    if (batch.rows.some(r => !r.name.trim())) {
      text.push({ en: "What is the job name?", hi: speech ? "काम का नाम क्या है?" : "Kaam ka naam kya hai?", mr: "कामाचे नाव काय आहे?", kn: "ಕೆಲಸದ ಹೆಸರೇನು?", ta: "வேலையின் பெயர் என்ன?", te: "పని పేరు ఏమిటి?" }[l]);
      return text.join(". ");
    }
    text.push(batch.rows.some(r => r.unspecified !== null) ? copyWord("unspecified", l, speech) : { en: "Is that right?", hi: speech ? "सही है?" : "Sahi hai?", mr: "बरोबर आहे का?", kn: "ಸರಿನಾ?", ta: "சரியா?", te: "సరేనా?" }[l]);
    return text.join(". ");
  }, batch.language);
}
export function serviceDate(s: string, today: Date) {
  return s.match(/\b\d{4}-\d{2}-\d{2}\b/)?.[0] ?? resolveDate(s, today).date;
}

