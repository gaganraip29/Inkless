// Item lists without the model, for the two books the credit rules do not cover:
//   her own spending   "doodh 40, sabzi 60 aur aata 200 ka kharcha"  -> one expense of ₹300 with three items
//   a job with parts   "Splendor mein puncture aur oil change, 400"  -> one job of ₹400 with two items
// Strict, like creditRules: each claims a sentence only when its own words are there (a spending word; a
// "X mein / X ka" job with parts), and leaves everything else to the rules that read it before.
import { normalize, tokenize } from "./normalize";
import { findNumbers, isMoneyRun } from "./numbers";
import { readItems, type LineItem } from "./items";
import { isQuestion, moneyKind } from "./services";
import { SPEND_HEADS } from "./categories";

const SPEND = /\b(kharch\w*|kharid\w*|khareed\w*|spent|spend|bought|shopping|bazaar|bazar)\b|खर्च|खरीद|ख़रीद|विकत घेत|बाजार|ಖರ್ಚು|ಖರೀದಿ|செலவு|வாங்கினேன்|ఖర్చు|కొన్నాను/iu;
// Words that say which spending head it is; "other" when none fits.
const HEAD_WORDS: [string, RegExp][] = [
  ["ration", /\b(ration|kirana|kirane|doodh|dudh|milk|sabzi|sabji|vegetables?|aata|atta|chawal|rice|dal|daal|tel|oil|cheeni|sugar|namak|masala|ande|eggs?|bread|pav|grocer\w*)\b|राशन|किराना|किराणा|दूध|सब्जी|सब्ज़ी|भाजी|आटा|चावल|तांदूळ|दाल|डाळ|तेल|चीनी|साखर|अंडे|ದಿನಸಿ|ಹಾಲು|ತರಕಾರಿ|ಅಕ್ಕಿ|மளிகை|பால்|காய்கறி|அரிசி|కిరాణా|పాలు|కూరగాయలు|బియ్యం/iu],
  ["medicine", /\b(dawai|dawa|dava|medicine|tablet|goli|doctor|hospital)\b|दवाई|दवा|औषध|डॉक्टर|ಔಷಧಿ|மருந்து|మందు/iu],
  ["travel", /\b(auto|bus|train|metro|petrol|diesel|rickshaw|taxi|kiraya\s+gaadi|ticket)\b|ऑटो|बस|ट्रेन|पेट्रोल|रिक्शा|ಬಸ್|ಆಟೋ|பஸ்|ஆட்டோ|బస్|ఆటో/iu],
  ["bills", /\b(bill|bijli|light|electricity|recharge|mobile|gas|cylinder|water)\b|बिल|बिजली|रिचार्ज|गैस|ಬಿಲ್|பில்|బిల్లు/iu],
  ["school", /\b(school|fees?|kitab|books?|copy|uniform)\b|स्कूल|फीस|किताब|शाळा|ಶಾಲೆ|பள்ளி|స్కూల్/iu],
];

export interface SpendRead { head: string; headName: string; items: LineItem[]; total: number | null; mismatch: number | null }

/** "doodh 40, sabzi 60 aur aata 200 ka kharcha" -> the head (ration), the items and the total; else null. */
export function spendItems(text: string, today = new Date()): SpendRead | null {
  if (isQuestion(text) || !SPEND.test(text)) return null;
  const r = readItems(text, [], today);
  if (!r || r.items.length < 1) return null;
  const words = [text, ...r.items.map((x) => x.name)].join(" ");
  const head = HEAD_WORDS.find(([, re]) => re.test(words))?.[0] ?? "other";
  const h = SPEND_HEADS.find((x) => x.id === head) ?? SPEND_HEADS[SPEND_HEADS.length - 1];
  return { head: h.id, headName: h.name.en, items: r.items, total: r.total, mismatch: r.mismatch };
}

// "Splendor mein / ki / ka / ke …", "Splendor मध्ये …", "for the Splendor": the thing worked on, then its parts.
const ANCHOR = /^\s*(.{2,40}?)\s+(?:mein|me|ki|ka|ke|par|pe|में|की|का|के|पर|मध्ये|ची|चे|चा|ला)\s+(.+)$/iu;
const JOIN = /\s*(?:\s(?:aur|and|or|और|आणि|व|ಮತ್ತು|மற்றும்|మరియు)\s)\s*/iu;
const VERB_TAIL = /\s+(?:kiya|kiye|ki|kar\s+diya|kar\s+diye|ho\s+gaya|ho\s+gayi|hua|hui|done|did|kela|keli|kele|केला|केली|केले|किया|किए|की|हो गया|हुआ|झाला|झाले)\s*$/iu;

export interface JobRead { name: string; items: LineItem[]; amount: number; kind: "charged" | "received" | "unspecified" }

/** "Splendor mein puncture aur oil change, 400" -> job "Splendor" with two items and ₹400; else null. */
export function jobItems(text: string, today = new Date()): JobRead | null {
  if (isQuestion(text)) return null;
  const m = text.match(ANCHOR);
  if (!m) return null;
  const name = m[1].replace(/^\p{Ll}/u, (c) => c.toUpperCase()).trim();
  const rest = m[2];
  // Parts with their own prices ("puncture 100 aur oil change 300") or with counts: the item reader.
  const priced = readItems(rest, [name], today);
  if (priced && priced.total != null) return { name, items: priced.items, amount: priced.total, kind: moneyKind(text) };
  // Plain parts and one amount at the end: "puncture aur oil change, 400 (mile)".
  const joined = normalize(rest.replace(/[,،]/g, " aur "));
  const tokens = tokenize(joined);
  const money = findNumbers(tokens).filter((r) => isMoneyRun(tokens, r));
  if (money.length !== 1) return null;
  const run = money[0];
  const before = " " + tokens.slice(0, run.start).join(" ") + " ";
  const parts = before.replace(VERB_TAIL, "").split(JOIN).map((s) => s.trim()).filter((s) => s && /\p{L}/u.test(s) && s.split(" ").length <= 4);
  if (parts.length < 2) return null; // one thing and an amount is an ordinary job: parseServices reads it
  return { name, items: parts.map((p) => ({ name: p.replace(/^\p{Ll}/u, (c) => c.toUpperCase()), qty: null, price: null })), amount: run.value, kind: moneyKind(text) };
}
