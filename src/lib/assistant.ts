// Understanding a request in context. Five things are resolved independently:
//   action (add / check / record / look up / settle), party (household, person or job),
//   money type (advance, payment, obligation, salary, service), direction (in / out) and period.
// No single keyword decides the whole request: "advance" says nothing about direction, "add" is not
// always a new record ("add hua kya?" is a check), "kitna" is a look-up only when no amount is given,
// and a question mark on a polite request ("Can you add Mehta House?") does not make it a look-up.
//
// Everything here is deterministic and keyless. Amounts, balances and writes come from local logic.
// Requests this module does not claim return { kind: "pass" } and continue down the existing parser
// (work / leave / extra / incoming-advance logging, salary payday, service jobs).
import { isSouthernScript, normalize, tokenize } from "./normalize";
import { hasAny } from "./lexicon";
import { findNumbers } from "./numbers";
import { resolveDate } from "./dates";
import { periodOf } from "./lookup";
import { mentions, nameKey } from "./services";
import { matchHousehold } from "./parser";
import { oweDirection } from "./agent";
import { isEmployer, type Household, type ScreenLang } from "./types";

/** See docs/retrieval-contract.md. */
export type Measure = "balance_due" | "advance_in" | "salary_received" | "to_pay" | "paid_out";

/** Short-lived conversation memory (IndexedDB stays the source of truth for records). */
export interface ConvContext {
  partyId?: string | null;
  partyName?: string | null;
  measure?: Measure;
  period?: string;
  lang?: ScreenLang;
  at?: number;
  figure?: number | null; // the last answer's amount (null = nothing recorded)
}

export type Resolved =
  | { kind: "add_party"; name: string | null; pay: number | null }
  | { kind: "check_party"; name: string | null; partyId: string | null }
  | { kind: "record"; money: "obligation" | "payment_out"; partyId: string | null; partyName: string | null; amount: number | null; label: string }
  | { kind: "lookup"; measure: Measure; partyId: string | null; partyName: string | null; period: string; periodGiven: boolean; followup: boolean; candidates?: PartyHit[] }
  | { kind: "clarify"; partyId: string | null; partyName: string | null; amount: number | null }
  | { kind: "settle"; partyId: string | null; partyName: string | null; self: boolean }
  /** Salary or fees received from a house she works for: "Sharma ji ne 2000 tankhwah di". */
  | { kind: "salary_in"; partyId: string; amount: number | null; date: string }
  | { kind: "pass" };

// ---------------------------------------------------------------- word lists (matched as whole tokens)

