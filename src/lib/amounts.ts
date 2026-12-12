// How much did she say? The amount is read by the app's own rules from her words, never taken from the model alone:
//   - "500… nahi nahi, 300"           -> 300 (she corrected herself: the number after the correction)
//   - "5 packet doodh, 30 ka ek"      -> 150 (the app multiplies: 5 x 30)
//   - "usne aadha lauta diya"         -> half of what they owe (the app works it out from her records)
//   - "paanch-chhe sau", "500 ya 600" -> a range: ask which
//   - "thoda", "kuch", "lagbhag 500"  -> vague: ask
//   - "saath" (60) / "saat" (7), "pachees" / "pachaas", "fifteen" / "fifty": sound-alikes, always confirmed
// Amounts are whole rupees here; the records keep whole rupees (paise never appear in what she says).
import { normalize } from "./normalize";
import { findNumbers, formatINR, isMoneyRun, type NumberRun } from "./numbers";
import type { ScreenLang } from "./types";

const CORRECTION = new Set(("nahi nahin nai nhi no not sorry matlab galti galat wrong actually means " +
  "नहीं नही नाही मतलब सॉरी गलती चूक ಅಲ್ಲ ಇಲ್ಲ ಸಾರಿ இல்ல இல்லை அல்ல சாரி కాదు లేదు సారీ").split(" "));
const RANGE_GLUE = new Set("ya yaa or se to athva athwa ki या से किंवा ते ಅಥವಾ அல்லது లేదా".split(" "));
const PER = new Set("each per prati har pratyek every प्रति हर ಪ್ರತಿ ஒவ்வொரு ప్రతి".split(" "));
const UNIT = new Set(("ek 1 piece pcs pc packet pkt kilo kg litre liter ltr dozen darjan plate cup glass bottle bori bag thaila meter metre " +
  "एक पीस पैकेट किलो लीटर दर्जन प्लेट कप गिलास बोतल बोरी").split(" "));
const OF = new Set("ka ke ki kaa का के की चा ची चे".split(" "));
const CURRENCY_WORD = new Set("rs ₹ rupaye rupay rupee rupees rupya rupiya रुपये रुपए रुपया ರೂಪಾಯಿ ரூபாய் రూపాయలు".split(" "));
const HALF = new Set("aadha aadhe aadhi adha adhe adhi half आधा आधे आधी अर्धा अर्धे ಅರ್ಧ பாதி సగం".split(" "));
const ALL = new Set("poora pura poore pure poori puri saara sara saare sare full sab baaki baki पूरा पूरे सारा सारे सब बाकी पूर्ण ಪೂರ್ತಿ ಎಲ್ಲಾ முழு எல்லா మొత్తం అంతా".split(" "));
const QUARTER = new Set("chauthai chauthaai quarter चौथाई".split(" "));
const VAGUE = new Set(("thoda thode thodi thora kuch kuchh some few lagbhag around about approx approximately karib kareeb takreeban " +
  "थोड़ा थोड़े थोड़ी थोडा थोडे कुछ लगभग करीब तकरीबन जवळपास थोडे ಸ್ವಲ್ಪ ಸುಮಾರು கொஞ்சம் சுமார் కొంచెం సుమారు").split(" "));

export interface AmountReading {
  /** What the app reads as THE amount of this sentence (or clause); null = none, several, or ask. */
  value: number | null;
  how: "said" | "corrected" | "arithmetic" | "relative" | "several" | "range" | "vague" | "none";
  /** Every amount of money in her words, in order. */
  all: number[];
  corrected?: { from: number; to: number };
  arithmetic?: { qty: number; each: number; total: number };
  relative?: { fraction: number; word: string };
  range?: [number, number];
  vague?: string;
}

const tokensOf = (text: string) => normalize(text).split(" ").filter(Boolean);

/** A bare number word 1-9 ("paanch", "chhe") on its own. */
function unitWord(tok: string): number | null {
  if (/^\d/.test(tok)) return null;
  const r = findNumbers([tok]);
  return r.length === 1 && r[0].value >= 1 && r[0].value <= 9 && !r[0].hasMultiplier ? r[0].value : null;
}
function multiplierOf(tok: string): number | null {
  const r = findNumbers(["1", tok]);
  return r.length === 1 && r[0].hasMultiplier ? r[0].value : null;
}

