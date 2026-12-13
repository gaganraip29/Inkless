// The shop's voice khata: "Ramesh took 2 cookies and 2 teas, 70 rupees" becomes an item list with the total SHE
// said (prices are never guessed), read on the phone in any of the six languages. Later: what is still unpaid.
import { findNumbers } from "./numbers";
import { normalize } from "./normalize";
import { isQuestion, mentions, nameKey, type ServiceJob, type ShopItem } from "./services";
import { nameIn } from "./creditRules";
import type { Household } from "./types";

export type { ShopItem };

export const itemsText = (items?: ShopItem[] | null): string => (items ?? []).map((i) => (i.qty != null ? `${i.qty} ${i.name}` : i.name)).join(", ");

const TOOK = /\b(took|taken|takes|bought|buys|had|ate|drank|liya|liye|le gaya|le gayi|le gaye|kharida|khaya|piya|udhaar|udhar|gave)\b|\bko\b.*\b(diya|diye)\b|लिया|लिए|लिये|ले गया|ले गई|ले गए|खरीदा|खाया|पिया|घेतल|उधार|को.*(दिया|दिए)|ತೆಗೆದುಕೊಂಡ|ತಗೊಂಡ|ಖರೀದಿ|ತಿಂದ|ಕುಡಿದ|ಸಾಲ|ಗೆ .*ಕೊಟ್ಟೆ|வாங்க|எடுத்த|சாப்பிட|குடித்த|கடன்|తీసుకున్న|కొన్న|తిన్న|తాగా|అప్పు/i;
/** Money coming back, or cash paid: not something put on the slate. */
const PAID = /\b(paid|pays|returned|repaid|mila|mile|received)\b|\bgave (me|us)\b|\bne\b.*\b(diya|diye)\b|ने.*(दिया|दिए)|मिल|ಕೊಟ್ಟರು|ಕೊಟ್ರು|ಸಿಕ್ಕ|கொடுத்தார்|కొట్టారు|ఇచ్చారు/i;
/** She is the one who took it: her debt, not a customer's. */
const SHE_TOOK = /\bi (took|bought|had)\b|(maine|मैंने).*(liya|kharida|लिया|लिए|खरीदा)|(ನಾನು).*(ತೆಗೆದು|ತಗೊಂಡೆ)|(நான்).*வாங்கினேன்|(నేను).*తీసుకున్నాను/i;
const SEPARATOR = new Set("and aur plus & + , और आणि ಮತ್ತು மற்றும் మరియు".split(" "));
const ONE = new Set(["a", "an"]);
const NOT_AN_ITEM = new Set((
  "he she they then also each took taken takes bought buys had has have ate drank got gave on credit udhaar udhar the from of my me shop today for total cost costs costing worth is it pay later will with also them him her " +
  "ne ko se ka ke ki liya liye li le gaya gayi gaye kharida khaya piya diya diye aaj saman samaan saaman saamaan maal stuff things items rupees rupee rupaye rupaiye rs " +
  "ने को से का के की लिया लिए लिये ली ले गया गई गए खरीदा खाया पिया उधार घेतले घेतला घेतली दिया दिए आज सामान माल रुपये रुपए च्या चे ची " +
  "ತೆಗೆದುಕೊಂಡರು ತೆಗೆದುಕೊಂಡ ತೆಗೆದುಕೊಂಡಳು ತೆಗೆದುಕೊಂಡನು ತಗೊಂಡರು ತಗೊಂಡ್ರು ತಗೊಂಡ ಖರೀದಿಸಿದರು ಖರೀದಿ ತಿಂದರು ಕುಡಿದರು ಸಾಲ ಇವತ್ತು ಇಂದು ಅಂಗಡಿಯಿಂದ ಸಾಮಾನು ರೂಪಾಯಿ " +
  "வாங்கினார் வாங்கினாள் எடுத்தார் சாப்பிட்டார் குடித்தார் கடன் இன்று பொருள் ரூபாய் " +
  "తీసుకున్నాడు తీసుకున్నారు తీసుకుంది కొన్నారు తిన్నారు అప్పు ఈరోజు సామాన్లు రూపాయలు"
).split(" "));

