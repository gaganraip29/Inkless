// The agent: her sentence -> one or more actions the app knows how to do, chosen by Sarvam's chat model
// with OpenAI-style tool calling. The model never saves anything, never does sums and never writes what
// she hears: it only picks the action and fills in who, how much and which way the money went.
// The app then checks every field (planSteps), reads the entry back in her language, and saves only on
// her "yes". Balances and answers come from the app's own records and templates, as before.
//
//   her words ──► agentPlan (Sarvam, tools) ──► AgentAction[] ──► planSteps ──► Step[] ──► the dialogue
//                                         (validated here)        (party matched, store picked)
//
// Without a key, offline, or when the model fails or is slow, the rules (assistant.ts, parser.ts) answer.
import { resolveDate } from "./dates";
import { comparable, isDevanagari, isSouthernScript, southernToDevanagari, translit } from "./normalize";
import { findParty } from "./assistant";
import { mentions, nameKey, sameName, type ShopItem } from "./services";
import { itemsText } from "./shopItems";
import { isEmployer, type Household, type ScreenLang } from "./types";
import type { Engine } from "./categories";
import { sarvamFetch, type Keys } from "./upgrades";

export const SARVAM_AGENT_MODEL = "sarvam-105b-conversations"; // Sarvam's model for voice agents: tool calling, no thinking delay
export const AGENT_TIMEOUT_MS = 9000; // a spoken answer takes a little longer than picking an action

// ---------------------------------------------------------------- the tools

type Prop = { type: string; description?: string; enum?: string[]; items?: { type: string; properties?: Record<string, { type: string }> } };
const fn = (name: string, description: string, properties: Record<string, Prop>, required: string[] = []) => ({
  type: "function" as const,
  function: { name, description, parameters: { type: "object", properties, required } },
});
const party: Prop = { type: "string", description: "The person, house, customer or shop, as she named them (use the diary's spelling when it is one of hers). Omit if she did not say and the conversation does not make it clear." };
const amount: Prop = { type: "number", description: "Whole rupees, only if she said an amount. Never guess." };
const when: Prop = { type: "string", description: "YYYY-MM-DD, only if she named a day (aaj, kal, parso, Monday, 5 tarikh…). Omit for today." };
// What she literally said, so the app can check the model's reading against her own words (verify.ts).
const saidAmount: Prop = { type: "string", description: "The exact words she used for the amount, copied from her sentence without changing them (e.g. 'paanch sau', '500', 'dedh hazaar', 'ಐನೂರು'). Omit if she said no amount." };
const saidName: Prop = { type: "string", description: "The person exactly as she said them, copied from her sentence before matching to the diary (e.g. 'Abhi bhai', 'Sharma ji', 'usne'). Omit if she named nobody." };