/** Read the amount from her words. */
export function readAmount(text: string): AmountReading {
  const toks = tokensOf(text);
  const runs = findNumbers(toks);
  const money = runs.filter((r) => isMoneyRun(toks, r));
  const all = money.map((r) => r.value);
  const vagueWord = toks.find((t) => VAGUE.has(t));

  // "paanch chhe sau" (five-six hundred): two number words before one multiplier
  for (let i = 0; i + 2 < toks.length; i++) {
    const a = unitWord(toks[i]), b = unitWord(toks[i + 1]), m = multiplierOf(toks[i + 2]);
    if (a && b && m && b === a + 1) return { value: null, how: "range", all, range: [a * m, b * m] };
  }
  // "500 ya 600", "500-600", "500 se 600"
  for (let i = 0; i + 1 < money.length; i++) {
    const x = money[i], y = money[i + 1];
    const between = toks.slice(x.end + 1, y.start);
    if (between.every((t) => RANGE_GLUE.has(t) || CURRENCY_WORD.has(t)) && between.length <= 2 && y.value > x.value && y.value <= x.value * 2) {
      // "500 se 600" only when nothing else comes between (a name between = two amounts)
      return { value: null, how: "range", all, range: [x.value, y.value] };
    }
  }
  // "500… nahi nahi, 300": the number after the last correction word
  if (money.length >= 2) {
    let last = -1;
    for (let i = 1; i < money.length; i++) {
      const between = toks.slice(money[i - 1].end + 1, money[i].start);
      if (between.some((t) => CORRECTION.has(t)) && between.length <= 6) last = i;
    }
    if (last > 0) return { value: money[last].value, how: "corrected", all, corrected: { from: money[last - 1].value, to: money[last].value } };
  }
  // "5 packet doodh, 30 ka ek", "3 kilo chawal 40 rupaye kilo", "2 dozen ande, har ek 6"
  const ar = arithmetic(toks, runs);
  if (ar) return { value: ar.total, how: "arithmetic", all, arithmetic: ar };
  if (vagueWord) return { value: null, how: "vague", all, vague: vagueWord };
  if (money.length === 1) return { value: money[0].value, how: "said", all };
  if (money.length > 1) return { value: null, how: "several", all };
  // "aadha lauta diya", "poora de diya", "baaki sab": the app works it out from her records
  const half = toks.find((t) => HALF.has(t)), full = toks.find((t) => ALL.has(t)), quarter = toks.find((t) => QUARTER.has(t));
  if (half) return { value: null, how: "relative", all, relative: { fraction: 0.5, word: half } };
  if (quarter) return { value: null, how: "relative", all, relative: { fraction: 0.25, word: quarter } };
  if (full) return { value: null, how: "relative", all, relative: { fraction: 1, word: full } };
  return { value: null, how: "none", all };
}