const digits = (s: string) => s.replace(/[०-९೦-೯౦-౯௦-௯]/g, (d) => normalize(d));
const NUM = "(\\d+)";
/** A total said as one: "total 70", "ಒಟ್ಟು 70". */
const SAID_TOTAL = new RegExp("(?:\\btotal|\\bin all|ಒಟ್ಟು|कुल|एकूण|மொத்தம்|మొత్తం)\\s*(?:is\\s+|of\\s+|bill\\s+)?(?:₹\\s*)?" + NUM + "(?:\\s*(?:rupees?|rupaye|rs\\b|₹|रुपये|ರೂಪಾಯಿ\\p{M}*\\p{L}*))?", "giu");
/** An amount said as money; "after" the thing (tea for 20) or "before" it (20 ka tea). */
const MONEY_AFTER = [
  /(?:₹|\brs\.?|\binr)\s*(\d+)/gi,
  /(\d+)\s*(?:rupees?|rupaye|rupaiye|rupay|rs\b|₹|रुपये|रुपए|ರೂಪಾಯಿ[\p{M}\p{L}]*|ரூபாய்|రూపాయలు|రూపాయ\p{L}*)/giu,
  /(?:\bfor|\bworth|\bcosts?|\bcosting|\bat)\s+(?:₹\s*)?(\d+)/giu,
];
const MONEY_BEFORE = /(\d+)\s*(?:rupees?\s+|rupaye\s+|रुपये\s+)?(?:ka|ke|का|के|च्या|चे)(?=\s)/giu;

const isStop = (tok: string) => SEPARATOR.has(tok.toLowerCase()) || NOT_AN_ITEM.has(tok.toLowerCase()) || /^⟨/.test(tok);

interface Walked { items: ShopItem[]; loose: number[]; said: number | null; marked: number }

/** "… Save it." said with the sale is for the app, not something he took. */
const TO_THE_APP = /(?<![\p{L}\p{M}])(?:(?:please\s+|and\s+|haan\s+)*(?:save(?:\s+(?:it|this|that))?|note(?:\s+(?:it|this|down))?|write\s+(?:it|this)(?:\s+down)?|likh\s*(?:do|lo|de|dena|lena)|save\s+kar(?:o|\s+do|\s+lo)?)|(?:लिख|सेव)\s*(?:दो|लो|दे|करो|कर\s+दो)|सेव्ह\s*करा?|ಸೇವ್\s*ಮಾಡಿ|ಸೇವ್\s*ಮಾಡು|ಬರೆಯಿರಿ|ಬರೆದುಕೊಳ್ಳಿ|சேவ்\s*பண்ணு(?:ங்க)?|సేవ్\s*చేయండి|సేవ్\s*చేయి)(?![\p{L}\p{M}])/giu;

/** Words -> items with their own price where one was said; amounts belonging to no item are "loose". */
function walk(text: string, names: string[]): Walked {
  let said: number | null = null, marked = 0;
  let t = digits(text.normalize("NFC")).replace(/(?<=\d),(?=\d{2,3}\b)/g, ""); // 50,000
  t = t.replace(TO_THE_APP, " ");
  t = t.replace(SAID_TOTAL, (_m, n: string) => { said = Number(n); marked++; return " , "; });
  t = t.replace(MONEY_BEFORE, (_m, n: string) => { marked++; return " ⟨<" + n + "⟩ "; });
  for (const re of MONEY_AFTER) t = t.replace(re, (_m, n: string) => { marked++; return " ⟨" + n + "⟩ "; });
  const tokens = t.replace(/([&+,])/g, " $1 ").split(/[\s.!?।;:]+/).filter(Boolean);
  const items: ShopItem[] = [], loose: number[] = [];
  let cur: ShopItem | null = null, words: string[] = [], before: number | null = null;
  const flush = () => {
    if (cur && words.length) items.push({ ...cur, name: words.join(" ") });
    cur = null; words = [];
  };
  const start = (qty: number | null) => { flush(); cur = { name: "", qty, amount: before }; before = null; };
  tokens.forEach((tok, i) => {
    const low = tok.toLowerCase(), n = normalize(tok);
    const money = tok.match(/^⟨(<?)(\d+)⟩$/);
    if (money) {
      const v = Number(money[2]);
      if (money[1]) before = v;
      else if (cur && words.length) { cur.amount = v; flush(); }
      else loose.push(v);
      return;
    }
    if (SEPARATOR.has(low)) { flush(); return; }
    if (NOT_AN_ITEM.has(low) || names.some((x) => x && n.startsWith(x))) return;
    if (/^\d+$/.test(tok)) {
      const v = Number(tok);
      // A number with nothing but small words after it closes the item: its price (or, if tiny, how many).
      const rest = tokens.slice(i + 1);
      const sep = rest.findIndex((x) => SEPARATOR.has(x.toLowerCase()));
      const closes = rest.slice(0, sep < 0 ? rest.length : sep).every(isStop);
      if (closes && cur && words.length) {
        if (v >= 5) cur.amount = v; else cur.qty ??= v;
        flush();
      } else if (closes && !words.length && items.length && v >= 5) loose.push(v);
      else start(v);
      return;
    }
    const qty = ONE.has(low) ? 1 : findNumbers([n])[0]?.value;
    if (qty !== undefined) { start(qty); return; }
    if (!cur) start(null);
    words.push(tok);
  });
  flush();
  if (before !== null) loose.push(before);
  return { items, loose, said, marked };
}