const ALL_TOOLS = [
  fn("credit_given",
    "Someone now OWES HER money: they took goods or money on credit (udhaar), borrowed from her, or will pay later. " +
    "E.g. 'Ramesh ne 500 udhaar liya', 'Ramesh 500 ka saaman le gaya, baad mein dega', 'Ramesh ko 500 udhaar diya', " +
    "'Suresh owes me 500', 'Ramesh pe 500 baaki', 'रमेश ने 500 उधार लिए', 'ರಮೇಶ್ 500 ಸಾಲ ತೆಗೆದುಕೊಂಡರು', 'ரமேஷ் 500 கடன் வாங்கினார்', 'రమేష్ 500 అప్పు తీసుకున్నాడు'.",
    { party, amount, item: { type: "string", description: "What was taken, if she said (rice, oil, cash…)." }, when, items: { type: "array", description: "Each thing taken, in her words, with how many ('2 cookies and 2 teas' = two items). Give an item amount only if she said its price; amount above stays the total she said. Never guess a price.", items: { type: "object", properties: { name: { type: "string" }, qty: { type: "number" }, amount: { type: "number" } } } }, said_amount: saidAmount, said_name: saidName }, ["party"]),
  fn("money_received",
    "Money CAME TO HER from someone: salary, an advance from an employer, rent or a fee, or a customer paying or paying back. " +
    "E.g. 'Sharma ji se 2000 mile', 'Ramesh ne 200 lauta diye', 'Mehta ne kiraya diya 5000', 'Sharma ji ne 500 advance diya', 'ರಮೇಶ್ 200 ಕೊಟ್ಟರು'.",
    { party, amount, what: { type: "string", enum: ["salary", "advance", "rent_or_fee", "payment", "other"], description: "advance = an employer paid part of her salary early; payment = a customer paying (back)." }, when, said_amount: saidAmount, said_name: saidName }, ["party"]),
  fn("i_owe",
    "SHE has to pay someone later (nothing paid yet). E.g. 'Sharma ji ko 800 dene hai', 'kirane wale ka 300 baaki hai mera', 'I owe Ravi 500', 'ಶರ್ಮಾ ಅವರಿಗೆ 800 ಕೊಡಬೇಕು'.",
    { party, amount, reason: { type: "string", description: "What it is for, if she said." }, when, said_amount: saidAmount, said_name: saidName }, ["party"]),
  fn("i_paid",
    "SHE paid or spent money: paid someone back, paid a shop, bought something, rent, travel, medicine. E.g. 'Maine Sharma ji ko 500 diye', 'doodh wale ko 300 diye', 'dawai pe 200 kharch', 'ಶರ್ಮಾ ಅವರಿಗೆ 500 ಕೊಟ್ಟೆ'. " +
    "Not for credit she gives a customer (that is credit_given).",
    { party: { ...party, description: party.description + " For spending with no person, the thing (medicine, travel, ration, rent, bills)." }, amount, reason: { type: "string", description: "What it was for, short, in HER OWN words and script ('college fees', 'PG rent', 'ಮನೆ ಬಾಡಿಗೆ', 'doodh'). Never swap her word for another (college fees is not school fees)." }, reason_english: { type: "string", description: "The same short name in English." }, when, said_amount: saidAmount, said_name: saidName }, ["party"]),
  fn("job_done",
    "She did a paid job for a customer (repair, service, laundry, extra work at a house): the price, and what she received if she said. E.g. 'Splendor ki servicing 800, 500 mile', 'Mehta ji ke yahan party ka kaam 300'.",
    { party: { ...party, description: "The customer or the thing worked on (Splendor, Mehta ji)." }, price: { type: "number", description: "The price or charge, if said." }, received: { type: "number", description: "Money received now, if said." }, when, said_amount: saidAmount, said_name: saidName }, ["party"]),
  fn("work_day",
    "Domestic work at a house she works for: she worked, or took leave/chutti/was absent. E.g. 'Sharma ji ke yahan jhaadu bartan kiya', 'aaj Mehta ji ke yahan chutti', 'ಇವತ್ತು ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡಿದೆ'.",
    { party, leave: { type: "boolean", description: "true if she did not work (leave, chutti, absent)." }, tasks: { type: "array", items: { type: "string" }, description: "Tasks named (jhaadu, pocha, bartan, kapde, khana…)." }, when, said_name: saidName }, ["party"]),
  fn("add_person",
    "Add a new person/house/customer to her diary (make their record / khata / account). E.g. 'naya ghar Mehta ji, 4000 mahina', 'add customer Ravi', 'new tenant Rohit rent 6000', " +
    "'Sharma ji ka record banao', 'Ramesh ka khata kholo', 'Sunita ko add karo', 'Gupta ji ko diary mein jodo', 'naya grahak Ravi', 'make a record for Sharma ji', " +
    "'शर्मा जी का रिकॉर्ड बनाओ', 'रमेश का खाता खोलो', 'शर्मा जींचं खातं उघडा', 'ಶರ್ಮಾ ಅವರ ಖಾತೆ ಮಾಡು', 'சர்மா கணக்கு தொடங்கு', 'శర్మ గారి ఖాతా తెరువు'. " +
    "ALSO to change someone already in her diary: 'Abhishek tenant hai, 10000 mahina kiraya', 'ಅಭಿಷೇಕ್ ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು' = add_person with their name and the new kind / monthly amount (the app updates them, it never adds the same person twice).",
    { name: { type: "string", description: "The name to add." }, kind: { type: "string", enum: ["workplace", "tenant_or_student", "customer", "person_i_pay"], description: "workplace = she works there for monthly pay; tenant_or_student = pays her a monthly rent/fee; customer = buys or gets jobs; person_i_pay = someone she pays." }, monthly: { type: "number", description: "Monthly pay, rent or fee, if said." } }, ["name"]),
  fn("answer",
    "Talk back to her, using ONLY the FACTS: (1) ANY question — how much someone owes or paid, did someone pay extra or less, when, how many times, who has not paid, what was written today / yesterday, totals, last month, what she owes; " +
    "(2) a remark, explanation, doubt or complaint about money ALREADY written (it is in the facts): agree or explain with the exact amounts, never write it again; (3) a question about the conversation. " +
    "Speak TO her (aap / you). Answer what she asked first (yes / no first for a yes-no question), in 1-2 short spoken sentences, like a helpful person. Amounts as digits with ₹ (₹2,800), copied from the facts; at most one simple subtraction or addition of two facts. " +
    "If the facts do not have it (or the person is not in her diary), say so in one short sentence. A statement of NEW money is never answer. Never say you saved, changed or deleted anything.",
    { party: { ...party, description: "Who it is about, if someone." },
      reply: { type: "string", description: "The answer in HER language and its own script (Hindi in Devanagari, Marathi in Devanagari, Kannada ಕನ್ನಡ, Tamil தமிழ், Telugu తెలుగు, English)." },
      reply_hinglish: { type: "string", description: "Only when she speaks Hindi: the same answer in Hinglish (Hindi in Latin letters), e.g. 'Haan, Abhishek ne ₹200 zyada diye.'" },
      reply_english: { type: "string", description: "The same answer in simple English." } }, ["reply", "reply_english"]),
  fn("ask_money",
    "A QUESTION about money: how much someone owes her, how much she owes, what came in, what she spent. E.g. 'Ramesh ka kitna baaki hai?', 'Sharma ji ka hisaab', 'kisne kitna udhaar liya?', 'mujhe kisko kitna dena hai?', 'ಶರ್ಮಾ ಲೆಕ್ಕ ಎಷ್ಟು?'.",
    { party: { ...party, description: "Whose, if she named someone (or 'the same person' from the conversation)." },
      about: { type: "string", enum: ["they_owe_me", "i_owe", "received", "spent", "advance", "summary"], description: "they_owe_me: her dues from someone (salary due, rent due, udhaar); i_owe: what she must pay; received; spent; advance; summary: everything." },
      period: { type: "string", enum: ["this_month", "last_month", "all_time"], description: "Only if she said a time." } }, ["about"]),
  fn("ask_day", "A question about what was recorded on a day. E.g. 'aaj kahan kaam kiya?', 'kal kya likha?', 'what did I do today?'.", { when }),
  fn("send_whatsapp", "Send someone their account (hisaab) on WhatsApp. E.g. 'Sharma ji ko hisaab WhatsApp karo', 'Ramesh ko bhej do'.", { party }, ["party"]),
  fn("open_page", "Open any page of the app, or the page of someone ALREADY in her diary. Pages: home (today), records (every entry), people (her houses / customers / people), person (one of them), overview (money totals), settings (name, backup, keys), profiles (switch or add a profile), work (her kind of work), language (screen language), account (login and online copy), pod (the Echo Pod Bluetooth mic), more (the menu). E.g. 'Ramesh ka page kholo', 'settings kholo', 'records dikhao', 'profile dikhao', 'mera kaam kholo', 'pod kholo'. (Making a record for someone new is add_person.)",
    { page: { type: "string", enum: ["home", "records", "people", "overview", "settings", "person", "profiles", "work", "language", "account", "pod", "more"] }, party }, ["page"]),
  fn("app_task", "Do something in the app for her that is not money: undo_last (take back the last entry: 'pichli entry hatao', 'galat likh diya, hata do'), switch_profile (open another of her profiles, by its name or work: 'tuition wala profile kholo', 'dukaan ka profile'), add_profile (a new profile for another kind of work), screen_language (what the screen shows: 'screen Hindi mein karo'), answer_language (the language you answer in: 'Kannada mein bolo'), mute / unmute (your voice off / on), xray_on / xray_off (show how each sentence was checked), demo_on / demo_off (the sample demo diary), sync_now (copy her diary online now: 'backup le lo', 'online copy karo'), edit_entry (change the entry on screen or an old one: 'entry badalni hai').",
    { task: { type: "string", enum: ["undo_last", "switch_profile", "add_profile", "screen_language", "answer_language", "mute", "unmute", "xray_on", "xray_off", "demo_on", "demo_off", "sync_now", "edit_entry"] },
      name: { type: "string", description: "switch_profile: the profile she named, as listed under Her profiles." },
      lang: { type: "string", enum: ["hi", "en", "mr", "kn", "ta", "te"], description: "screen_language / answer_language: the language." } }, ["task"]),
  fn("yes_save",
    "ONLY when an entry is waiting for her yes: she agrees, in any words. E.g. 'haan', 'likh do', 'save it', 'save karo', 'theek hai daal do', 'haan sahi hai', 'लिहून घ्या', 'ಹೌದು ಬರೆ', 'சரி எழுது', 'సరే రాసుకో'.",
    {}, []),
  fn("no_cancel",
    "ONLY when an entry is waiting for her yes: she does not want it saved at all. E.g. 'nahi rehne do', 'mat likho', 'cancel', 'chhodo', 'ಬೇಡ', 'வேண்டாம்', 'వద్దు'. (A correction like 'nahi, 600' is NOT this: call the entry's tool again.)",
    {}, []),
  fn("nothing_to_do",
    "Not a request for her diary. greeting = hello, namaste, 'kaise ho', 'how are you', thank you, good morning; help = she asks what the app can do or what to say ('tum kya kar sakti ho', 'kya bolu', 'what can you do'); other_talk = talk with someone else, the TV; unclear = half a sentence or too unclear to act on.",
    { why: { type: "string", enum: ["greeting", "help", "other_talk", "unclear"] } }, ["why"]),
];
// Questions go to "answer" (from the facts); the fixed question tools stay readable for older replies.
export const AGENT_TOOLS = ALL_TOOLS.filter((t) => t.function.name !== "ask_money" && t.function.name !== "ask_day");
export const TOOL_NAMES = AGENT_TOOLS.map((t) => t.function.name);

// ---------------------------------------------------------------- what the model returns

/** Her own words for the amount and the person, as the model copied them (checked by verify.ts). */
export interface Said { amount: string | null; name: string | null }

export type AgentAction =
  | { tool: "credit_given"; party: string | null; amount: number | null; item: string; items?: ShopItem[]; when: string | null; said?: Said }
  | { tool: "money_received"; party: string | null; amount: number | null; what: "salary" | "advance" | "rent_or_fee" | "payment" | "other"; when: string | null; said?: Said }
  | { tool: "i_owe"; party: string | null; amount: number | null; reason: string; when: string | null; said?: Said }
  | { tool: "i_paid"; party: string | null; amount: number | null; reason: string; reasonEn?: string; when: string | null; said?: Said }
  | { tool: "job_done"; party: string | null; price: number | null; received: number | null; when: string | null; said?: Said }
  | { tool: "work_day"; party: string | null; leave: boolean; tasks: string[]; when: string | null; said?: Said }
  | { tool: "add_person"; name: string | null; kind: "workplace" | "tenant_or_student" | "customer" | "person_i_pay" | null; monthly: number | null }
  | { tool: "answer"; party: string | null; reply: string; hinglish: string | null; english: string }
  | { tool: "ask_money"; party: string | null; about: "they_owe_me" | "i_owe" | "received" | "spent" | "advance" | "summary"; period: "this_month" | "last_month" | "all_time" | null }
  | { tool: "ask_day"; when: string | null }
  | { tool: "send_whatsapp"; party: string | null }
  | { tool: "open_page"; page: Page; party: string | null }
  | { tool: "app_task"; task: AppTask; name: string | null; lang: ScreenLang | null }
  | { tool: "yes_save" }
  | { tool: "no_cancel" }
  | { tool: "nothing_to_do"; why: NoneWhy };