const P = (s: string) => s.split("|").map((w) => normalize(w)).filter(Boolean);
const OBLIGATION = P("dena hai|dena he|dena h|dene hai|dene hain|dene he|deni hai|dena baaki|dena baki|dene baaki|dene baki|dena hoga|dene honge|dena padega|chukana hai|chukane hai|lautana hai|wapas dena|owe|owes|owed|have to pay|has to pay|need to pay|needs to pay|left to pay|still to pay|to pay|to be paid|due to|देना है|देना हैं|देने है|देने हैं|देनी है|देना बाकी|देने बाकी|देना होगा|चुकाना है|लौटाना है|वापस देना|द्यायचे|द्यायचे आहेत|द्यायचा|द्यायची|द्यायचं|देणे आहे|देणं आहे|देणे बाकी|ಕೊಡಬೇಕು|ಕೊಡಬೇಕಿದೆ|ಕೊಡುವುದು ಬಾಕಿ|ಕೊಡಬೇಕಾಗಿದೆ|கொடுக்கணும்|குடுக்கணும்|கொடுக்க வேண்டும்|கொடுக்க வேண்டியது|ఇవ్వాలి|ఇవ్వాల్సి ఉంది|ఇవ్వాల్సింది|ఇవ్వాల్సిన");
const PAID = P("diya|diye|diyе|di thi|de diya|de diye|de di|de chuka|de chuki|chukaya|chuka diya|chuka di|lauta diya|pay kiya|pay kar diya|paid|gave|have paid|already paid|sent|transferred|दिया|दिए|दिये|दे दिया|दे दिए|दे दी|चुकाया|चुका दिया|लौटा दिया|दिले|दिला|दिली|दिलेत|ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|ಕೊಟ್ಟಿದ್ದೀನಿ|ಕೊಟ್ಟೆನು|ಕೊಟ್ಬಿಟ್ಟೆ|கொடுத்தேன்|குடுத்தேன்|கொடுத்துட்டேன்|குடுத்துட்டேன்|ఇచ్చాను|ఇచ్చా|ఇచ్చేశాను|ఇచ్చేసాను");
const RECEIVED = P("mila|mile|mili|milaa|mil gaya|mil gaye|mil gayi|mil gai|liya|liye|le liya|aaya|aaye|aya|received|receive|got|get|gave me|paid me|मिला|मिले|मिली|मिल गया|लिया|लिए|आया|आए|मिळाले|मिळाला|मिळाली|घेतले|घेतली|घेतला|ಸಿಕ್ಕಿತು|ಸಿಕ್ತು|ಸಿಕ್ಕಿದೆ|ಕೊಟ್ಟರು|ಕೊಟ್ರು|ಕೊಟ್ಟಿದ್ದಾರೆ|ಬಂತು|ತೆಗೆದುಕೊಂಡೆ|ತಗೊಂಡೆ|கிடைத்தது|கிடைச்சது|கொடுத்தாங்க|குடுத்தாங்க|கொடுத்தார்|வாங்கினேன்|வாங்குனேன்|வந்தது|వచ్చింది|ఇచ్చారు|ఇచ్చింది|ఇచ్చాడు|తీసుకున్నాను|తీసుకున్నా|దొరికింది");
const SELF = P("maine|mene|main ne|maine bhi|i|i've|i have|mi|मैंने|मैने|मी|ನಾನು|நான்|நான்தான்|నేను");
const FROM = P("se|from|kadun|kadoon|से|कडून|कडे|ಅವರಿಂದ|ಇಂದ|இடமிருந்து|கிட்டயிருந்து|கிட்ட|நுండி|నుండి|నుంచి|దగ్గర");
const TO = P("ko|to|को|ಅವರಿಗೆ|அவங்களுக்கு|அவர்களுக்கு|గారికి|కి");
const NE = P("ne|ने");
const ASK = P("kitna|kitne|kitni|kitana|kitnaa|kiti|how much|how many|what|total|kul|sum|kya diya|kya mila|कितना|कितने|कितनी|किती|कुल|एकूण|क्या|ಎಷ್ಟು|ಏನು|ಒಟ್ಟು|எவ்வளவு|எவ்ளோ|என்ன|மொத்தம்|ఎంత|ఏమి|ఏం|మొత్తం");
const REMAIN = P("baaki|baki|bacha|bache|left|remaining|still|outstanding|pending|बाकी|बचा|बचे|शिल्लक|उरले|ಬಾಕಿ|ಉಳಿದಿದೆ|ಉಳಿದ|பாக்கி|மீதி|மீதம்|బాకీ|మిగిలింది|మిగతా");
const ADVANCE = P("advance|advans|edvance|udhaar|udhar|uchal|peshgi|एडवांस|एडवान्स|उधार|उचल|पेशगी|अॅडव्हान्स|ॲडव्हान्स|ಅಡ್ವಾನ್ಸ್|ಅಡ್ವಾನ್ಸು|ಮುಂಗಡ|அட்வான்ஸ்|அட்வான்சு|முன்பணம்|అడ్వాన్స్|అడ్వాన్సు|ముందస్తు");
const SALARY = P("salary|tankhwah|tankha|pagaar|pagar|vetan|payday|hisaab|hisab|पगार|तनख्वाह|वेतन|हिसाब|हिशोब|पेमेंट|ಸಂಬಳ|ಲೆಕ್ಕ|சம்பளம்|கணக்கு|జీతం|లెక్క");
const ADD = P("add|create|save|register|jod|jodo|jod do|joddo|jodna|jodiye|jodenge|banao|bana do|naya ghar|nayi party|new house|new household|new customer|new person|जोड़|जोड़ो|जोड|जोडो|जोड़ दो|जोडा|जोडून|बनाओ|नया घर|नवीन घर|नवा घर|ऍड|ॲड|एड|ಸೇರಿಸು|ಸೇರಿಸಿ|ಹೊಸ ಮನೆ|சேர்|சேருங்க|சேர்த்துடு|புது வீடு|புதிய வீடு|చేర్చు|చేర్చండి|కొత్త ఇల్లు");
const CHECK = P("did you add|have you added|has it been added|was it added|is it added|is it saved|did you save|already added|already there|add hua|add hui|add ho gaya|add ho gya|add kiya|add kar diya|add kiya kya|jud gaya|jud gya|jud chuka|jod diya kya|jod liya kya|save hua|save ho gaya|जुड़ गया|जुड गया|जोड़ दिया क्या|जोड दिया क्या|ऍड हुआ|एड हुआ|जोडलं का|जोडले का|जोडलं आहे का|ಸೇರಿಸಿದ್ದೀರಾ|ಸೇರಿಸಿದ್ಯಾ|ಸೇರಿಸಿದೆಯಾ|சேர்த்தீங்களா|சேர்த்தாச்சா|చేర్చారా|చేర్చావా");
const SETTLE = P("hisaab barabar|hisab barabar|barabar ho gaya|barabar kar|barabar kar do|barabar kar diya|hisaab clear|hisaab saaf|settle|settled|settle kar|poora de diya|pura de diya|poora chuka|pura chuka|poora mil gaya|pura mil gaya|sab de diya|sab chuka diya|हिसाब बराबर|बराबर हो गया|बराबर कर|पूरा दे दिया|पूरा मिल गया|हिशोब पूर्ण|चुकता|ಲೆಕ್ಕ ಚುಕ್ತಾ|ಚುಕ್ತಾ|ಎಲ್ಲಾ ತೀರಿಸಿದೆ|ಪೂರ್ತಿ ಕೊಟ್ಟೆ|ಪೂರ್ತಿ ಸಿಕ್ಕಿತು|கணக்கு முடிஞ்சது|எல்லாம் கொடுத்துட்டேன்|முழுசா கொடுத்தேன்|முழுசா கிடைச்சது|செட்டில்|లెక్క సరి|అంతా ఇచ్చేశాను|పూర్తిగా ఇచ్చాను|పూర్తిగా వచ్చింది|సెటిల్");
const FOLLOW = P("aur|and|what about|how about|phir|aur phir|or|और|आणि|अन|फिर|ಮತ್ತೆ|ಮತ್ತು|அப்புறம்|மற்றும்|మరి|మరియు");
// "X का कितना हुआ" / "X ka hisaab" / "How much does X owe me?" -> the balance (docs/retrieval-contract.md)
const BALANCE = P("kitna hua|kitne hue|kitna bana|kitne bane|kitna banta|hisaab|hisab|balance|kitna baaki|kitna baki|कितना हुआ|कितने हुए|कितना बना|कितना बनता|हिसाब|किती झाले|किती झाला|हिशोब|बॅलन्स|ಲೆಕ್ಕ ಎಷ್ಟು|ಎಷ್ಟಾಯ್ತು|ಎಷ್ಟು ಬಾಕಿ|ಬಾಕಿ ಎಷ್ಟು|ಲೆಕ್ಕ|கணக்கு எவ்வளவு|எவ்வளவு ஆச்சு|எவ்வளவு பாக்கி|பாக்கி எவ்வளவு|கணக்கு|లెక్క ఎంత|ఎంతైంది|ఎంత బాకీ|బాకీ ఎంత|లెక్క");
// Totals across people only when she asks for everyone.
const ALL = P("sab|sabka|sabhi|sab ka|sabhi ka|everyone|everybody|all of them|total sab|सब|सबका|सभी|सभी का|सगळ्यांचा|सगळ्यांचे|सगळे|सगळ्या|ಎಲ್ಲರ|ಎಲ್ಲರೂ|ಎಲ್ಲಾ|எல்லாருக்கும்|எல்லோரும்|எல்லாரும்|எல்லா|అందరి|అందరూ|అన్ని");
const HOUSE_WORDS = P("ghar|house|household|customer|party|person|naam|name|घर|ग्राहक|व्यक्ति|नाव|नाम|ಮನೆ|ಹೆಸರು|வீடு|பெயர்|ఇల్లు|పేరు");

