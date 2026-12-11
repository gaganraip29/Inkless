// The credit book without the model (offline, no key, or the model failed): "Ramesh ne 500 udhaar liya",
// "Ramesh pe 500 baaki", "Suresh owes me 500", "Ramesh ne 200 lauta diye", in six languages.
// Small and strict on purpose: it claims a sentence only when the words say clearly who owes whom, and leaves
// everything else (her own udhaar at a shop, advances, salary, lists of jobs) to the rules it always went to.
import { normalize, tokenize } from "./normalize";
import { matchCustomer } from "./payback";
import { amountOf, findParty } from "./assistant";
import { resolveDate } from "./dates";
import { isQuestion, mentions } from "./services";
import { isEmployer, type Household } from "./types";
import type { Engine } from "./categories";
import { oweDirection, type Step } from "./agent";
import { readItems, type LineItem } from "./items";

const W = (s: string) => s.split("|").map((w) => normalize(w)).filter(Boolean);
// Someone owes her: credit, udhaar, "will pay later", "owes me".
const CREDIT = W("udhaar|udhar|udhaari|udhari|credit|on credit|owes me|owe me|baad mein dega|baad me dega|baad mein degi|baad me degi|baad mein denge|baad me denge|baad mein de dega|later dega|will pay later|pay later|pay me later|उधार|उधारी|बाद में देगा|बाद में देगी|बाद में देंगे|नंतर देणार|नंतर देईल|ಸಾಲ|ಸಾಲವಾಗಿ|ಸಾಲದ|ಆಮೇಲೆ ಕೊಡ್ತಾರೆ|ಆಮೇಲೆ ಕೊಡುತ್ತಾರೆ|கடன்|கடனா|கடனாக|அப்புறம் தருவார்|అప్పు|అప్పుగా|తర్వాత ఇస్తాడు|తర్వాత ఇస్తారు");
// "X pe 500 baaki": the amount stays with X.
const ON_X = W("pe baaki|pe baki|par baaki|par baki|pe udhaar|पे बाकी|पर बाकी|पे उधार|पर उधार|कडे बाकी|कडे उधार");
// X took (third person).
const TOOK = W("liya|liye|li|le liya|le liye|le gaya|le gayi|le gaye|lekar gaya|took|borrowed|has taken|taken|लिया|लिए|लिये|ली|ले लिया|ले गया|ले गई|ले गए|घेतले|घेतला|घेतली|घेऊन गेला|ತೆಗೆದುಕೊಂಡರು|ತೆಗೆದುಕೊಂಡ|ತೆಗೆದುಕೊಂಡಿದ್ದಾರೆ|ತಗೊಂಡ|ತಗೊಂಡರು|ತಗೊಂಡ್ರು|வாங்கினார்|வாங்கினான்|வாங்கினாங்க|வாங்கிட்டார்|வாங்கிட்டாங்க|తీసుకున్నాడు|తీసుకున్నారు|తీసుకుంది|తీసుకెళ్ళాడు");
// Paid back.
const RETURNED = W("lauta|lautaya|lautaye|lauta diya|lauta diye|lauta di|wapas|vapas|waapas|wapis|returned|paid back|repaid|gave back|chuka diya|chuka diye|chukaya|chukaye|लौटा|लौटाया|लौटाए|लौटा दिए|लौटा दिया|वापस|चुका दिए|चुकाए|परत|परत दिले|ವಾಪಸ್|ವಾಪಸು|ಹಿಂತಿರುಗಿಸಿದರು|திருப்பி|திருப்பிக்|திருப்பிக் கொடுத்தார்|తిరిగి|వాపస్");
// Money came (from a customer).
const CAME = W("mile|mila|mili|received|got|paid me|paid|gave me|मिले|मिला|मिली|मिळाले|मिळाला|ಸಿಕ್ಕಿತು|ಸಿಕ್ತು|ಕೊಟ್ಟರು|ಕೊಟ್ರು|கிடைத்தது|கிடைச்சது|கொடுத்தார்|கொடுத்தாங்க|குடுத்தாங்க|వచ్చింది|ఇచ్చారు|ఇచ్చాడు");
const GAVE = W("diya|diye|di|de diya|de diye|gave|दिया|दिए|दिये|दे दिए|दिले");
// She is the subject ("maine ... liya" = she borrowed) or the owner of the debt ("mera udhaar" = she owes).
const SELF = W("maine|mene|main|mai|i|i've|मैंने|मैने|मैं|मी|ನಾನು|நான்|నేను");
const MINE = W("mera|meri|mere|mujhe|hamara|मेरा|मेरी|मेरे|मुझे|माझे|माझी|मला|ನನ್ನ|ನನಗೆ|என்|எனக்கு|నా|నాకు");
// Money that belongs to other books (advance, salary, rent) is never credit.
const OTHER = /advance|advans|uchal|salary|tankhwah|tankha|pagar|pagaar|kiraya|rent|fees?\b|एडवांस|उचल|तनख्वाह|पगार|किराया|भाडे|ಅಡ್ವಾನ್ಸ್|ಸಂಬಳ|ಬಾಡಿಗೆ|அட்வான்ஸ்|சம்பளம்|வாடகை|అడ్వాన్స్|జీతం|అద్దె/i;
const MARK = new Set(W("ne|ko|se|pe|par|ka|ki|ke|owes|owe|took|paid|returned|gave|borrowed|ने|को|से|पे|पर|का|की|के|कडे|कडून|नी|ला"));
const NOT_NAME = new Set([...W("aaj|kal|parso|today|yesterday|abhi|ek|rupaye|rupay|rs|ka|ki|ke|saman|samaan|maal|aaj|आज|कल|रुपये|सामान|माल|the|a|an|on|mr|mrs|ji|bhai|जी"), ...SELF, ...MINE]);
const DEV_CASE = /(ने|नी|ला|ना|कडे|कडून|चा|ची|चे|च्या)$/u;
const SOUTH_CASE = /(ಅವರಿಗೆ|ಅವರಿಂದ|ಅವರು|ಗೆ|ಇಂದ|ರಿಂದ|ಅವர்களுக்கு|அவர்கள்|கிட்ட|இடமிருந்து|க்கு|கு|గారికి|గారు|నుండి|కి|కు)$/u;

