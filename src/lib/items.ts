// What was bought, sold or taken, item by item: "Rushikesh ne do bun maska aur ek chai li, total sattar rupaye"
// -> 2 × Bun maska, 1 × Chai, total ₹70. Pure, no network, in the six spoken languages.
//
// The money books keep one total per entry (that is what balances add up); the items say WHY the total is
// what it is. An entry without items is an ordinary entry, as before.
//
// Two ways people list things, and the reader picks one per sentence from where the first number sits:
//   quantity first   "2 bun maska aur 1 chai … 70 rupaye"     (a shop counter; also Kannada/Tamil/Telugu)
//   price after item "doodh 40, sabzi 60, aata 200"           (a shopping list)
// The total is the amount after "total / kul / milake / एकूण / ಒಟ್ಟು / மொத்தம் / మొత్తం", else the amount
// at the end, else the sum of the item prices when every item has one. The app never invents a price.
import { normalize, tokenize } from "./normalize";
import { findNumbers, formatINR, spokenNumber, type NumberRun } from "./numbers";
import { resolveDate } from "./dates";
import { nameKey } from "./services";
import type { ScreenLang } from "./types";

export interface LineItem {
  /** As she said it ("Bun maska", "चहा", "ಚಹಾ"). */
  name: string;
  /** How many, if she said ("2", "aadha kilo" = 0.5). */
  qty: number | null;
  /** kilo, litre, packet, plate… if she said one. */
  unit?: string;
  /** Rupees for this line (not per piece), only if she said it. */
  price: number | null;
}

export interface ItemsRead {
  items: LineItem[];
  /** The total she said, or the sum of the item prices when every item has one; null when unknown. */
  total: number | null;
  /** The item prices add up to this and it differs from the total she said (the read-back mentions it). */
  mismatch: number | null;
  /** Other amounts in the sentence that are not item prices or the total ("50 diye": paid now). */
  others: number[];
}

export const MAX_ITEMS = 20;
export const MAX_QTY = 10_000;

const W = (s: string) => new Set(s.split("|").map((w) => normalize(w)).filter(Boolean));