function pad(n: string) {
  return ` ${n} `;
}
function has(n: string, words: string[]) {
  const s = pad(n);
  if (words.some((w) => s.includes(pad(w)))) return true;
  return hasAny(n, words.filter((w) => isSouthernScript(w)));
}
function index(tokens: string[], words: string[]): number {
  for (let i = 0; i < tokens.length; i++) for (const w of words) {
    const parts = w.split(" ");
    if (parts.every((p, j) => tokens[i + j] === p)) return i;
  }
  return -1;
}

// ---------------------------------------------------------------- amounts

/** "jod do", "de do", "kar do" are verbs, not the number two; a lone "ek" is "a/one" ("ek minute", "ek naya ghar"). */
export function amountOf(text: string, today = new Date()): number | null {
  const n = normalize(text).replace(/\b(jod|kar|de|likh|bata|dikha|bhej|save kar|add kar|chhod|daal|rakh)\s+do\b/g, "$1").replace(/(जोड़|जोड|कर|दे|लिख|बता)\s+दो/g, "$1");
  const tokens = tokenize(n);
  const dateIdx = resolveDate(n, today).tokenIdx;
  // English "do"/"to"/"did" are not the Hindi numbers: "How much do I owe", "What do they pay".
  const englishDo = (i: number) => tokens[i] === "do" && (/^(i|you|we|they|it|he|she)$/.test(tokens[i + 1] ?? "") || /^(much|many|what|how|why|where|when|i|you|we|they)$/.test(tokens[i - 1] ?? ""));
  const runs = findNumbers(tokens).filter((r) => !dateIdx.includes(r.start) && !(r.start === r.end && !r.hasDigits && (/^(ek|एक|ak|did|to)$/.test(tokens[r.start]) || englishDo(r.start))));
  if (!runs.length) return null;
  return Math.max(...runs.map((r) => r.value));
}