export type NoneWhy = "other_talk" | "unclear" | "greeting" | "help";
export const PAGES = ["home", "records", "people", "overview", "settings", "person", "profiles", "work", "language", "account", "pod", "more"] as const;
export type Page = (typeof PAGES)[number];
export const APP_TASKS = ["undo_last", "switch_profile", "add_profile", "screen_language", "answer_language", "mute", "unmute", "xray_on", "xray_off", "demo_on", "demo_off", "sync_now", "edit_entry"] as const;
export type AppTask = (typeof APP_TASKS)[number];
const MAX_RUPEES = 10_000_000;
const str = (v: unknown): string | null => {
  if (typeof v !== "string") return null;
  const s = v.trim();
  return s && !/^(null|none|unknown|n\/a|-)$/i.test(s) ? s.slice(0, 80) : null;
};
const rupees = (v: unknown): number | null => {
  const n = typeof v === "number" ? v : typeof v === "string" && /^\s*₹?\s*\d[\d,]*(\.\d+)?\s*$/.test(v) ? Number(v.replace(/[₹,\s]/g, "")) : NaN;
  return Number.isFinite(n) && n > 0 && n <= MAX_RUPEES ? Math.round(n) : null;
};
const said = (v: unknown, max = 600): string | null => {
  if (typeof v !== "string") return null;
  const s = v.replace(/\s+/g, " ").trim();
  return s && !/^(null|none|n\/a|-)$/i.test(s) ? s.slice(0, max) : null;
};
const oneOf = <T extends string>(v: unknown, opts: readonly T[]): T | null => (opts as readonly unknown[]).includes(v) ? (v as T) : null;
const day = (v: unknown): string | null => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** The things taken, as the model listed them. */
const shopItems = (v: unknown): ShopItem[] => (Array.isArray(v) ? v : []).slice(0, 12).flatMap((x: Record<string, unknown>) => {
  const name = str(x?.name);
  const qty = Number(x?.qty);
  return name ? [{ name, qty: Number.isFinite(qty) && qty > 0 ? qty : null, amount: rupees(x?.amount) }] : [];
});