// Words that join items.
const JOIN = W("aur|or|and|evam|tatha|phir|plus|और|तथा|एवं|आणि|व|अन|ಮತ್ತು|ಹಾಗೂ|ಜೊತೆಗೆ|மற்றும்|பின்னர்|మరియు|ఇంకా");
// "total", "all together".
const TOTAL = W("total|totel|kul|milake|milaake|milakar|sab|sabka|sabhi|altogether|overall|bill|कुल|टोटल|मिलाके|मिलाकर|सब|सबका|एकूण|टोटल|सगळे|सगळं|मिळून|ಒಟ್ಟು|ಒಟ್ಟಾಗಿ|ಟೋಟಲ್|மொத்தம்|மொத்தமா|டோட்டல்|మొత్తం|టోటల్");
const CURRENCY = W("₹|rs|rupaye|rupay|rupaiye|rupees|rupee|rupya|rupiya|rupe|रुपये|रुपए|रुपया|रूपये|रुपय|रु|रुपयांचे|रुपयांचा|ರೂಪಾಯಿ|ರೂ|ரூபாய்|ரூ|రూపాయలు|రూపాయి|రూ");
const UNIT = W("kilo|kilos|kg|kgs|gram|grams|gm|g|litre|liter|litres|liters|ltr|packet|packets|pkt|plate|plates|cup|cups|glass|glasses|dozen|darjan|piece|pieces|pc|pcs|bottle|bottles|box|dabba|dibba|bag|bori|meter|metre|feet|kilogram|किलो|ग्राम|लीटर|लिटर|पैकेट|पाकीट|प्लेट|कप|गिलास|ग्लास|दर्जन|डझन|पीस|बोतल|बाटली|डिब्बा|डबा|ಕೆಜಿ|ಕಿಲೋ|ಗ್ರಾಂ|ಲೀಟರ್|ಪ್ಯಾಕೆಟ್|ಪ್ಲೇಟ್|ಕಪ್|ಡಜನ್|ಬಾಟಲ್|கிலோ|கிராம்|லிட்டர்|பாக்கெட்|பிளேட்|கப்|டஜன்|பாட்டில்|కిలో|గ్రాము|గ్రాములు|లీటర్|లీటరు|ప్యాకెట్|ప్లేట్|కప్పు|డజను|సీసా");
const HALF = W("aadha|aadhi|adha|adhi|half|आधा|आधी|अर्धा|अर्धी|ಅರ್ಧ|அரை|అర");
// Everything that is not part of an item's name: who did it, verbs, money and time words, little words.
const STOP = W([
  // Hindi / Hinglish
  "ne|ko|ka|ki|ke|se|me|mein|main|mai|maine|mene|mujhe|mera|meri|mere|par|pe|tak|wala|wale|wali|liye|lie|uska|uski|uske|unka|unki|unke|iska|iski|inka|usne|unhone|ye|yeh|wo|woh|vo|is|us|hai|hain|tha|thi|the|hua|hui|hue|huye|ho|gaya|gayi|gaye|gya|gyi|li|liya|liye|le|lekar|leke|lena|diya|diye|di|de|dega|degi|denge|dena|dene|mila|mile|mili|kharida|kharide|kharidi|kharid|khareeda|khareede|bech|becha|beche|bechi|bika|kiya|kiye|ki|kar|karke|bhi|to|toh|aaj|kal|parso|abhi|subah|shaam|raat|udhaar|udhar|udhari|udhaari|baaki|baki|baad|bad|later|cash|nakad|paise|paisa|rupaye|kharcha|kharch|kharche|lagaya|lage|laga|lagi|wapas|vapas|waapas|wapis|lauta|lautaya|lautaye|lautai|chuka|chukaya|chukaye|likh|likho|likhna|likhiye|bata|batao|save|note|add|jod|jodo|ab|sirf|bas|kuch|ek|naam|pe|jo|jab|aaya|aayi|aaye|aake|aakar",
  // Devanagari (Hindi + Marathi)
  "ने|को|का|की|के|से|में|मैं|मैंने|मुझे|मेरा|मेरी|मेरे|पर|पे|तक|वाला|वाले|वाली|लिए|लिये|उसका|उसकी|उसके|उनका|उनकी|उनके|उसने|उन्होंने|है|हैं|था|थी|थे|हुआ|हुई|हुए|हो|गया|गई|गए|ली|लिया|ले|लेकर|दिया|दिए|दिये|दी|दे|देगा|देगी|देंगे|मिला|मिले|मिली|खरीदा|खरीदे|खरीदी|बेचा|बेचे|किया|किए|कर|भी|तो|आज|कल|परसों|अभी|उधार|उधारी|बाकी|बाद|नकद|पैसे|खर्च|खर्चा|वापस|आया|आई|आए",
  "यांनी|यांना|यांच्याकडून|कडून|कडे|ला|नी|चा|ची|चे|च्या|मी|मला|माझे|माझी|आहे|आहेत|होता|होती|होते|झाले|झाला|झाली|घेतले|घेतला|घेतली|घेतल्या|घेऊन|गेला|गेली|गेले|दिले|दिला|दिली|देईल|देणार|मिळाले|मिळाला|विकत|विकले|केले|केला|आणि|पण|आज|काल|परवा|नंतर|रोख|पैसे",
  // English
  "i|me|my|he|she|they|them|his|her|their|we|you|it|has|have|had|is|was|were|are|be|been|took|take|taken|taking|bought|buy|buys|sold|sell|sells|gave|give|given|paid|pay|pays|got|get|owes|owe|on|of|for|with|from|to|at|the|a|an|some|and|today|yesterday|now|credit|later|cash|worth|spent|spend|on|just|also|came|come|in|items|item|things|stuff",
  // Kannada
  "ಅವರು|ಅವನು|ಅವಳು|ನಾನು|ನನಗೆ|ನನ್ನ|ತೆಗೆದುಕೊಂಡರು|ತೆಗೆದುಕೊಂಡ|ತೆಗೆದುಕೊಂಡಿದ್ದಾರೆ|ತಗೊಂಡ|ತಗೊಂಡರು|ತಗೊಂಡ್ರು|ಕೊಂಡರು|ಖರೀದಿಸಿದರು|ಕೊಟ್ಟರು|ಕೊಟ್ರು|ಕೊಟ್ಟೆ|ಸಿಕ್ಕಿತು|ಆಯಿತು|ಆಯ್ತು|ಆಗಿದೆ|ಇದೆ|ಸಾಲ|ಸಾಲವಾಗಿ|ಆಮೇಲೆ|ಇವತ್ತು|ನಿನ್ನೆ|ಈಗ|ಖರ್ಚು|ಮಾಡಿದೆ|ಹಣ",
  // Tamil
  "அவர்|அவன்|அவள்|நான்|எனக்கு|என்|வாங்கினார்|வாங்கினான்|வாங்கினாங்க|வாங்கிட்டார்|வாங்கிட்டாங்க|வாங்கினேன்|கொடுத்தார்|கொடுத்தாங்க|குடுத்தாங்க|கொடுத்தேன்|கிடைத்தது|கிடைச்சது|ஆனது|ஆச்சு|ஆகும்|இருக்கு|கடன்|கடனா|கடனாக|அப்புறம்|இன்று|இன்னைக்கு|நேற்று|இப்போ|செலவு|பணம்",
  // Telugu
  "అతను|ఆమె|వారు|నేను|నాకు|నా|తీసుకున్నాడు|తీసుకున్నారు|తీసుకుంది|తీసుకెళ్ళాడు|కొన్నాడు|కొన్నారు|కొన్నాను|ఇచ్చారు|ఇచ్చాడు|ఇచ్చాను|వచ్చింది|అయింది|అయ్యింది|ఉంది|అప్పు|అప్పుగా|తర్వాత|ఈరోజు|ఈ రోజు|నిన్న|ఇప్పుడు|ఖర్చు|డబ్బు",
].join("|"));
// Kannada / Tamil / Telugu verbs carry endings: a long word starting like one of these is a verb, not an item.
const SOUTH_VERB = /^(ತೆಗೆದು|ತಗೊಂ|ಕೊಂಡ|ಕೊಟ್ಟ|ಖರೀದಿ|ಸಿಕ್ಕ|ವಾಪಸ್|வாங்கி|வாங்கின|கொடுத்|குடுத்|கிடைச்|கிடைத்|திருப்பி|తీసుకు|కొన్న|ఇచ్చా|ఇచ్చి|వచ్చి|తిరిగి)/u;
// Hindi verb fixes: "de do", "likh do" are not the number two.
const DO_VERB = /\b(jod|kar|de|likh|bata|dikha|bhej|chhod|daal|rakh|le)\s+do\b/g;