// ---------------------------------------------------------------- parties

export interface PartyHit {
  id: string;
  name: string;
}

/** A saved household/person named in the text: exact multi-word names first, then fuzzy single tokens. */
export function findParty(text: string, parties: Household[]): PartyHit | null {
  let best: { h: Household; len: number } | null = null;
  for (const h of parties) {
    const names = [h.display_name, h.display_name.replace(/\s+(ji|जी)$/i, ""), ...h.aliases].filter((x) => x && x.trim().length > 1);
    for (const n of names) {
      if (mentions(text, n)) {
        const len = normalize(n).length;
        if (!best || len > best.len) best = { h, len };
      }
    }
  }
  if (best) return { id: best.h.id, name: best.h.display_name };
  const m = matchHousehold(tokenize(normalize(text)), parties);
  if (m && m.score >= 0.85) {
    const h = parties.find((x) => x.id === m.id)!;
    return { id: h.id, name: h.display_name };
  }
  return null;
}

/** Every saved person matched equally well (e.g. "Sharma" -> Sharma ji and Sharma aunty). */
export function findParties(text: string, parties: Household[]): PartyHit[] {
  let bestLen = 0;
  let hits: Household[] = [];
  for (const h of parties) {
    const names = [h.display_name, h.display_name.replace(/\s+(ji|जी)$/i, ""), ...h.aliases].filter((x) => x && x.trim().length > 1);
    let len = 0;
    for (const n of names) if (mentions(text, n)) len = Math.max(len, normalize(n).length);
    if (!len) continue;
    if (len > bestLen) { bestLen = len; hits = [h]; } else if (len === bestLen) hits.push(h);
  }
  return hits.map((h) => ({ id: h.id, name: h.display_name }));
}