/** Whole words; Kannada/Tamil/Telugu words also inside a longer word (they take endings), unless `whole`. */
function has(n: string, words: string[], whole = false): boolean {
  const s = ` ${n} `;
  return words.some((w) => s.includes(` ${w} `) || (!whole && w.length > 3 && /[஀-౿ಀ-೿]/.test(w) && s.includes(w)));
}
const cap = (s: string) => s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());

/** The person: one she already has, else the words before "ne/ko/se/pe…", else the first Kannada/Tamil/Telugu word. */
function nameIn(text: string, n: string, households: Household[], customers: { name: string }[]): { name: string; house: Household | null } | null {
  const c = customers.find((x) => mentions(text, x.name));
  if (c) return { name: c.name, house: null };
  const hit = findParty(text, households);
  if (hit) return { name: hit.name, house: households.find((h) => h.id === hit.id) ?? null };
  const tokens = tokenize(n);
  const en = text.match(/\b(?:gave|to|from)\s+([A-Z][\p{L}]+(?:\s+[A-Z][\p{L}]+)?)/u) ?? text.match(/^\s*([A-Z][\p{L}]+(?:\s+[A-Z][\p{L}]+)?)\s+(?:owes|took|borrowed|paid|returned|gave)\b/u);
  if (en && !NOT_NAME.has(normalize(en[1]))) return { name: en[1], house: null };
  const at = tokens.findIndex((t) => MARK.has(t));
  if (at > 0) {
    const words = tokens.slice(Math.max(0, at - 2), at).filter((w) => !NOT_NAME.has(w) && !/\d/.test(w));
    if (words.length) return { name: words.map(cap).join(" "), house: null };
  }
  const first = tokens.find((t) => !NOT_NAME.has(t) && !/\d/.test(t));
  if (first && /[஀-౿ಀ-೿]/.test(first)) {
    const base = first.replace(SOUTH_CASE, "");
    if (base.length > 1) return { name: base, house: null };
  }
  // Marathi joins the case to the name: "रमेशने", "रमेशकडे", "सुरेशला".
  if (first && /[ऀ-ॿ]/.test(first) && DEV_CASE.test(first)) {
    const base = first.replace(DEV_CASE, "");
    if (base.length > 1) return { name: base, house: null };
  }
  return null;
}