const isNum = (runs: NumberRun[], i: number) => runs.some((r) => i >= r.start && i <= r.end);
const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** Would this token start or continue an item's name? */
function itemWord(tok: string | undefined, skip: Set<string>): boolean {
  if (!tok) return false;
  if (STOP.has(tok) || JOIN.has(tok) || TOTAL.has(tok) || CURRENCY.has(tok) || UNIT.has(tok) || HALF.has(tok)) return false;
  if (/^\d/.test(tok)) return false;
  if (skip.has(nameKey(tok))) return false;
  if (SOUTH_VERB.test(tok)) return false;
  return /\p{L}/u.test(tok);
}

/** The person's name words, so "Rushikesh" is never an item; Marathi/southern case endings are allowed after it. */
function skipSet(names: string[]): Set<string> {
  const s = new Set<string>();
  for (const n of names) for (const w of tokenize(normalize(n))) if (w.length > 1) s.add(nameKey(w));
  return s;
}

/**
 * The items in a sentence, or null when it does not list any. `names` are the people in it (never items).
 * Small and strict: a word counts as an item only next to a quantity or a price, so an ordinary money
 * sentence ("Ramesh ne 500 udhaar liya") reads as no items and goes on exactly as before.
 */
export function readItems(text: string, names: string[] = [], today = new Date()): ItemsRead | null {
  const n = normalize(text).replace(DO_VERB, "$1").replace(/(जोड|कर|दे|लिख|बता)\s+दो/g, "$1");
  const raw = tokenize(n);
  const skip = skipSet(names);
  // A name with a case ending glued on ("रुशिकेशने", "ರುಶಿಕೇಶ್‌ಗೆ") is still the name.
  const tokens = raw.map((t) => ([...skip].some((k) => k.length > 2 && nameKey(t).startsWith(k)) ? "ne" : t));
  const dateIdx = new Set(resolveDate(n, today).tokenIdx);
  // "80 rupaye aur 1 litre": "aur" ends a number here (findNumbers would read "80 … aur 1" as 81).
  // "total 70, 50 diye": two numbers in digits side by side are two amounts, not 120.
  const runs = findNumbers(tokens.map((t) => (JOIN.has(t) ? "|" : t))).flatMap((r) => {
    const span = tokens.slice(r.start, r.end + 1);
    if (r.start === r.end || !span.every((t) => /^\d+(\.\d+)?$/.test(t))) return [r];
    return span.map((t, k) => ({ value: Number(t), start: r.start + k, end: r.start + k, hasDigits: true, hasMultiplier: false }));
  }).filter((r) => !dateIdx.has(r.start));
  // "aadha kilo" is half; findNumbers rounds it.
  tokens.forEach((t, i) => { if (HALF.has(t) && !isNum(runs, i)) runs.push({ value: 0.5, start: i, end: i, hasDigits: false, hasMultiplier: false }); });
  runs.sort((a, b) => a.start - b.start);
  if (!runs.length) return null;

  const value = (r: NumberRun) => (r.hasDigits && r.start === r.end && /^\d+\.\d+$/.test(tokens[r.start]) ? parseFloat(tokens[r.start]) : r.value);
  const afterRun = (r: NumberRun) => { let i = r.end + 1; while (CURRENCY.has(tokens[i] ?? "")) i++; return i; };
  const money = (r: NumberRun) => {
    const near = tokens.slice(Math.max(0, r.start - 1), r.end + 2);
    return near.some((t) => CURRENCY.has(t)) || r.hasMultiplier;
  };
  // "total hua 70": the total word up to three words back, with no other number in between ("total 70, 50 diye").
  const totalMarked = (r: NumberRun) => {
    for (let i = r.start - 1; i >= Math.max(0, r.start - 3); i--) {
      if (isNum(runs, i)) return false;
      if (TOTAL.has(tokens[i])) return true;
    }
    return false;
  };
  const unitAt = (i: number) => (UNIT.has(tokens[i] ?? "") ? tokens[i] : undefined);
  /** The item's words starting at i: up to four, stopping at anything that is not a name word. */
  const nameFrom = (i: number): { name: string; end: number } | null => {
    const out: string[] = [];
    let j = i;
    while (j < tokens.length && out.length < 4 && !isNum(runs, j) && itemWord(tokens[j], skip)) out.push(raw[j]), j++;
    return out.length ? { name: cap(out.join(" ")), end: j - 1 } : null;
  };
  /** The item's words ending just before i (price after item). */
  const nameBefore = (i: number, floor: number): { name: string; start: number } | null => {
    const out: string[] = [];
    let j = i - 1;
    while (j >= floor && out.length < 4 && !isNum(runs, j) && itemWord(tokens[j], skip)) out.unshift(raw[j]), j--;
    return out.length ? { name: cap(out.join(" ")), start: j + 1 } : null;
  };

  // Quantity first: a number (not marked as money) followed by an optional unit and an item word.
  // Without a unit a count stays under 100 ("200 lauta diye" is money, "2 chai" is a count).
  const qtyFirst = (r: NumberRun) => {
    if (money(r) || totalMarked(r)) return false;
    const i = r.end + 1;
    const u = unitAt(i);
    if (!u && value(r) >= 100) return false;
    return itemWord(tokens[u ? i + 1 : i], skip);
  };
  // An item word right before the first number means a price list ("doodh 40, sabzi 60").
  const firstNumber = runs[0];
  const mode: "qty" | "price" = qtyFirst(firstNumber) && !itemWord(tokens[firstNumber.start - 1], skip) ? "qty" : "price";

  const items: LineItem[] = [];
  const leftovers: { r: NumberRun; v: number }[] = [];
  let total: number | null = null;
  let floor = 0; // the earliest token the next item may use (price-after-item mode)
  let lastItemEnd = -1;
  let lastPriced = false; // the last item already has a price

  for (const r of runs) {
    const v = value(r);
    if (totalMarked(r) && v >= 1) { total = Math.round(v); floor = afterRun(r); continue; }
    if (mode === "qty" && qtyFirst(r)) {
      const u = unitAt(r.end + 1);
      const nm = nameFrom(u ? r.end + 2 : r.end + 1);
      if (nm && v > 0 && v <= MAX_QTY) {
        items.push({ name: nm.name, qty: v, ...(u ? { unit: raw[r.end + 1] } : {}), price: null });
        lastItemEnd = nm.end;
        lastPriced = false;
        floor = nm.end + 1;
        continue;
      }
    }
    if (mode === "price" && !totalMarked(r)) {
      // "doodh 2 litre 100": a quantity inside a price list.
      const u = unitAt(r.end + 1);
      if (u && !money(r)) {
        const before = nameBefore(r.start, floor);
        if (before) { items.push({ name: before.name, qty: v, unit: raw[r.end + 1], price: null }); lastItemEnd = r.end + 1; lastPriced = false; floor = r.end + 2; continue; }
      }
      const before = nameBefore(r.start, floor);
      if (before && v >= 1) {
        items.push({ name: before.name, qty: null, price: Math.round(v) });
        lastItemEnd = r.end; lastPriced = true; floor = afterRun(r);
        continue;
      }
      // "doodh 2 litre 100": the price right after the quantity's unit.
      if (items.length && !lastPriced && items[items.length - 1].qty != null && r.start <= lastItemEnd + 2 && v >= 1) {
        items[items.length - 1].price = Math.round(v); lastPriced = true; floor = afterRun(r); continue;
      }
    }
    // A price right after an item in a quantity-first list: "2 kilo chawal 80 rupaye, 1 litre tel 150".
    if (mode === "qty" && items.length && !lastPriced && v >= 1 && r.start === lastItemEnd + 1) {
      items[items.length - 1].price = Math.round(v);
      lastPriced = true;
      floor = afterRun(r);
      continue;
    }
    if (v >= 1) leftovers.push({ r, v: Math.round(v) });
  }
  if (!items.length) return null;
  // One "word amount" pair alone is just a money sentence ("Ramesh ko 500", "kiraya 6000"): a price list
  // needs two lines, or a quantity.
  if (mode === "price" && items.length < 2 && items.every((x) => x.qty == null)) return null;

  // One price on the last of several items, none on the others, and no total said: that was the total
  // ("2 bun maska aur 1 chai li, 70 rupaye"), not the chai's price.
  const priced = items.filter((x) => x.price != null);
  if (total == null && items.length > 1 && priced.length === 1 && items[items.length - 1].price != null && mode === "qty") {
    total = items[items.length - 1].price;
    items[items.length - 1].price = null;
  }
  // No "total" word: the money amount after the last item is the total ("…ek chai li, sattar rupaye").
  const others: number[] = [];
  for (const { r, v } of leftovers) {
    if (total == null && r.start > lastItemEnd && (money(r) || r.hasDigits || r.hasMultiplier || v >= 10)) total = v;
    else if (money(r) || r.hasDigits || r.hasMultiplier || v >= 10) others.push(v);
  }
  const all = items.every((x) => x.price != null);
  const sum = all ? items.reduce((a, x) => a + (x.price ?? 0), 0) : null;
  if (total == null && sum != null) total = sum;
  return { items: items.slice(0, MAX_ITEMS), total, mismatch: sum != null && total != null && sum !== total ? sum : null, others };
}