const HONORIFIC = "ji|jee|bhai|bhaiya|didi|tai|kaka|kaku|sahab|saheb|aunty|uncle|madam|sir|house|जी|भाई|दीदी|ताई|काका|काकू|साहब";
/** A name that is not saved yet: "Ramesh bhai ko", "Mehta ji se", "pay Ramesh", "from Mehta House". */
export function guessName(text: string): string | null {
  const t = text.replace(/[?!.।,]/g, " ").replace(/\s+/g, " ").trim();
  const hon = t.match(new RegExp(`(?:^|\\s)((?:[\\p{L}\\p{M}]+\\s){0,1}[\\p{L}\\p{M}]+\\s(?:${HONORIFIC}))(?=\\s|$)`, "iu"));
  if (hon) {
    const words = hon[1].split(" ");
    const honor = words.pop()!;
    const keep = [...words.filter((w) => !STOP_NAME.has(normalize(w))), honor];
    if (keep.length > 1 && !STOP_NAME.has(normalize(keep[0]))) return keep.join(" ");
  }
  // Marathi joins the postposition to the honorific: "गुप्ता जींचा", "जींना", "जींकडून", "भाऊला".
  const mr = t.match(/(?:^|\s)([\p{L}\p{M}]+)\s+(जी|भाऊ|ताई|काका|काकू)ं?(?:चा|ची|चे|च्या|कडून|कडे|ला|ना|ने)(?=\s|$)/u);
  if (mr && !STOP_NAME.has(normalize(mr[1]))) return `${mr[1]} ${mr[2]}`;
  const south = t.match(/(?:^|\s)([\p{L}\p{M}]+)\s+(?:ಅವರ\S*|ಅವರು|ಮನೆ\S*|அவர்\S*|அவங்க\S*|வீட்\S*|கிட்ட\S*|గారు|గారి\S*|ఇంట\S*|దగ్గర)(?=\s|$)/u);
  if (south && !STOP_NAME.has(normalize(south[1])) && /[\u0b80-\u0cff]/.test(south[1])) return south[1];
  const en = t.match(/\b(?:owe|pay|paid|to|from|gave)\s+((?:[A-Z][\p{L}]+)(?:\s+[A-Z][\p{L}]+)*)/u);
  if (en) return en[1];
  return null;
}

// ---------------------------------------------------------------- household names in "add" requests

const STOP_NAME = new Set(P(
  "can|could|would|will|you|please|pls|kindly|plz|add|create|save|register|make|new|a|an|the|called|named|as|my|for|me|kar|karo|kardo|kar do|karna|karein|kariye|kijiye|kar dijiye|do|dijiye|dena|jod|jodo|jod do|joddo|jodna|jodiye|banao|bana|naya|nayi|naye|navin|naveen|ek|ghar|ka|ki|ke|ko|hai|hain|aur|also|bhi|ye|yeh|is|isko|use|unka|unki|mera|mere|meri|aap|tum|zara|jara|sakte|sakti|ho|hoga|ok|okay|mahine|mahina|month|monthly|per|rupaye|rupay|rupees|rs|salary|pagaar|pagar|tankhwah|ke|kaam|wala|wali|ghar ka|naam|name|is|with|at|to|of|jodna hai|add karna hai|please add|household|customer|party|person|hai na|na|kya|आप|कृपया|जोड़|जोड़ो|जोड|जोडो|जोड़ दो|जोडा|नया|नए|नई|एक|घर|का|की|के|को|है|हैं|करो|कर|दो|दीजिए|महीना|महीने|महिना|महिन्याला|रुपये|पगार|नवीन|नवा|आणि|और|भी|नाम|नाव",
));