/** A credit-book step for a sentence the rules can be sure of, or null. */
export function creditRule(text: string, households: Household[], customers: { name: string }[], engines: Set<Engine>, today: Date): Extract<Step, { kind: "credit" }> | null {
  if (isQuestion(text) || OTHER.test(text)) return null;
  const n = normalize(text);
  const who = nameIn(text, n, households, customers);
  if (!who) return null;
  // "Rushikesh ne 2 bun maska aur 1 chai li, 70 rupaye": the things taken, and the total.
  const read = readItems(text, [who.name], today);
  const items: LineItem[] = read?.items ?? [];
  const amount = read ? read.total : amountOf(text, today);
  if (!read) {
    const nums = (n.match(/\d+/g) ?? []).filter((x) => !resolveDate(n, today).tokenIdx.length || Number(x) > 31);
    if (new Set(nums).size > 1) return null; // a list of jobs or two amounts: not this rule's to read
  }
  // A house she works for goes to the salary book, except "Sharma ji ko mujhe 500 dena hai" (they owe her).
  if (who.house && isEmployer(who.house) && !who.house.collect && !(amount != null && oweDirection(text) === "they_owe")) return null;
  // The words without the amount, so "Ramesh pe 500 baaki" reads as "pe baaki".
  const k = n.replace(/(^|\s)(\d+|₹|rs|rupaye|rupay|rupees?|रुपये|रुपए|ರೂಪಾಯಿ|ரூபாய்|రూపాయలు)(?=\s|$)/g, " ").replace(/\s+/g, " ").trim();
  const self = has(k, SELF, true), mine = has(k, MINE, true); // short pronouns: whole words only ("నా" is inside "తీసుకున్నాడు")
  const shop = engines.has("credit") || engines.has("jobs") || customers.some((c) => c.name === who.name);
  const date = resolveDate(text, today).date;
  const mismatch = read?.mismatch ?? undefined;
  const step = (charged: number | null, received: number | null, credit = true) => ({ kind: "credit" as const, name: who.name, charged, received, date, items, credit, ...(mismatch ? { mismatch } : {}) });

  // Paid back; "sab chuka diya" with no amount is everything he owes.
  if (has(k, RETURNED) && !self) return amount == null ? { ...step(null, null), payAll: true } : step(null, amount);
  // "Rushikesh ko mujhe 2000 aur dena hai", "Ramesh mujhe kal dega": they still owe her.
  if (amount != null && oweDirection(text) === "they_owe") return step(amount, null);
  if (has(k, CREDIT)) {
    if (mine) return null; // "mera udhaar", "mujhe udhaar dena hai": she owes
    if (self && has(k, TOOK)) return null; // "maine udhaar liya": she borrowed
    return step(amount, null);
  }
  if (has(k, ON_X) && !mine) return step(amount, null);
  // A sale paid now: things named, and the customer gave money ("2 bun maska li, 70 diye"); "50 diye" of a
  // ₹70 total leaves ₹20 on credit.
  const toX = /(^|\s)(ko|को|ला|ಗೆ|க்கு|కి|కు)(\s|$)/.test(k);
  // "Ramesh ko 2 kilo chawal diya": she gave the things, so Ramesh owes her.
  if (items.length && shop && toX && has(k, GAVE) && !mine) return step(amount, null);
  if (items.length && shop && !self && !mine && !toX && (has(k, CAME) || has(k, GAVE))) {
    const paid = read?.others.length ? read.others[read.others.length - 1] : amount;
    return { ...step(amount, paid != null && amount != null ? Math.min(paid, amount) : paid, false), sale: true };
  }
  if (items.length && shop && !self && !mine && has(k, TOOK)) return step(amount, null); // things taken, not paid: credit
  if (!shop || amount == null) return null;
  if (has(k, TOOK) && !self && !mine && !/(^|\s)(se|से|कडून)(\s|$)/.test(k)) return step(amount, null);
  // A customer she already has (or one sound off: "Rishikesh" for Rushikesh) gave money: paid back.
  if (matchCustomer(who.name, customers).length && !self && (has(k, CAME) || has(k, GAVE))) return step(null, amount);
  return null;
}