// ---------------------------------------------------------------- checking items from the model

const MAX_RUPEES = 10_000_000;
/** Items as the language model sent them -> checked items (bad rows dropped), or []. */
export function cleanItems(v: unknown): LineItem[] {
  if (!Array.isArray(v)) return [];
  const out: LineItem[] = [];
  for (const x of v.slice(0, MAX_ITEMS)) {
    if (!x || typeof x !== "object") continue;
    const o = x as Record<string, unknown>;
    const name = typeof o.name === "string" ? o.name.trim().slice(0, 60) : "";
    if (!name || /^(null|none|unknown|item|items|-)$/i.test(name)) continue;
    const num = (a: unknown) => (typeof a === "number" ? a : typeof a === "string" && /^\s*₹?\s*\d[\d,]*(\.\d+)?\s*$/.test(a) ? Number(a.replace(/[₹,\s]/g, "")) : NaN);
    const q = num(o.qty ?? o.quantity);
    const p = num(o.price ?? o.amount);
    const unit = typeof o.unit === "string" && o.unit.trim() && !/^(null|none|-)$/i.test(o.unit.trim()) ? o.unit.trim().slice(0, 20) : undefined;
    out.push({
      name: cap(name),
      qty: Number.isFinite(q) && q > 0 && q <= MAX_QTY ? Math.round(q * 100) / 100 : null,
      ...(unit ? { unit } : {}),
      price: Number.isFinite(p) && p > 0 && p <= MAX_RUPEES ? Math.round(p) : null,
    });
  }
  return out;
}