/** The name in "Can you add Mehta House?", "Sharma ji ka ghar add karo", "Mehta House jod do". null = not said. */
export function addedName(text: string): string | null {
  const first = text.split(/[.।!\n]|\s+(?:and|aur|और)\s+(?=(?:mahine|mahina|month|salary|pagaar|महीने|महिन्याला))/i)[0] ?? text;
  const words = first.replace(/[?,:;"“”]/g, " ").split(/\s+/).filter(Boolean);
  const keep: string[] = [];
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const low = normalize(w);
    if (!low) continue;
    const num = findNumbers([low]);
    if (num.length && (num[0].hasDigits || num[0].hasMultiplier || /^(ek|do|teen|chaar|char|paanch|panch|chhah|saat|aath|nau|das|एक|दो|तीन|चार|पांच|पाच)$/.test(low))) continue;
    if (w === "₹") continue;
    // "House"/"Bhavan" is part of a name only right after a name word ("Mehta House"), never on its own.
    if (/^(house|bhavan|niwas|nivas|ji|जी|bhai|भाई)$/i.test(w)) { if (keep.length) keep.push(w); continue; }
    if (STOP_NAME.has(low)) continue;
    keep.push(w);
  }
  const name = keep.join(" ").trim();
  if (!name || name.length < 2) return null;
  return name.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
}

/** The monthly pay said in an add request ("Mahine ke teen hazaar", "₹4,000 salary"). */
export function payOf(text: string): number | null {
  return amountOf(text);
}

// ---------------------------------------------------------------- the resolver

const FRESH_MS = 10 * 60 * 1000;

export interface ResolveOptions {
  jobNames?: string[];
  today?: Date;
  /** People who are owed money (open or settled obligations) - decides the direction of "X ka advance?". */
  owedParties?: Set<string>;
  /** People who gave an incoming advance. */
  advanceParties?: Set<string>;
}

export function resolve(text: string, parties: Household[], ctx: ConvContext, opts: ResolveOptions = {}): Resolved {
  const r = resolveOne(text, parties, ctx, opts);
  // Two saved people match equally ("Sharma" -> Sharma ji / Sharma aunty): name both, answer nobody yet.
  const hits = findParties(text, parties);
  if (r.kind === "lookup" && hits.length > 1 && !r.followup) return { ...r, partyId: null, partyName: null, candidates: hits };
  return r;
}

function resolveOne(text: string, parties: Household[], ctx: ConvContext, opts: ResolveOptions): Resolved {
  const today = opts.today ?? new Date();
  const raw = text.trim();
  const n = normalize(raw);
  if (!n) return { kind: "pass" };
  const tokens = tokenize(n);
  const party = findParty(raw, parties);
  const amount = amountOf(raw, today);
  const asks = has(n, ASK) || (/[?？]\s*$/.test(raw) && amount == null);
  const obligation = has(n, OBLIGATION);
  const paidVerb = has(n, PAID) || /\b(did|have|had)\s+I\b.*\bpa(y|id)\b/i.test(raw);
  const recvVerb = has(n, RECEIVED);
  const advance = has(n, ADVANCE);
  const salary = has(n, SALARY);
  const remain = has(n, REMAIN);
  const ne = index(tokens, NE);
  const neByOther = ne > 0 && !/^(main|hum|मैं|हम)$/.test(tokens[ne - 1]);
  const self = has(n, SELF) || /\bI\b/.test(raw);
  const from = has(n, FROM);
  const to = has(n, TO);
  const isJob = (opts.jobNames ?? []).some((j) => mentions(raw, j));
  const fresh = !!ctx.measure && (!ctx.at || Date.now() - ctx.at < FRESH_MS);

  // ---- checking whether something was added (never creates anything)
  if (has(n, CHECK) || (/\b(did|have|has)\s+(you|it)\b/i.test(raw) && /\badd(ed)?\b/i.test(raw))) {
    const name = party?.name ?? addedName(raw.replace(/\b(did|have|has|you|it|been|already|added|add|hua|hui|kya|ho|gaya|gya|kiya|diya|jud|jod|liya|chuka|saved?|is|was|there)\b/gi, " "));
    return { kind: "check_party", name, partyId: party?.id ?? null };
  }

  // ---- settling an account ("hisaab barabar")
  if (has(n, SETTLE) && (party || ctx.partyId)) {
    return { kind: "settle", partyId: party?.id ?? ctx.partyId ?? null, partyName: party?.name ?? ctx.partyName ?? null, self: self || paidVerb };
  }

  // ---- adding a household (polite questions included); money cues mean it is not an add-household request
  const addWord = has(n, ADD);
  if (addWord && !paidVerb && !recvVerb && !obligation && !advance && !isJob && !/\b(ek aur|one more|another)\b/i.test(n)) {
    const name = addedName(raw);
    const existing = name ? findParty(name, parties) : null;
    if (name || has(n, HOUSE_WORDS)) {
      if (existing && nameKey(existing.name.replace(/\s+(ji|जी)$/i, "")) === nameKey(name!.replace(/\s+(ji|जी)$/i, ""))) {
        return { kind: "check_party", name: existing.name, partyId: existing.id };
      }
      return { kind: "add_party", name, pay: payOf(raw) };
    }
  }

  // ---- follow-ups: "Aur pichhle mahine?", "Aur Mehta ji se?", "and last month?"
  const startsFollow = FOLLOW.some((w) => n === w || n.startsWith(w + " "));
  const period = periodOf(raw, today);
  if (fresh && !obligation && !paidVerb && !recvVerb && amount == null && ((startsFollow && (period || party || guessName(raw) || /pehle|pahle|earlier|before|पहले|आधी/.test(n))) || (tokens.length <= 4 && (period || party) && !advance && !salary) || (asks && !party && !advance && !salary && /pehle|pahle|earlier|before|पहले|आधी/.test(n)))) {
    const guess = party ? null : guessName(raw);
    return {
      kind: "lookup", measure: ctx.measure!, partyId: party ? party.id : guess ? null : ctx.partyId ?? null, partyName: party?.name ?? guess ?? ctx.partyName ?? null,
      period: period || (/pehle|pahle|earlier|before|पहले|आधी/.test(n) ? "" : ctx.period ?? ""), periodGiven: !!period, followup: true,
    };
  }

  // ---- salary received: "Sharma ji se kitni tankhwah mili?"
  const all = has(n, ALL);
  const guess = party ? null : guessName(raw);
  if (salary && recvVerb && asks && amount == null && !advance && (party || (guess && !all))) {
    return { kind: "lookup", measure: "salary_received", partyId: party?.id ?? null, partyName: party?.name ?? guess, period, periodGiven: !!period, followup: false };
  }

  // ---- the balance: "Sharma ji का कितना हुआ", "Sharma ji ka hisaab", "How much does Sharma ji owe me?"
  //      employer -> salary still to receive this month; a person she pays -> money still to pay.
  const owesMe = /\bowes?\s+me\b/i.test(raw) || /\bdo\s+I\s+get\b/i.test(raw);
  if ((has(n, BALANCE) || owesMe) && amount == null && !advance && !paidVerb && (!obligation || owesMe) && !(isJob && !party)) {
    if (party) {
      const h = parties.find((x) => x.id === party.id)!;
      return isEmployer(h)
        ? { kind: "lookup", measure: "balance_due", partyId: party.id, partyName: party.name, period, periodGiven: !!period, followup: false }
        : { kind: "lookup", measure: "to_pay", partyId: party.id, partyName: party.name, period: "", periodGiven: false, followup: false };
    }
    if (!all) {
      // A name that is not saved is reported, never swapped for someone else or for everyone's total.
      if (guess || !fresh || !ctx.partyId) return { kind: "lookup", measure: "balance_due", partyId: null, partyName: guess, period, periodGiven: !!period, followup: false };
      const h = parties.find((x) => x.id === ctx.partyId);
      const measure: Measure = h && !isEmployer(h) ? "to_pay" : "balance_due";
      return { kind: "lookup", measure, partyId: ctx.partyId, partyName: ctx.partyName ?? null, period: period || ctx.period || "", periodGiven: !!period, followup: true };
    }
  }

  // Service jobs ("Activa ka kitna mila tha?") and salary/payday questions stay on their own paths.
  if (isJob && !party) return { kind: "pass" };
  // Salary or fees received from a house she works for: checked against what was due before saving.
  if (salary && party && !asks && !obligation && !advance && !self && (recvVerb || (neByOther && (paidVerb || tokens.some((t) => /^(di|diya|diye|दी|दिया|दिए|दिली|दिला|दिले)$/.test(t)))))) {
    const h = parties.find((x) => x.id === party.id);
    if (h && isEmployer(h)) return { kind: "salary_in", partyId: h.id, amount, date: resolveDate(raw, today).date };
  }
  if (salary && !obligation && !paidVerb) return { kind: "pass" };

  // ---- money going OUT, planned: "Sharma ji ko (₹500) (advance) dena hai"
  // ("Prakash ko mujhe 5000 dena hai" is the other way round: Prakash pays HER. Never her debt.)
  if (obligation && oweDirection(raw) === "they_owe") return { kind: "pass" };
  if (obligation) {
    if (asks && amount == null) {
      return { kind: "lookup", measure: "to_pay", partyId: party?.id ?? null, partyName: party?.name ?? guessName(raw), period: "", periodGiven: false, followup: false };
    }
    if (!party && !guessName(raw) && amount == null) return { kind: "pass" };
    return { kind: "record", money: "obligation", partyId: party?.id ?? null, partyName: party?.name ?? guessName(raw), amount, label: advance ? "advance" : "" };
  }

  // "kitna baaki hai dena" / "how much is left to pay" without the exact phrase
  if (asks && remain && (has(n, P("dena|dene|pay|देना|देने|द्याय|ಕೊಡ|கொடுக்க|ఇవ్వ")) || /\bowe\b/i.test(raw))) {
    return { kind: "lookup", measure: "to_pay", partyId: party?.id ?? null, partyName: party?.name ?? null, period: "", periodGiven: false, followup: false };
  }

  // ---- direction of a "diya / paid" verb: "X ne diye" = X gave me (in); "maine X ko diye" = I paid (out)
  const paidMe = /\b(paid|gave)\s+me\b/i.test(raw) || has(n, P("mujhe|mujhko|मुझे|मला|ನನಗೆ|எனக்கு|నాకు"));
  const outgoingVerb = paidVerb && !neByOther && !from && !paidMe && !recvVerb;
  // A question needs no subject ("kitna diya tha?" = what I gave). A record needs one ("maine", "X ko", "paid X").
  const outgoing = outgoingVerb && (self || to || /\bpaid\s+(?!me\b)/i.test(raw) || /\bgave\s+(?!me\b)/i.test(raw) || (asks && amount == null));
  const incoming = recvVerb || neByOther || (from && !outgoing) || paidMe;

  if (outgoing) {
    if (asks && amount == null) {
      const useCtx = !party && fresh;
      return {
        kind: "lookup", measure: "paid_out", partyId: party?.id ?? (useCtx ? ctx.partyId ?? null : null),
        partyName: party?.name ?? guessName(raw) ?? (useCtx ? ctx.partyName ?? null : null), period, periodGiven: !!period, followup: false,
      };
    }
    if (!party && !guessName(raw) && amount == null) return { kind: "pass" };
    return { kind: "record", money: "payment_out", partyId: party?.id ?? null, partyName: party?.name ?? guessName(raw), amount, label: advance ? "advance" : "" };
  }

  // ---- money coming IN: look-ups are answered here; recording stays on the existing parser
  if (incoming && asks && amount == null && party && (advance || !salary)) {
    return { kind: "lookup", measure: "advance_in", partyId: party.id, partyName: party.name, period, periodGiven: !!period, followup: false };
  }
  if (incoming && asks && amount == null && !party && advance && !all) {
    return { kind: "lookup", measure: "advance_in", partyId: null, partyName: guess, period, periodGiven: !!period, followup: false };
  }
  if (incoming) return { kind: "pass" };

  // ---- "Sharma ji ka advance?" - direction not said
  if (advance && party && amount == null && (asks || /[?？]/.test(raw) || tokens.length <= 5)) {
    // Recent context settles the direction only when it was itself about an advance or money owed.
    if (fresh && ctx.partyId === party.id && (ctx.measure === "advance_in" || ctx.measure === "to_pay")) {
      return { kind: "lookup", measure: ctx.measure, partyId: party.id, partyName: party.name, period: period || ctx.period || "", periodGiven: !!period, followup: true };
    }
    // Direction by role: an advance from an employer is incoming. Ask only when the same person is also
    // owed money (or, for a person she pays, has both an advance and money owed).
    const h = parties.find((x) => x.id === party.id)!;
    const owes = !!opts.owedParties?.has(party.id);
    const gave = !!opts.advanceParties?.has(party.id);
    if (owes && (gave || isEmployer(h))) return { kind: "clarify", partyId: party.id, partyName: party.name, amount };
    if (owes) return { kind: "lookup", measure: "to_pay", partyId: party.id, partyName: party.name, period: "", periodGiven: false, followup: false };
    return { kind: "lookup", measure: "advance_in", partyId: party.id, partyName: party.name, period, periodGiven: !!period, followup: false };
  }
  // "Gupta ji ka advance kitna hua" for a name that is not saved
  if (advance && !party && amount == null && asks && guess && !all) {
    return { kind: "lookup", measure: "advance_in", partyId: null, partyName: guess, period, periodGiven: !!period, followup: false };
  }
  return { kind: "pass" };
}

/** Joins a clarification answer ("mila tha", "dena hai") to the request that needed it. */
export function withClarification(original: string, answer: string): string {
  return `${original.replace(/[?？]\s*$/, "")} ${answer.replace(/[?？.।]\s*$/, "")}?`.trim();
}