/** One tool call -> a checked action, or null when the name or a required field is wrong. */
export function readAction(name: string, args: unknown): AgentAction | null {
  let a: Record<string, unknown> = {};
  if (typeof args === "string") { try { a = JSON.parse(args || "{}"); } catch { return null; } }
  else if (args && typeof args === "object") a = args as Record<string, unknown>;
  if (!a || typeof a !== "object") return null;
  const p = str(a.party);
  // Her own words, only when the model copied them (verify.ts checks the reading against them).
  const words: Said = { amount: str(a.said_amount), name: str(a.said_name) };
  const sd = words.amount || words.name ? words : undefined;
  switch (name) {
    case "credit_given": return { tool: name, party: p, amount: rupees(a.amount), item: str(a.item) ?? "", ...(shopItems(a.items).length ? { items: shopItems(a.items) } : {}), when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "money_received": return { tool: name, party: p, amount: rupees(a.amount), what: oneOf(a.what, ["salary", "advance", "rent_or_fee", "payment", "other"] as const) ?? "payment", when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "i_owe": return { tool: name, party: p, amount: rupees(a.amount), reason: str(a.reason) ?? "", when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "i_paid": return { tool: name, party: p, amount: rupees(a.amount), reason: str(a.reason) ?? "", ...(str(a.reason_english) ? { reasonEn: str(a.reason_english)! } : {}), when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "job_done": return { tool: name, party: p, price: rupees(a.price), received: rupees(a.received), when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "work_day": return { tool: name, party: p, leave: a.leave === true || a.leave === "true", tasks: Array.isArray(a.tasks) ? a.tasks.map(str).filter((t): t is string => !!t).slice(0, 8) : [], when: day(a.when), ...(sd ? { said: sd } : {}) };
    case "add_person": return { tool: name, name: str(a.name), kind: oneOf(a.kind, ["workplace", "tenant_or_student", "customer", "person_i_pay"] as const), monthly: rupees(a.monthly) };
    case "answer": {
      const reply = said(a.reply), english = said(a.reply_english);
      if (!reply && !english) return null;
      return { tool: name, party: p, reply: reply ?? english!, hinglish: said(a.reply_hinglish), english: english ?? reply! };
    }
    case "ask_money": {
      const about = oneOf(a.about, ["they_owe_me", "i_owe", "received", "spent", "advance", "summary"] as const);
      return about ? { tool: name, party: p, about, period: oneOf(a.period, ["this_month", "last_month", "all_time"] as const) } : null;
    }
    case "ask_day": return { tool: name, when: day(a.when) };
    case "send_whatsapp": return { tool: name, party: p };
    case "open_page": {
      const page = oneOf(a.page, PAGES);
      return page ? { tool: name, page, party: p } : null;
    }
    case "app_task": {
      const task = oneOf(a.task, APP_TASKS);
      return task ? { tool: name, task, name: str(a.name), lang: oneOf(a.lang, ["hi", "en", "mr", "kn", "ta", "te"] as const) ?? null } : null;
    }
    case "yes_save": return { tool: name };
    case "no_cancel": return { tool: name };
    case "nothing_to_do": return { tool: name, why: oneOf(a.why, ["other_talk", "unclear", "greeting", "help"] as const) ?? "unclear" };
    default: return null;
  }
}

/** The chat reply -> actions. Tool calls first; a JSON reply in the content is accepted too (some models do that). */
export function readReply(json: unknown): AgentAction[] | null {
  const msg = (json as { choices?: { message?: { tool_calls?: unknown; content?: unknown } }[] })?.choices?.[0]?.message;
  if (!msg) return null;
  const out: AgentAction[] = [];
  const calls = Array.isArray(msg.tool_calls) ? msg.tool_calls : [];
  for (const c of calls) {
    const f = (c as { function?: { name?: unknown; arguments?: unknown } })?.function;
    if (!f || typeof f.name !== "string") continue;
    const act = readAction(f.name, f.arguments);
    if (act) out.push(act);
  }
  if (!out.length && typeof msg.content === "string") {
    // {"name": "...", "arguments": {...}} or [{...}] written as text
    const m = msg.content.match(/[[{][\s\S]*[\]}]/);
    if (m) {
      try {
        const v = JSON.parse(m[0]);
        for (const x of Array.isArray(v) ? v : [v]) {
          const name = x?.name ?? x?.tool ?? x?.function?.name;
          const args = x?.arguments ?? x?.parameters ?? x?.function?.arguments ?? x;
          if (typeof name === "string") { const act = readAction(name, args); if (act) out.push(act); }
        }
      } catch { /* not JSON */ }
    }
  }
  if (!out.length) return null;
  // "Nothing to do" next to a real action is noise; several real actions stay, in her order, at most four.
  const real = out.filter((a) => a.tool !== "nothing_to_do");
  return (real.length ? real : out.slice(0, 1)).slice(0, 4);
}

// ---------------------------------------------------------------- what the model is told

export interface AgentState {
  today: Date;
  households: Household[];
  /** Credit-book / job customers (ServiceJob names) with what they still owe her. */
  customers: { name: string; left: number }[];
  /** People she owes, from the ledger. */
  owes: { partyId: string; left: number }[];
  engines: Set<Engine>;
  /** The entry on screen, not saved yet ("credit_given Ramesh ₹500"), so "nahi 600 tha" can change it. */
  pending: string | null;
  /** The last few lines of the conversation, oldest first. */
  history: { who: "her" | "app"; text: string }[];
  /** The person the conversation is about. */
  lastParty: string | null;
  /** Her diary in exact facts for this sentence (facts.ts diaryFacts). */
  facts?: string;
  /** The language she is speaking, for the answer. */
  lang?: ScreenLang;
  /** Her profiles (one kind of work each), the open one first, when she has more than one. */
  profiles?: string[];
}

const LANG_FOR: Record<ScreenLang, string> = { en: "English", hi: "Hindi (Devanagari for reply, plus reply_hinglish)", mr: "Marathi (Devanagari)", kn: "Kannada (ಕನ್ನಡ script)", ta: "Tamil (தமிழ் script)", te: "Telugu (తెలుగు script)" };

const ENGINE_WORDS: Record<Engine, string> = {
  salary: "works at houses/places for monthly pay (work days, leave, advances, salary)",
  fees: "collects monthly rent or fees (tenants, students, members)",
  jobs: "does paid jobs for customers (repairs, services, laundry)",
  credit: "runs a shop or business with a credit book (udhaar: customers take goods/money and pay later)",
  spend: "keeps her own expenses",
};

export function agentPrompt(s: AgentState): string {
  const people: string[] = [];
  const merged = new Set<string>();
  for (const h of s.households.filter((x) => !x.demo).slice(0, 40)) {
    const kind = !isEmployer(h) ? "person (customer / someone she deals with)" : h.collect ? `tenant/student, pays her rent/fee ₹${h.monthly_pay}/month` : `workplace, pays her ₹${h.monthly_pay}/month`;
    const owe = s.owes.find((o) => o.partyId === h.id)?.left;
    // The same person's udhaar in the credit book, whatever script it was written in.
    const c = s.customers.find((x) => [h.display_name, ...h.aliases].some((n) => sameName(n, x.name)));
    if (c) merged.add(c.name);
    const also = h.aliases.filter((a) => !h.display_name.toLowerCase().includes(a.toLowerCase())).slice(0, 3);
    people.push(`- ${h.display_name}${also.length ? ` (also: ${also.join(", ")})` : ""}: ${kind}${owe ? `; she owes them ₹${owe}` : ""}${c?.left ? `; owes her ₹${c.left} udhaar` : ""}`);
  }
  for (const c of s.customers.filter((x) => !merged.has(x.name)).slice(0, 40)) people.push(`- ${c.name}: customer${c.left ? `, owes her ₹${c.left}` : ""}`);
  const d = s.today;
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const y = new Date(d); y.setDate(d.getDate() - 1);
  return [
    "You are the voice assistant of Mera Hisaab, a money diary for Indian workers and small shopkeepers who speak Hindi, Hinglish, Marathi, Kannada, Tamil, Telugu or English (the text is a speech transcript and may have small errors).",
    "Think like a careful munshi who knows her diary by heart: work out what she MEANS from her words, the conversation so far and the facts, then act.",
    `She ${[...s.engines].map((e) => ENGINE_WORDS[e]).join("; and she ")}.`,
    s.lang ? `She is speaking ${LANG_FOR[s.lang]}: write answers in that language only, even when some or all of her words are in another language. Never change the language by yourself; she asks for it (app_task answer_language).` : "",
    s.facts ?? (people.length ? `People in her diary:\n${people.join("\n")}` : "Her diary has nobody yet."),
    `Today is ${iso(d)} (${d.toLocaleDateString("en-IN", { weekday: "long" })}); yesterday was ${iso(y)}.`,
    s.profiles && s.profiles.length > 1 ? `Her profiles (one kind of work each; the first is open now): ${s.profiles.join("; ")}.` : "",
    s.lastParty ? `The conversation is about: ${s.lastParty}. "Uska", "unka", "usne", "him", "her", "ಅವರ" mean ${s.lastParty}.` : "",
    s.pending ? `On screen, waiting for her yes (not saved): ${s.pending}. If she agrees ("haan", "likh do", "save it"), call yes_save. If she does not want it, call no_cancel. If she corrects it ("nahi, 600", "Ramesh nahi Suresh"), call the same tool again with the corrected fields. If she asks something about it, answer.` : "",
    s.history.length ? `Conversation so far:\n${s.history.map((t) => `${t.who === "her" ? "Her" : "App"}: ${t.text}`).join("\n")}` : "",
    "First decide what she is doing: (A) telling you NEW money or work to write -> the record tools; (B) asking anything, or talking about money that is already written (checking, explaining, doubting, complaining) -> answer; (C) replying to the app's question -> yes_save / no_cancel / the same record tool corrected; (D) pages, WhatsApp, greetings, help -> those tools. Rules:",
    "1. Decide the DIRECTION of money carefully. Someone took/borrowed/will pay later/owes her = credit_given. Money came to her = money_received. She must pay later = i_owe. She paid or spent = i_paid.",
    "   Who pays is the person named FIRST with 'ko': 'Rushikesh ko mujhe 2000 dena hai' = Rushikesh must pay HER = credit_given; 'Mujhe Rushikesh ko 2000 dena hai' = SHE must pay = i_owe. 'X mujhe dega / X se lena hai' = credit_given.",
    "   'X ne liya / le gaya / udhaar liya / baad mein dega / X pe baaki / X owes me' = credit_given. 'X ko udhaar diya' (she lent) = credit_given. 'X ko diye' (she paid X) = i_paid. 'X se mile / X ne diye / X ne lautaye' = money_received (a tenant's / student's money is their rent or fee). 'X ko dene hai / X ka baaki hai mera' = i_owe.",
    "2. Use names exactly as in her diary when she means one of them (a name in another script is the same person: Abhishek = अभिषेक = ಅಭಿಷೇಕ್); a new name is fine. Never invent an amount, a person or a day she did not say; leave it out and the app will ask.",
    "3. One call per fact: 'Ramesh ne 500 liye aur Suresh ne 200 diye' is two calls.",
    "4. 'X ka record / khata / account banao', 'X ko add karo / jodo', 'make a record for X' = add_person when X is not in her diary. If X is already there: with new details (tenant, rent / fee / pay per month) = add_person with those details (an update); with none = open_page person.",
    "5. Never argue with her. The same amount stated again is NEW money (she confirms before it is saved): write it. Only a question, doubt or remark about written money is answer. Money of the same amount for a DIFFERENT thing is NOT the same money: 'PG rent 6000' is written and she says 'paid school fees 6000' = new money, write it. (a) Money already in TODAY's records (same person, amount and thing) that she talks about again = answer. E.g. Today 'received ₹3,000 from Abhishek' is written and she says 'par uska to 2800 hi baaki tha, usne 3000 diya' = answer: 'Haan, ₹2,800 baaki tha aur ₹3,000 mile, to ₹200 zyada mile.' Write it again only when she clearly says it happened again ('aaj phir 500 diye', 'aur 500 diye').",
    "   (b) She STATES what someone owes ('X pe 700 baaki hai', 'X owes me 500', 'X ko mujhe 5000 dena hai' = X must pay HER): if it is exactly what the facts say X owes her now, she is confirming it = answer ('Haan, X se ₹5,000 lene baaki hain, diary mein likha hai.'); if it is a different amount or not in the facts, it is new money to write = the record tool with HER amount (the app reads it back for her yes).",
    "6. Every question is answer, from the facts: 'X ka kitna hua / X ಎಷ್ಟಾಯ್ತು' = all of X's money (rent / salary this month, udhaar, what she owes X); 'X ne extra diya kya?' = compare paid with due; 'kisne kiraya nahi diya?' = the people with rent still to pay; 'aaj kya likha?' = today's records. Any 'how much is due / baaki / kitna lena hai' or total: say ONLY the amounts in DUE NOW, exactly as written, and the total given there. Never work a due or a total out from the payments yourself, and never call an old balance (what was due before a payment) due now.",
    "7. Hello / how are you / thank you = nothing_to_do greeting; 'what can you do' / 'kya bolu' = nothing_to_do help. Talk with someone else, the TV, or half a sentence = nothing_to_do other_talk / unclear. Always call a tool; never reply with plain text.",
    "8. For every record, also copy HER exact words: said_amount = the words she used for the amount ('paanch sau', 'dedh hazaar'), said_name = the person as she said them ('Abhi bhai', 'usne'). The app checks your reading against them, so never tidy or translate these two.",
    "9. You can run the whole app for her: any page = open_page; anything else she asks the app to do (undo, switch profile, language, voice, X-ray, demo, online copy, edit an entry) = app_task. Deleting her whole diary is never done by voice: nothing_to_do help.",
  ].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------- one call to Sarvam

export interface AgentResult { actions: AgentAction[]; ms: number; }

/** Bounded (AGENT_TIMEOUT_MS, no retries). null on any failure, so the rules answer instead. */
export async function agentPlan(text: string, state: AgentState, keys: Keys, signal?: AbortSignal, opts: { without?: string[] } = {}): Promise<AgentResult | null> {
  if (!keys.sarvam) return null;
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), AGENT_TIMEOUT_MS);
  const stop = () => ctl.abort();
  signal?.addEventListener("abort", stop);
  const t0 = Date.now();
  try {
    const res = await sarvamFetch("v1/chat/completions", keys, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: SARVAM_AGENT_MODEL,
        messages: [{ role: "system", content: agentPrompt(state) }, { role: "user", content: text }],
        tools: opts.without?.length ? AGENT_TOOLS.filter((t) => !opts.without!.includes(t.function.name)) : AGENT_TOOLS,
        tool_choice: "required",
        temperature: 0.1,
        max_tokens: 700,
      }),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const actions = readReply(await res.json());
    return actions ? { actions, ms: Date.now() - t0 } : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", stop);
  }
}

// ---------------------------------------------------------------- actions -> steps the app runs

export type Step =
  | { kind: "credit"; name: string | null; charged: number | null; received: number | null; date: string; item: string; items?: ShopItem[]; credit: boolean }
  | { kind: "entry"; householdId: string | null; guess: string | null; type: "work" | "leave" | "advance" | "extra"; amount: number | null; tasks: string[]; date: string }
  | { kind: "salary"; householdId: string; amount: number | null; date: string }
  | { kind: "ledger"; money: "obligation" | "payment_out" | "payment_in"; partyId: string | null; partyName: string | null; amount: number | null; date: string; label: string; labelEn?: string }
  | { kind: "add"; name: string | null; role: "employer" | "person"; collect: boolean; monthly: number | null; aliases?: string[] }
  | { kind: "ask"; partyId: string | null; partyName: string | null; customer: string | null; about: Extract<AgentAction, { tool: "ask_money" }>["about"]; period: "this_month" | "last_month" | "all_time" | null }
  | { kind: "day"; date: string }
  | { kind: "answer"; partyId: string | null; partyName: string | null; customer: string | null; reply: string; hinglish: string | null; english: string }
  | { kind: "whatsapp"; partyId: string | null; partyName: string | null }
  | { kind: "open"; page: Page; partyId: string | null }
  | { kind: "task"; task: AppTask; name: string | null; lang: ScreenLang | null }
  | { kind: "confirm" }
  | { kind: "cancel" }
  | { kind: "none"; why: NoneWhy };

const dateIso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;

/** The day: her own words first (the app's date rules), then the model's, never the future or > 1 year back. */
export function stepDate(modelDay: string | null, text: string, today: Date): string {
  const hit = resolveDate(text, today);
  if (hit.tokenIdx.length) return hit.date;
  const t = dateIso(today);
  if (modelDay && modelDay <= t) {
    const back = (today.getTime() - new Date(modelDay + "T00:00:00").getTime()) / 86400000;
    if (back <= 366) return modelDay;
  }
  return t;
}

/** A customer in the credit book, by spelling. */
export function findCustomer(name: string | null, customers: { name: string }[]): string | null {
  if (!name) return null;
  const k = nameKey(name);
  return customers.find((c) => nameKey(c.name) === k)?.name ?? customers.find((c) => nameKey(c.name).split(" ")[0] === k.split(" ")[0] && k.length > 2)?.name ?? null;
}

const tidy = (s: string | null) => (s ? s.replace(/[?.!।,]+$/g, "").trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : null);

const PRONOUN = /(^|[^\p{L}])(uska|uski|uske|unka|unki|unke|iska|iski|inka|usne|unhone|his|her|their|him|them|उसका|उसकी|उसके|उनका|उनकी|उनके|उसने|उन्होंने|त्याचे|त्याची|त्यांचे|त्यांची)(?=$|[^\p{L}])|ಅವರ|ಅವನ|ಅವಳ|அவர்|அவன்|அவள்|அவங்க|వారి|అతని|ఆమె/u;

/**
 * Where each action goes, using the records she already has. The same money can live in different books:
 * a house she works for (Entry / SalaryPayment), a person she pays (LedgerEntry), a customer (ServiceJob).
 */
export function planSteps(actions: AgentAction[], text: string, s: Pick<AgentState, "today" | "households" | "customers" | "engines" | "lastParty">, opts: { keepDirection?: boolean; newParty?: boolean } = {}): Step[] {
  const hh = s.households;
  const house = (name: string | null) => {
    if (opts.newParty) return null; // she said it is someone new: never matched to a close name
    const n = name ?? s.lastParty;
    if (!n) return null;
    const hit = findParty(n, hh);
    return hit ? hh.find((h) => h.id === hit.id) ?? null : null;
  };
  // The model sometimes leaves out a name that IS in her sentence ("Ramesh ka kitna baaki hai?"): take it from there.
  const inText = (() => {
    const hit = findParty(text, hh);
    if (hit) return hit.name;
    return s.customers.find((c) => mentions(text, c.name))?.name ?? null;
  })();
  const steps: Step[] = [];
  for (const a of opts.keepDirection ? actions : fixDirection(actions, text)) {
    const date = "when" in a ? stepDate(a.when, text, s.today) : dateIso(s.today);
    switch (a.tool) {
      case "credit_given": {
        const h = house(a.party);
        const name = h?.display_name ?? findCustomer(a.party ?? s.lastParty, s.customers) ?? tidy(a.party);
        steps.push({ kind: "credit", name, charged: a.amount, received: null, date, item: a.items ? itemsText(a.items) : a.item, ...(a.items ? { items: a.items } : {}), credit: true });
        break;
      }
      case "money_received": {
        // An expenses-only diary has no customers or houses to credit: it is money in.
        if (s.engines.size === 1 && s.engines.has("spend")) {
          steps.push({ kind: "ledger", money: "payment_in", partyId: null, partyName: null, amount: a.amount, date, label: a.what === "salary" ? "Salary" : "" });
          break;
        }
        const h = house(a.party);
        if (h && isEmployer(h)) {
          if (a.what === "advance") steps.push({ kind: "entry", householdId: h.id, guess: null, type: "advance", amount: a.amount, tasks: [], date });
          else steps.push({ kind: "salary", householdId: h.id, amount: a.amount, date });
        } else {
          const name = findCustomer(a.party ?? s.lastParty, s.customers) ?? h?.display_name ?? tidy(a.party);
          steps.push({ kind: "credit", name, charged: null, received: a.amount, date, item: "", credit: s.engines.has("credit") });
        }
        break;
      }
      case "i_owe":
      case "i_paid": {
        const h = house(a.party);
        steps.push({ kind: "ledger", money: a.tool === "i_owe" ? "obligation" : "payment_out", partyId: h?.id ?? null, partyName: h?.display_name ?? tidy(a.party), amount: a.amount, date, label: a.reason, ...(a.tool === "i_paid" && a.reasonEn ? { labelEn: a.reasonEn } : {}) });
        break;
      }
      case "job_done": {
        const h = house(a.party);
        if (h && isEmployer(h) && !h.collect) steps.push({ kind: "entry", householdId: h.id, guess: null, type: "extra", amount: a.price ?? a.received, tasks: [], date });
        else steps.push({ kind: "credit", name: findCustomer(a.party, s.customers) ?? tidy(a.party), charged: a.price, received: a.received, date, item: "", credit: false });
        break;
      }
      case "work_day": {
        const h = house(a.party);
        steps.push({ kind: "entry", householdId: h && isEmployer(h) ? h.id : null, guess: h ? null : tidy(a.party), type: a.leave ? "leave" : "work", amount: null, tasks: a.tasks, date });
        break;
      }
      case "add_person": steps.push(addStep(tidy(a.name), a.kind, a.monthly, s.engines)); break;
      case "ask_money": {
        // "kisne kitna udhaar liya?" is about everyone: the last person counts only for "uska / his / ಅವರ…".
        const named = a.party ?? inText ?? (PRONOUN.test(text) ? s.lastParty : null);
        const h = named ? house(named) : null;
        const customer = h ? null : findCustomer(named, s.customers);
        steps.push({ kind: "ask", partyId: h?.id ?? null, partyName: h?.display_name ?? customer ?? tidy(a.party), customer, about: a.about, period: a.period });
        break;
      }
      case "ask_day": steps.push({ kind: "day", date: stepDate(a.when, text, s.today) }); break;
      case "answer": {
        const named = a.party ?? inText ?? (PRONOUN.test(text) ? s.lastParty : null);
        const h = named ? house(named) : null;
        const customer = h ? null : findCustomer(named, s.customers);
        steps.push({ kind: "answer", partyId: h?.id ?? null, partyName: h?.display_name ?? customer ?? tidy(named), customer, reply: a.reply, hinglish: a.hinglish, english: a.english });
        break;
      }
      case "send_whatsapp": {
        const h = house(a.party ?? inText);
        steps.push({ kind: "whatsapp", partyId: h?.id ?? null, partyName: h?.display_name ?? tidy(a.party) });
        break;
      }
      case "open_page": steps.push({ kind: "open", page: a.page, partyId: house(a.party ?? inText)?.id ?? null }); break;
      case "app_task": steps.push({ kind: "task", task: a.task, name: a.name, lang: a.lang }); break;
      case "yes_save": steps.push({ kind: "confirm" }); break;
      case "no_cancel": steps.push({ kind: "cancel" }); break;
      case "nothing_to_do": steps.push({ kind: "none", why: a.why }); break;
    }
  }
  // "Sharma ji ka record banao" read as a lookup / page / nothing: she plainly asked to add someone new.
  const asked = addRequest(text);
  if (asked && !steps.some((x) => x.kind === "add") && !house(asked.name)) {
    const st = addStep(asked.name, null, null, s.engines);
    return [{ ...st, aliases: asked.aliases }];
  }
  return steps;
}

// ---------------------------------------------------------------- who has to pay whom

const ME = new Set("mujhe muje mujhko mujko mereko mujhe mme मुझे मुझको मुझ मला".split(" "));
const KO = new Set("ko को ला".split(" "));
const SE = new Set("se से कडून".split(" "));
// "usko / उसको / use / त्याला" (him, her: the one with "ko" built in)
const THEM_KO = new Set("usko unko isko inko use unhe ise inhe usse उसको उनको इसको इनको उसे उन्हें इसे इन्हें त्याला तिला त्यांना".split(" "));
const DUE = new Set("dena dene deni dega degi denge dedega dedegi dedenge lautana lautane chukana chukane देना देने देनी देगा देगी देंगे दे देगा लौटाना लौटाने चुकाना चुकाने द्यायचे द्यायचं द्यायचेत देणार".split(" "));
const WILL_GIVE = new Set("dega degi denge dedega dedegi dedenge देगा देगी देंगे देणार".split(" "));
const TAKE = new Set("lena lene leni vasool vasooli wasool लेना लेने लेनी वसूल घ्यायचे".split(" "));
// Already paid ("dena tha, de diya", "lauta diye"): not money still owed, whatever the word order.
const PAID = new Set("diya diye diyi di de-diya lautaya lautaye lautai chuka chukaya chukaye mila mile mil दिया दिए दिये दी लौटाया लौटाए लौटाये चुकाया मिला मिले दिले दिला".split(" "));
const words = (text: string) => text.toLowerCase().replace(/[.,!?।"“”]+/g, " ").split(/\s+/).filter(Boolean);

/**
 * Money still to be paid, and by whom, from the word order (Hindi / Hinglish / Marathi):
 * "Rushikesh ko mujhe 2000 aur dena hai" (the first one with "ko" pays: Rushikesh pays HER) -> "they_owe";
 * "Mujhe Rushikesh ko 2000 dena hai" -> "i_owe"; "Rushikesh mujhe dega", "Rushikesh se 2000 lena hai" -> "they_owe".
 * null when the sentence does not say it this way (the model's reading stands).
 */
export function oweDirection(text: string): "they_owe" | "i_owe" | null {
  const t = words(text);
  if (t.some((w) => PAID.has(w))) return null;
  const me = t.findIndex((w) => ME.has(w));
  const ko = t.findIndex((w, i) => (KO.has(w) && i > 0 && !ME.has(t[i - 1])) || THEM_KO.has(w));
  const dueAt = t.findIndex((w) => DUE.has(w));
  const due = dueAt >= 0;
  // "Rushikesh ko 2000 dena hai mujhe": "mujhe" after the verb is the one who pays, added at the end. Unclear: the model decides.
  if (due && me > dueAt) return null;
  if (due && me >= 0 && ko >= 0) return ko < me ? "they_owe" : "i_owe";
  if (me > 0 && ko < 0 && t.some((w) => WILL_GIVE.has(w))) return "they_owe";
  if (ko < 0 && t.some((w) => TAKE.has(w)) && t.some((w, i) => SE.has(w) && i > 0)) return "they_owe";
  return null;
}

/** The model sometimes flips who pays ("X ko mujhe dena hai" read as she owes X): the word order decides. */
export function fixDirection(actions: AgentAction[], text: string): AgentAction[] {
  const dir = oweDirection(text);
  // Only for one money fact: "Mujhe Ramesh ko 500 dena hai aur Suresh ne 300 udhaar liya" has two directions.
  if (!dir || actions.filter((a) => a.tool === "credit_given" || a.tool === "i_owe" || a.tool === "money_received").length !== 1) return actions;
  return actions.map((a): AgentAction => {
    if (dir === "they_owe" && (a.tool === "i_owe" || (a.tool === "money_received" && t_will(text)))) return { tool: "credit_given", party: a.party, amount: a.amount, item: "", when: a.when, said: a.said };
    if (dir === "i_owe" && a.tool === "credit_given") return { tool: "i_owe", party: a.party, amount: a.amount, reason: a.item, when: a.when, said: a.said };
    return a;
  });
}
const t_will = (text: string) => words(text).some((w) => WILL_GIVE.has(w) || DUE.has(w));

/** A new person / house / customer: what kind, from what she said or else from the kind of work she does. */
export function addStep(name: string | null, kind: Extract<AgentAction, { tool: "add_person" }>["kind"], monthly: number | null, engines: Set<Engine>): Extract<Step, { kind: "add" }> {
  const k = kind ?? (engines.has("credit") || engines.has("jobs") ? "customer" : engines.has("fees") ? "tenant_or_student" : "workplace");
  return { kind: "add", name, role: k === "workplace" || k === "tenant_or_student" ? "employer" : "person", collect: k === "tenant_or_student", monthly };
}

// ---------------------------------------------------------------- "make a record for X", without the model

const RECORD = "record|records|recod|rekord|rikord|khata|khaata|khaataa|khatha|account|acount|hisaab|hisab|page|naam|entry|profile|contact|रिकॉर्ड|रेकॉर्ड|रिकार्ड|खाता|हिसाब|हिशोब|नाम|अकाउंट|पेज|एंट्री|नोंद|खातं|खाते";
const MAKE = "banao|banaao|banado|bana do|banaa do|bana de|bana dijiye|banaiye|banaye|bana lo|banana hai|banani hai|bana dena|kholo|khol do|kholiye|khol dijiye|add karo|add kar do|add kardo|add kariye|add|jodo|jod do|jodiye|likho|likh lo|likh do|daalo|daal do|create karo|create|start karo|shuru karo|बनाओ|बना दो|बना दीजिए|बनाइए|बनाना है|बना लो|बना दे|खोलो|खोल दो|खोलिए|जोड़ो|जोड़ दो|जोड़िए|जोडो|जोड दो|लिखो|लिख लो|ऐड करो|ऐड कर दो|शुरू करो|उघडा|बनवा|तयार करा|जोडा|बनवा";
const OF = "ka|ki|ke|kaa|chi|cha|che|chya|का|की|के|चा|ची|चे|चं|च्या";
const ADD_RE: RegExp[] = [
  // "Sharma ji ka record banao", "Ramesh ka khata kholo", "शर्मा जी का रिकॉर्ड बनाओ", "Gupta ji ka naya account bana do"
  new RegExp(`^(?:mera |meri |mere |please )?(.+?) (?:${OF}) (?:ek |एक |naya |nayi |new |नया |नई |नवीन |एक नया |ek naya )?(?:${RECORD}) (?:${MAKE})(?: (?:do|dena|please|na|ji|जी|दो))?$`, "u"),
  // "Sunita ko add karo", "Gupta ji ko diary mein jodo", "सुनीता को जोड़ो"
  new RegExp(`^(?:please )?(.+?) (?:ko|को|ला|ना) (?:(?:diary|list|record|records|डायरी|लिस्ट) (?:mein|me|में|मध्ये) )?(?:add karo|add kar do|add kardo|add kariye|add|jodo|jod do|jodiye|जोड़ो|जोड़ दो|जोड़िए|जोडो|ऐड करो|ऐड कर दो|जोडा)(?: (?:karo|kar do|kariye|करो|कर दो))?$`, "u"),
  // "make a record for Sharma ji", "create account for Ravi", "open a khata for Ramesh"
  /^(?:please )?(?:make|create|open|start|add)(?: a| an)?(?: new)? (?:record|account|khata|page|entry|profile) (?:for|of) (.+)$/u,
  // "add Ravi", "add customer Ravi", "add new tenant Rohit", "add Sharma ji to my diary"
  /^(?:please )?add(?: a)?(?: new)?(?: (?:customer|tenant|student|person|house|household|grahak|kirayedar|member))? (.+?)(?: (?:to|in) (?:my |the )?(?:diary|list|records?))?$/u,
  // "naya grahak Ravi", "new customer Ravi", "नया ग्राहक रवि"
  /^(?:naya|nayi|naye|new|नया|नई|नए) (?:customer|grahak|graahak|kirayedar|kiraayedar|tenant|student|person|aadmi|record|khata|account|ग्राहक|किरायेदार|खाता|रिकॉर्ड) (.+)$/u,
  // Marathi: "नवीनचं खातं उघडा", "सुनीता यांचे खाते बनवा", "सुनीताला जोडा"
  /^(.+?)(?: यांचं| यांचे| यांची|चं|चे|ची|चा| चं| चे| ची| चा) (?:नवीन )?(?:खातं|खाते|रेकॉर्ड|नोंद|हिशोब) (?:उघडा|बनवा|तयार करा|सुरू करा|काढा)$/u,
  /^(.+?)(?:ला| ला| यांना) (?:जोडा|ॲड करा|ऍड करा)$/u,
  // Kannada: "ನವೀನ್ ಅವರ ಖಾತೆ ಮಾಡಿ", "ನವೀನ್ ಅವರದು ಹೊಸ ರೆಕಾರ್ಡ್ ಮಾಡಿ", "ನವೀನ್ ಅವರನ್ನು ಸೇರಿಸಿ"
  /^(.+?)(?: ಅವರ| ಅವರದು| ಅವರದ್ದು| ಅವರ್ದು)? (?:ಒಂದು )?(?:ಹೊಸ )?(?:ಟೆನೆಂಟ್ |ಗ್ರಾಹಕ )?(?:ಖಾತೆ|ರೆಕಾರ್ಡ್|ಲೆಕ್ಕ|ಅಕೌಂಟ್|ಹೆಸರು) (?:ಮಾಡಿ|ಮಾಡು|ತೆರೆಯಿರಿ|ತೆರೆ|ಸೇರಿಸಿ|ಸೇರಿಸು|ಆ್ಯಡ್ ಮಾಡಿ|ಆಡ್ ಮಾಡಿ|ಶುರು ಮಾಡಿ|ಬರೆಯಿರಿ|ಬರಿ|ಮಾಡಬೇಕು)$/u,
  /^(.+?)(?: ಅವರನ್ನು| ಅವರನ್ನ|ನ್ನು) (?:ಡೈರಿಗೆ |ಲಿಸ್ಟ್‌ಗೆ )?(?:ಸೇರಿಸಿ|ಸೇರಿಸು|ಆ್ಯಡ್ ಮಾಡಿ|ಆಡ್ ಮಾಡಿ)$/u,
  // Tamil: "நவீன் கணக்கு தொடங்கு", "நவீனை சேர்"
  /^(.+?)(?: அவர்களுக்கு| அவருக்கு| அவர்| ஓட)? (?:புது |புதிய )?(?:கணக்கு|ரெக்கார்டு|பதிவு) (?:தொடங்கு|தொடங்குங்க|திற|திறங்க|போடு|போடுங்க|ஆரம்பி)$/u,
  /^(.+?)(?:ஐ|வை| அவர்களை) (?:சேர்|சேருங்க|சேர்த்துக்கோ|ஆட் பண்ணு)$/u,
  // Telugu: "నవీన్ గారి ఖాతా తెరువు", "నవీన్ ని చేర్చు"
  /^(.+?)(?: గారి| గారిది)? (?:కొత్త )?(?:ఖాతా|రికార్డు|లెక్క) (?:తెరువు|తెరవండి|చేయి|చేయండి|మొదలుపెట్టు|పెట్టు)$/u,
  /^(.+?)(?: గారిని| ని|ని) (?:చేర్చు|చేర్చండి|యాడ్ చేయి|యాడ్ చేయండి)$/u,
];
const NOT_A_NAME = /^(mera|meri|mere|mujhe|apna|apni|your|our|the|all|some|tenants|customers|students|houses|people|workers|members|log|uska|uski|unka|unki|iska|inka|sab|sabka|aaj|kal|ek|naya|nayi|new|my|his|her|their|this|that|it|him|them|me|karo|kar|ko|ka|ki|ke|do|customer|tenant|student|person|house|household|grahak|kirayedar|member|diary|list|haan|han|ha|nahi|nahin|na|yes|no|ok|okay|theek|thik|achha|acha|accha|aur|bhi|ab|abhi|phir|fir|please|plz|expense|expenses|kharcha|kharch|payment|payments|money|paisa|paise|rupees|rupaye|rupay|udhaar|udhar|credit|loan|work|kaam|leave|chutti|salary|tankha|pagaar|rent|kiraya|fee|fees|advance|bill|item|sale|sales|transaction|note|reminder|language|hindi|english|marathi|मेरा|मेरी|उसका|उसकी|उनका|सब|आज|कल|करो|को|का|की|के|हाँ|हां|नहीं|और|भी|अब|खर्चा|खर्च|पैसा|पैसे|उधार|काम|छुट्टी|तनख्वाह|किराया|फीस|एडवांस|ಹೊಸ|ನನ್ನ|ಅವರ|ಅವರು|ಈ|ಆ|ಟೆನೆಂಟ್|ಗ್ರಾಹಕ|ಖಾತೆ|புது|என்|కొత్త|నా)$/iu;
// "haan", "achha", "aur", "please" before the request: not part of the name.
const LEAD = /^(?:(?:haan|han|ha|ok|okay|achha|acha|accha|theek hai|thik hai|aur|ab|abhi|please|plz|to|toh|हाँ|हां|ठीक है|अच्छा|और|अब|अभी) )+/u;

/**
 * "Sharma ji ka record banao" -> { name: "Sharma ji" }. Only plain requests to add someone (a whole short
 * sentence, a name of 1-4 words, no amount), so a sentence about money is never read as one.
 */
export function addRequest(text: string): { name: string; aliases: string[] } | null {
  const t = text.toLowerCase().replace(/[.,!?।"“”'‘’]+/g, " ").replace(/\s+/g, " ").trim().replace(LEAD, "");
  if (!t || t.split(" ").length > 10 || /\d|₹/.test(t)) return null;
  for (const re of ADD_RE) {
    const m = t.match(re);
    if (!m) continue;
    const raw = m[1].trim();
    const parts = raw.split(" ");
    if (!raw || parts.length > 4 || parts.some((w) => NOT_A_NAME.test(w)) || new RegExp(`(^| )(${RECORD})( |$)`, "u").test(raw)) continue;
    const who = personName(raw);
    if (!who.name.replace(/ ji$/, "").trim()) continue; // "ji ka record banao": no name
    return who;
  }
  return null;
}

// ---------------------------------------------------------------- "X pays 10,000 rent a month", without the model

// "per month" (not "this / last / next month": "is mahine", "ಈ ತಿಂಗಳು", "இந்த மாதம்" are a period)
const PER_MONTH = /(?:^| )(?:har mahine|har mahina|per month|a month|monthly|mahine ka|mahine ke|mahina|mahine|महीने|महीना|हर महीने|दरमहा|महिना|महिन्याला|दर महिन्याला|ತಿಂಗಳಿಗೆ|ಪ್ರತಿ ತಿಂಗಳು|மாதம்|மாதத்துக்கு|மாசம்|மாதா மாதம்|నెలకు|ప్రతి నెల|నెలనెలా)(?= |$)/gu;
const THIS_MONTH = /(?:^| )(?:is|iss|pichhle|pichle|agle|this|last|next|इस|पिछले|अगले|या|मागच्या|पुढच्या|ಈ|ಹಿಂದಿನ|ಮುಂದಿನ|ಕಳೆದ|இந்த|போன|அடுத்த|கடந்த|ఈ|గత|వచ్చే) $/u;
// a balance still due ("abhi 2700 baaki", "ಇನ್ನೂ 2700 ಬರಬೇಕು"): not the monthly amount
const STILL_DUE = /(?:^| )(?:baaki|baki|bacha|bache|still|left|due|बाकी|बचा|बचे|ಬಾಕಿ|ಇನ್ನೂ|ಬರಬೇಕು|இன்னும்|பாக்கி|வர வேண்டும்|ఇంకా|బాకీ|రావాలి)(?= |$)/u;
const RENT = /(?:^| )(?:kiraya|kiraaya|kiraye|rent|bhada|bhaada|fees?|tenant|kirayedar|kiraayedar|किराया|किराये|किरायेदार|भाडे|भाड़ा|भाडेकरू|फीस|ಬಾಡಿಗೆ|ಟೆನೆಂಟ್|ಶುಲ್ಕ|ಫೀಸ್|வாடகை|டெனன்ட்|கட்டணம்|అద్దె|ఫీజు|టెనెంట్)(?: |$)/u;
// paid already ("is mahine ka 10000 kiraya diya"): an entry, not the monthly amount
const PAID_ALREADY = /(?:^| )(?:diya|diye|de diya|mila|mile|mil gaya|paid|gave|दिया|दिए|दिये|मिला|मिले|दिले|मिळाले|ಕೊಟ್ಟರು|ಕೊಟ್ರು|ಕೊಟ್ಟಿದ್ದಾರೆ|ಸಿಕ್ಕಿತು|ಸಿಕ್ಕಿದೆ|கொடுத்தார்|கொடுத்தாங்க|கிடைத்தது|ఇచ్చారు|ఇచ్చాడు|వచ్చింది)(?: |$)/u;

/**
 * "Abhishek tenant hai, har mahine 10000 kiraya", "ಅಭಿಷೇಕ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು" about someone already in
 * her diary: their monthly amount (and whether it is rent / a fee). null for anything else.
 */
export function monthlyRequest(text: string, households: Household[], customers: { name: string }[] = []): { partyName: string; monthly: number; rent: boolean; aliases?: string[] } | null {
  const t = ` ${text.toLowerCase().replace(/[.,!?।"“”]+(?!\d)/g, " ").replace(/\s+/g, " ").trim()} `;
  const perMonth = [...t.matchAll(PER_MONTH)].some((m) => !THIS_MONTH.test(t.slice(0, (m.index ?? 0) + 1)));
  if (!perMonth || PAID_ALREADY.test(t) || STILL_DUE.test(t)) return null;
  const nums = [...t.matchAll(/(?<![\d.])(\d{1,3}(?:,\d{2,3})+|\d+)(?![\d.])/g)].map((m) => Number(m[1].replace(/,/g, ""))).filter((n) => n >= 100 && n <= 10_000_000);
  if (nums.length !== 1) return null;
  const who = personIn(text, households, customers);
  if (!who) return null;
  if ("partyId" in who) return { partyName: who.name, monthly: nums[0], rent: RENT.test(t) };
  // only in the credit book so far ("नवीन" took udhaar): they get their own record now, with this amount
  const n = personName(who.customer.toLowerCase());
  return { partyName: n.name, monthly: nums[0], rent: RENT.test(t), aliases: [...new Set([who.customer.toLowerCase(), ...n.aliases])] };
}

/**
 * The person (in her diary, or a credit-book customer) a sentence is about, in any script and with endings
 * stuck on ("ನವೀನ್ದು" = Naveen's).
 */
export function personIn(text: string, households: Household[], customers: { name: string }[]): { partyId: string; name: string } | { customer: string } | null {
  const hit = findParty(text, households);
  if (hit) return { partyId: hit.id, name: hit.name };
  const words = text.toLowerCase().replace(/[.,!?।"“”']+/g, " ").split(/\s+/).filter(Boolean).map((w) => comparable(w));
  for (const c of customers) {
    const key = comparable(c.name.toLowerCase().split(/\s+/)[0] ?? "");
    if (key.length >= 3 && words.some((w) => w === key || (w.startsWith(key) && w.length - key.length <= 4))) return { customer: c.name };
  }
  return null;
}

/** "sharma ji" -> "Sharma ji"; "शर्मा जी" -> "Sharma ji" (and the Devanagari spelling as an alias). */
export function personName(raw: string): { name: string; aliases: string[] } {
  const ji = /(^|\s)(ji|jee|जी)$/u.test(raw);
  const base = raw.replace(/(^|\s)(ji|jee|जी)$/u, "").trim();
  // शर्मा -> "sharmaa" -> "sharma": a final long a is written as a single a in names (Sharma, Sunita, Gupta).
  const toLatin = (w: string) => translit(isSouthernScript(w) ? southernToDevanagari(w) : w).replace(/aa$/, "a");
  const latin = isDevanagari(base) || isSouthernScript(base) ? base.split(" ").map(toLatin).join(" ") : base;
  const cap = latin.split(" ").map((w) => w.replace(/^\p{Ll}/u, (c) => c.toUpperCase())).join(" ");
  const name = ji ? `${cap} ji` : cap;
  return { name, aliases: [...new Set([raw, base, latin].map((a) => a.toLowerCase()).filter((a) => a && a !== name.toLowerCase()))] };
}

/** A one-line, English description of a step, for the next call's "on screen" and history. */
export function describeStep(st: Step): string {
  switch (st.kind) {
    case "credit": return st.charged != null && st.credit ? `credit_given ${st.name ?? "?"} ₹${st.charged}` : st.received != null && st.charged == null ? `money_received ${st.name ?? "?"} ₹${st.received}` : `job_done ${st.name ?? "?"} price ₹${st.charged ?? "?"} received ₹${st.received ?? "?"}`;
    case "entry": return `${st.type} at ${st.guess ?? st.householdId ?? "?"}${st.amount != null ? ` ₹${st.amount}` : ""} on ${st.date}`;
    case "salary": return `money_received salary ₹${st.amount ?? "?"}`;
    case "ledger": return `${st.money === "obligation" ? "i_owe" : st.money === "payment_in" ? "money_received" : "i_paid"} ${st.partyName ?? "?"} ₹${st.amount ?? "?"}`;
    case "answer": return `answer: ${st.english.slice(0, 120)}`;
    case "add": return `add_person ${st.name ?? "?"}${st.collect ? " tenant_or_student" : st.role === "person" ? " customer" : ""}${st.monthly ? ` ₹${st.monthly}/month` : ""}`;
    default: return st.kind;
  }
}