/** The total she said, or the sum of the prices said; an item's price is never guessed. */
function totalOf(w: Walked): { items: ShopItem[]; total: number | null } | null {
  let { items, said } = w;
  if (said === null && w.loose.length > 1) return null; // several stray amounts: the model reads those
  let total = said ?? w.loose[0] ?? null;
  const priced = items.filter((i) => i.amount != null);
  if (total === null && priced.length) {
    total = priced.reduce((a, i) => a + i.amount!, 0);
    // "2 cookies and 2 teas for 70": one amount after several things is the bill, not the last one's price.
    if (priced.length === 1 && items.length > 1 && items[items.length - 1].amount != null) items = items.map((i) => ({ ...i, amount: null }));
  }
  if (items.length === 1 && total !== null && items[0].amount === null) items = [{ ...items[0], amount: total }];
  return { items, total };
}

/** A list kept as one text ("1 T 1 bun maska", from the AI or an older record), as separate items. */
export function cleanItems(items?: ShopItem[] | null): ShopItem[] {
  // (an earlier version kept her "save it" as a thing he took)
  return (items ?? []).filter((i) => i.name.replace(TO_THE_APP, "").trim() !== "").flatMap((i) => {
    if (i.qty !== null || !/\d/.test(i.name)) return [i];
    const w = walk(i.name, []);
    if (w.items.length < 2) return [i];
    return w.items.map((x) => ({ ...x, amount: x.amount ?? null }));
  });
}

/** "cold drinks ₹50, vegpuff ₹20": what she is asked to confirm. */
export const itemsWithPrices = (items: ShopItem[]): string =>
  items.map((i) => itemsText([i]) + (i.amount != null && items.length > 1 ? " ₹" + i.amount.toLocaleString("en-IN") : "")).join(", ");

export interface ShopSale { name: string; items: ShopItem[]; total: number | null }

/** The items on the slate, or null when the sentence is not one (money only, a payment, a question). */
export function readShopSale(text: string, households: Household[], customers: { name: string }[]): ShopSale | null {
  if (isQuestion(text) || PAID.test(text) || SHE_TOOK.test(text)) return null;
  const known = customers.find((c) => mentions(text, c.name))?.name;
  // Without "took", only a list addressed to someone: "Abhishek, 1 tea 1 bun, 70".
  const listed = /^\s*[^\d\s,:]+\s*[,:]/u.test(text) || (!!known && normalize(text).startsWith(normalize(known)));
  const took = TOOK.test(text);
  if (!took && !listed) return null;
  const name = known
    ?? text.match(/^\s*(\p{Lu}[\p{L}\p{M}]+)(?=\s*[,:]|\s+(?:took|takes|bought|buys|had|has|ate|drank|ne)\b)/u)?.[1]
    ?? nameIn(text, normalize(text), households, customers)?.name;
  if (!name) return null;
  const w = walk(text, normalize(name).split(" "));
  if (!took && !(w.marked && w.items.some((i) => i.qty !== null))) return null;
  const sale = totalOf(w);
  return sale && sale.items.length ? { name, ...sale } : null;
}

export type TabAsk = "items" | "owes" | "took" | "item" | "missing" | "full";

const PRICE_WORDS = /how much|price|cost|amount|rupees|owe|\bpay\b|kitn\w*|कितन|कितने|किती|किंमत|ಎಷ್ಟ|ಹಣ|ಬೆಲೆ|எவ்வளவு|விலை|ఎంత|ధర/i;
const ITEM_WORDS = /\bwhat\b|\bwhich\b|\bitems?\b|क्या|काय|कोणत|ಏನು|ಯಾವ|ఏమి|ఏం|என்ன/i;
const WHEN_WORDS = /\bwhen\b|\bdate\b|\btime\b|\bdetails?\b|कब|कधी|ಯಾವಾಗ|எப்போது|ఎప్పుడు/i;
const OWES_WORDS = /\bowe|\bpay\b|\bdue\b|pending|balance|baaki|baki|बाकी|ಬಾಕಿ|ಕೊಡಬೇಕ|பாக்கி|బాకీ/i;