function arithmetic(toks: string[], all: NumberRun[]): { qty: number; each: number; total: number } | null {
  // the "ek" of "30 ka ek" / "ek ka 30" is the unit, not a number of its own
  const runs = all.filter((r) => !(r.value === 1 && !r.hasDigits && (OF.has(toks[r.start - 1] ?? "") || OF.has(toks[r.end + 1] ?? ""))));
  if (runs.length !== 2) return null;
  const perAfter = (r: NumberRun) => {
    const n1 = toks[r.end + 1], n2 = toks[r.end + 2];
    if (n1 && OF.has(n1) && n2 && UNIT.has(n2)) return true; // "30 ka ek", "40 ka kilo"
    if (n1 && PER.has(n1)) return true; // "30 each", "30 per"
    if (n1 && CURRENCY_WORD.has(n1) && n2 && (UNIT.has(n2) || PER.has(n2))) return true; // "40 rupaye kilo"
    if (n1 && UNIT.has(n1) && n1 !== "ek" && n1 !== "1" && n1 !== "एक" && r.hasDigits === true && r === runs[1]) return true; // "... 40 kilo" after a quantity
    return false;
  };
  const perBefore = (r: NumberRun) => {
    const p1 = toks[r.start - 1], p2 = toks[r.start - 2];
    return (!!p1 && PER.has(p1)) || (!!p1 && OF.has(p1) && !!p2 && (p2 === "ek" || p2 === "1" || p2 === "एक")); // "har ek 6", "ek ka 30"
  };
  const [a, b] = runs;
  let each: NumberRun | null = null, qty: NumberRun | null = null;
  if (perAfter(b) || perBefore(b)) { each = b; qty = a; }
  else if (perAfter(a) || perBefore(a)) { each = a; qty = b; }
  if (!each || !qty || qty.value > 1000 || qty.value < 1 || each.value < 1) return null;
  // the quantity is a count of things ("5 packet"), not money ("500 rupaye")
  if (toks.slice(qty.start, qty.end + 2).some((t) => CURRENCY_WORD.has(t))) return null;
  return { qty: qty.value, each: each.value, total: qty.value * each.value };
}

// ---------------------------------------------------------------- sound-alikes

/** Pairs a speech engine confuses in Hindi / Hinglish, and in English. Scaled too: saat hazaar / saath hazaar. */
const HI_PAIRS: [number, number, string, string][] = [[7, 60, "saat", "saath"], [70, 17, "sattar", "satrah"], [30, 300, "tees", "teen sau"], [25, 50, "pachees", "pachaas"]];
const EN_PAIRS: [number, number, string, string][] = [[13, 30, "thirteen", "thirty"], [14, 40, "fourteen", "forty"], [15, 50, "fifteen", "fifty"], [16, 60, "sixteen", "sixty"], [17, 70, "seventeen", "seventy"], [18, 80, "eighteen", "eighty"], [19, 90, "nineteen", "ninety"]];
// Largest first: 7000 is "saat hazaar" (vs "saath hazaar"), not "sattar sau". "Sau" is left out: "saat sau" has no sound-alike.
const SCALE: [number, string][] = [[100000, " lakh"], [1000, " hazaar"], [1, ""]];

export interface SoundAlike { heard: number; alt: number; heardWord: string; altWord: string }

/** The amount this one could have been misheard for, if it is a known sound-alike in her language. */
export function soundAlike(value: number | null, lang: ScreenLang): SoundAlike | null {
  if (!value) return null;
  const pairs = lang === "en" ? EN_PAIRS : lang === "hi" ? HI_PAIRS : [];
  for (const [m, word] of lang === "en" ? [[1, ""] as [number, string]] : SCALE) {
    if (value % m) continue;
    const d = value / m;
    for (const [a, b, wa, wb] of pairs) {
      if (a === 30 && b === 300 && m === 100) continue; // "tees sau" is not said
      if (d === a) return { heard: value, alt: b * m, heardWord: wa + word, altWord: (b === 300 ? "teen" + (m === 1 ? " sau" : m === 1000 ? " lakh" : word) : wb + word) };
      if (d === b) return { heard: value, alt: a * m, heardWord: (b === 300 ? "teen" + (m === 1 ? " sau" : m === 1000 ? " lakh" : word) : wb + word), altWord: wa + word };
    }
  }
  return null;
}

// ---------------------------------------------------------------- notes

/** The notes and coins that make an amount, for a read-back she can picture: 750 -> ₹500 + ₹200 + ₹50. */
export function notesOf(n: number): string {
  if (!n || n < 0) return "";
  const parts: string[] = [];
  let left = Math.round(n);
  if (left >= 5000) {
    const k = Math.floor(left / 500);
    parts.push(`${k} × ₹500`);
    left -= k * 500;
  }
  for (const d of [500, 200, 100, 50, 20, 10, 5, 2, 1]) {
    while (left >= d) { parts.push(`₹${d}`); left -= d; }
  }
  return parts.join(" + ");
}

export const rs = (n: number) => `₹${formatINR(n)}`;