/** Items saved on a record (backup restore, sync): the same checks, so a bad file cannot break a page. */
export function validItems(v: unknown): LineItem[] | undefined {
  const items = cleanItems(v);
  return items.length ? items : undefined;
}

/** The sum of the item prices when every item has one. */
export function itemsSum(items: LineItem[] | undefined): number | null {
  if (!items?.length || items.some((x) => x.price == null)) return null;
  return items.reduce((a, x) => a + (x.price ?? 0), 0);
}

// ---------------------------------------------------------------- saying items

const AND: Record<ScreenLang, string> = { en: "and", hi: "aur", mr: "आणि", kn: "ಮತ್ತು", ta: "மற்றும்", te: "మరియు" };
const AND_SPEECH_HI = "और";

/** "2 Bun maska and 1 Chai" on screen; "दो Bun maska और एक Chai" in Hindi speech. */
export function itemsText(items: LineItem[], l: ScreenLang, speech = false, withPrice = false): string {
  const one = (x: LineItem) => {
    const q = x.qty == null ? "" : speech ? qtyWords(x.qty, l) + " " : fmtQty(x.qty) + " ";
    const u = x.unit ? x.unit + " " : "";
    const p = withPrice && x.price != null ? (speech ? ` ${spokenNumber(x.price, l)}` : ` ₹${formatINR(x.price)}`) : "";
    return `${q}${u}${x.name}${p}`;
  };
  const parts = items.map(one);
  if (parts.length <= 1) return parts.join("");
  const and = speech && l === "hi" ? AND_SPEECH_HI : AND[l];
  return `${parts.slice(0, -1).join(", ")} ${and} ${parts[parts.length - 1]}`;
}

/** "2 × Bun maska · 1 × Chai" for lists on screen. */
export function itemsLine(items: LineItem[] | undefined): string {
  // Non-breaking spaces keep "1 × Chai" and "Chai ₹20" on one line on a narrow screen; items break only at " · ".
  return (items ?? []).map((x) => `${x.qty != null ? `${fmtQty(x.qty)}${x.unit ? "\u00a0" + x.unit : ""}\u00a0×\u00a0` : ""}${x.name}${x.price != null ? `\u00a0₹${formatINR(x.price)}` : ""}`).join(" · ");
}

export function fmtQty(q: number): string {
  return q === 0.5 ? "½" : Number.isInteger(q) ? String(q) : String(Math.round(q * 100) / 100);
}

function qtyWords(q: number, l: ScreenLang): string {
  if (q === 0.5) return { en: "half", hi: "आधा", mr: "अर्धा", kn: "ಅರ್ಧ", ta: "அரை", te: "అర" }[l];
  return Number.isInteger(q) ? spokenNumber(q, l) : fmtQty(q);
}