/** Words in a question that are not the thing asked about. */
const NOT_THE_THING = new Set((
  "what which is are was were the a an of for to from on in at i we he she him her his their my me you it this that these those sell sold selling give gave given buy bought take took taken takes " +
  "price cost amount rate rupees rupee rs how much many money did do does has have had owe owes owed pay paid due pending balance total all altogether bill so far till until now today yesterday " +
  "item items thing things stuff credit customer shop and please tell say can ka ke ki ko ne se kya kitna kitne kitni hai tha liya liye diya daam " +
  "का के की को ने से क्या कितना कितने कितनी है था लिया लिए दिया दाम कीमत ಏನು ಎಷ್ಟು ಬೆಲೆ ಕೊಟ್ಟೆ ತೆಗೆದುಕೊಂಡರು"
).split(" "));
/** How it came, not what it was: a "cold drink bottle" is a cold drink. */
const CONTAINERS = new Set("bottle packet pack plate cup glass piece box can tin kg kilo litre liter gram dozen".split(" "));

const one = (w: string) => w.replace(/['’]s?$/, "").replace(/(?<=..)s$/, "");
const words = (s: string) => normalize(s).split(" ").filter(Boolean).map(one);

/** Items only, the total, one item's price, or everything: what her question is after. */
export function askedTab(question: string, items: ShopItem[], customer = ""): { kind: TabAsk; item: string | null } {
  const names = words(customer);
  const asked = question.split(/[\s,.;:!?।"“”()₹]+/u).filter((w) => w && !/\d/.test(w))
    .filter((w) => !NOT_THE_THING.has(w.toLowerCase()) && !names.some((n) => one(normalize(w)).startsWith(n)));
  const want = asked.map((w) => one(normalize(w))), joined = want.join("");
  // Every word she used is in the item's name, or the item's own name (without "bottle", "packet") is in hers.
  const hits = [...new Set(items.map((i) => i.name))].filter((name) => {
    const have = words(name), core = have.filter((w) => !CONTAINERS.has(w)).join("");
    return (want.length > 0 && (want.every((w) => have.includes(w)) || have.join("").includes(joined))) || (core.length > 1 && words(question).join("").includes(core));
  });
  const price = PRICE_WORDS.test(question);
  if (WHEN_WORDS.test(question) || (/how much/i.test(question) && /\bwhat\b/i.test(question))) return { kind: "full", item: null };
  if (hits.length && price) return { kind: "item", item: hits[0] };
  // English only: in other languages a leftover word is as likely a verb as a thing.
  if (price && asked.length && /\b(price|cost|rate|for|of)\b/i.test(question)) return { kind: "missing", item: asked.join(" ").toLowerCase() };
  if (price) return { kind: OWES_WORDS.test(question) ? "owes" : "took", item: null };
  return { kind: ITEM_WORDS.test(question) ? "items" : "full", item: null };
}

export interface TabLine { items: ShopItem[]; amount: number; left: number; at?: string; date: string }

/** What a customer still owes, and what it is for: their payments settle the oldest things first. */
export function openTab(jobs: ServiceJob[], name: string): { left: number; lines: TabLine[] } {
  const mine = jobs.filter((j) => nameKey(j.name) === nameKey(name)).sort((a, b) => (a.date + (a.at ?? "")).localeCompare(b.date + (b.at ?? "")));
  let paid = mine.reduce((a, j) => a + (j.received ?? 0), 0);
  const lines: TabLine[] = [];
  for (const j of mine) {
    if (!j.charged) continue;
    const settled = Math.min(paid, j.charged);
    paid -= settled;
    if (settled < j.charged) lines.push({ items: cleanItems(j.items), amount: j.charged, left: j.charged - settled, at: j.at, date: j.date });
  }
  return { left: lines.reduce((a, l) => a + l.left, 0), lines };
}

/** "3:40 pm", with the day only for older entries (or when she asks for dates). */
export function whenText(x: { at?: string; date: string }, today: string, withDate = false): string {
  const time = x.at ? new Date(x.at).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit" }) : "";
  const day = withDate || x.date !== today ? new Date(`${x.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" }) : "";
  return [day, time].filter(Boolean).join(", ");
}
