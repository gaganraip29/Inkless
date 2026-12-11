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
import { findParty } from "./assistant";
import { mentions, nameKey } from "./services";
import { isEmployer, type Household } from "./types";
import type { Engine } from "./categories";
import { sarvamFetch, type Keys } from "./upgrades";
import { cleanItems, itemsSum, type LineItem } from "./items";

export const SARVAM_AGENT_MODEL = "sarvam-105b-conversations"; // Sarvam's model for voice agents: tool calling, no thinking delay
export const AGENT_TIMEOUT_MS = 7000;

// ---------------------------------------------------------------- the tools

type Prop = { type: string; description?: string; enum?: string[]; items?: Record<string, unknown> };
const fn = (name: string, description: string, properties: Record<string, Prop>, required: string[] = []) => ({
  type: "function" as const,
  function: { name, description, parameters: { type: "object", properties, required } },
});
const party: Prop = { type: "string", description: "The person, house, customer or shop, as she named them (use the diary's spelling when it is one of hers). Omit if she did not say and the conversation does not make it clear." };
const amount: Prop = { type: "number", description: "Whole rupees, only if she said an amount. Never guess." };
// What was taken, sold, done or bought, line by line. The model copies her words; the app adds nothing.
const items: Prop = {
  type: "array",
  description: "Each thing she named, in her words, one row per thing: '2 bun maska aur 1 chai' = [{name: 'bun maska', qty: 2}, {name: 'chai', qty: 1}]. " +
    "qty and unit (kilo, litre, packet, plate) only if she said them; price = rupees for that row only if she said a price for it. Never guess a price. Omit when she named no things.",
  items: { type: "object", properties: { name: { type: "string" }, qty: { type: "number" }, unit: { type: "string" }, price: { type: "number" } }, required: ["name"] },
};
const when: Prop = { type: "string", description: "YYYY-MM-DD, only if she named a day (aaj, kal, parso, Monday, 5 tarikh…). Omit for today." };

export const AGENT_TOOLS = [
  fn("credit_given",
    "Someone now OWES HER money: they took goods or money on credit (udhaar), borrowed from her, or will pay later. " +
    "E.g. 'Ramesh ne 500 udhaar liya', 'Ramesh 500 ka saaman le gaya, baad mein dega', 'Ramesh ko 500 udhaar diya', " +
    "'Suresh owes me 500', 'Ramesh pe 500 baaki', 'रमेश ने 500 उधार लिए', 'ರಮೇಶ್ 500 ಸಾಲ ತೆಗೆದುಕೊಂಡರು', 'ரமேஷ் 500 கடன் வாங்கினார்', 'రమేష్ 500 అప్పు తీసుకున్నాడు'.",
    { party, amount: { ...amount, description: "The total in whole rupees, only if she said it (total, kul, milake…, or one amount for everything). Omit if she gave only item prices." }, items, when }, ["party"]),
  fn("money_received",
    "Money CAME TO HER from someone: salary, an advance from an employer, rent or a fee, or a customer paying or paying back. " +
    "E.g. 'Sharma ji se 2000 mile', 'Ramesh ne 200 lauta diye', 'Mehta ne kiraya diya 5000', 'Sharma ji ne 500 advance diya', 'ರಮೇಶ್ 200 ಕೊಟ್ಟರು'.",
    { party, amount, what: { type: "string", enum: ["salary", "advance", "rent_or_fee", "payment", "other"], description: "advance = an employer paid part of her salary early; payment = a customer paying (back)." }, when }, ["party"]),
  fn("i_owe",
    "SHE has to pay someone later (nothing paid yet). E.g. 'Sharma ji ko 800 dene hai', 'kirane wale ka 300 baaki hai mera', 'I owe Ravi 500', 'ಶರ್ಮಾ ಅವರಿಗೆ 800 ಕೊಡಬೇಕು'.",
    { party, amount, reason: { type: "string", description: "What it is for, if she said." }, when }, ["party"]),
  fn("i_paid",
    "SHE paid or spent money: paid someone back, paid a shop, bought something, rent, travel, medicine. E.g. 'Maine Sharma ji ko 500 diye', 'doodh wale ko 300 diye', 'dawai pe 200 kharch', 'ಶರ್ಮಾ ಅವರಿಗೆ 500 ಕೊಟ್ಟೆ'. " +
    "Not for credit she gives a customer (that is credit_given).",
    { party: { ...party, description: party.description + " For spending with no person, the thing (medicine, travel, ration, rent, bills)." }, amount: { ...amount, description: "The total in whole rupees, only if she said it. Omit if she gave only item prices." }, reason: { type: "string", description: "What it was for, if she said." }, items: { ...items, description: "The things bought, one row each ('doodh 40, sabzi 60'). " + items.description }, when }, ["party"]),
  fn("job_done",
    "She did a paid job for a customer (repair, service, laundry, extra work at a house), or SOLD something that was paid for now (a cash sale): the price, and what she received if she said. " +
    "E.g. 'Splendor ki servicing 800, 500 mile', 'Mehta ji ke yahan party ka kaam 300', 'Splendor mein puncture aur oil change, 400', 'Rushikesh ne 2 bun maska aur 1 chai li, 70 diye'. Sold on credit (paid later) is credit_given.",
    { party: { ...party, description: "The customer or the thing worked on (Splendor, Mehta ji, Rushikesh)." }, price: { type: "number", description: "The total price or charge, if said." }, received: { type: "number", description: "Money received now, if said. For a sale paid in full, the same as price." }, items: { ...items, description: "The parts of the job or the things sold, one row each, as she said them. " + items.description }, when }, ["party"]),
  fn("work_day",
    "Domestic work at a house she works for: she worked, or took leave/chutti/was absent. E.g. 'Sharma ji ke yahan jhaadu bartan kiya', 'aaj Mehta ji ke yahan chutti', 'ಇವತ್ತು ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡಿದೆ'.",
    { party, leave: { type: "boolean", description: "true if she did not work (leave, chutti, absent)." }, tasks: { type: "array", items: { type: "string" }, description: "Tasks named (jhaadu, pocha, bartan, kapde, khana…)." }, when }, ["party"]),
  fn("add_person",
    "Add a new person/house/customer to her diary. E.g. 'naya ghar Mehta ji, 4000 mahina', 'add customer Ravi', 'new tenant Rohit rent 6000'.",
    { name: { type: "string", description: "The name to add." }, kind: { type: "string", enum: ["workplace", "tenant_or_student", "customer", "person_i_pay"], description: "workplace = she works there for monthly pay; tenant_or_student = pays her a monthly rent/fee; customer = buys or gets jobs; person_i_pay = someone she pays." }, monthly: { type: "number", description: "Monthly pay, rent or fee, if said." } }, ["name"]),
  fn("ask_money",
    "A QUESTION about money: how much someone owes her, how much she owes, what came in, what she spent. E.g. 'Ramesh ka kitna baaki hai?', 'Sharma ji ka hisaab', 'kisne kitna udhaar liya?', 'mujhe kisko kitna dena hai?', 'ಶರ್ಮಾ ಲೆಕ್ಕ ಎಷ್ಟು?'.",
    { party: { ...party, description: "Whose, if she named someone (or 'the same person' from the conversation)." },
      about: { type: "string", enum: ["they_owe_me", "i_owe", "received", "spent", "advance", "summary"], description: "they_owe_me: her dues from someone (salary due, rent due, udhaar); i_owe: what she must pay; received; spent; advance; summary: everything." },
      period: { type: "string", enum: ["this_month", "last_month", "all_time"], description: "Only if she said a time." } }, ["about"]),
  fn("ask_day", "A question about what was recorded on a day. E.g. 'aaj kahan kaam kiya?', 'kal kya likha?', 'what did I do today?'.", { when }),
  fn("send_whatsapp", "Send someone their account (hisaab) on WhatsApp. E.g. 'Sharma ji ko hisaab WhatsApp karo', 'Ramesh ko bhej do'.", { party }, ["party"]),
  fn("open_page", "Open a part of the app. E.g. 'Ramesh ka page kholo', 'settings kholo', 'records dikhao'.",
    { page: { type: "string", enum: ["home", "records", "people", "overview", "settings", "person"] }, party }, ["page"]),
  fn("yes_save",
    "ONLY when an entry is waiting for her yes: she agrees, in any words. E.g. 'haan', 'likh do', 'save it', 'save karo', 'theek hai daal do', 'haan sahi hai', 'लिहून घ्या', 'ಹೌದು ಬರೆ', 'சரி எழுது', 'సరే రాసుకో'.",
    {}, []),
  fn("no_cancel",
    "ONLY when an entry is waiting for her yes: she does not want it saved at all. E.g. 'nahi rehne do', 'mat likho', 'cancel', 'chhodo', 'ಬೇಡ', 'வேண்டாம்', 'వద్దు'. (A correction like 'nahi, 600' is NOT this: call the entry's tool again.)",
    {}, []),
  fn("nothing_to_do",
    "Not a request for her diary: talk with someone else, the TV, half a sentence, or too unclear to act on.",
    { why: { type: "string", enum: ["other_talk", "unclear", "greeting"] } }, ["why"]),
];
export const TOOL_NAMES = AGENT_TOOLS.map((t) => t.function.name);

// ---------------------------------------------------------------- what the model returns

export type AgentAction =
  | { tool: "credit_given"; party: string | null; amount: number | null; items: LineItem[]; when: string | null }
  | { tool: "money_received"; party: string | null; amount: number | null; what: "salary" | "advance" | "rent_or_fee" | "payment" | "other"; when: string | null }
  | { tool: "i_owe"; party: string | null; amount: number | null; reason: string; when: string | null }
  | { tool: "i_paid"; party: string | null; amount: number | null; reason: string; items: LineItem[]; when: string | null }
  | { tool: "job_done"; party: string | null; price: number | null; received: number | null; items: LineItem[]; when: string | null }
  | { tool: "work_day"; party: string | null; leave: boolean; tasks: string[]; when: string | null }
  | { tool: "add_person"; name: string | null; kind: "workplace" | "tenant_or_student" | "customer" | "person_i_pay" | null; monthly: number | null }
  | { tool: "ask_money"; party: string | null; about: "they_owe_me" | "i_owe" | "received" | "spent" | "advance" | "summary"; period: "this_month" | "last_month" | "all_time" | null }
  | { tool: "ask_day"; when: string | null }
  | { tool: "send_whatsapp"; party: string | null }
  | { tool: "open_page"; page: "home" | "records" | "people" | "overview" | "settings" | "person"; party: string | null }
  | { tool: "yes_save" }
  | { tool: "no_cancel" }
  | { tool: "nothing_to_do"; why: "other_talk" | "unclear" | "greeting" };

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
const oneOf = <T extends string>(v: unknown, opts: readonly T[]): T | null => (opts as readonly unknown[]).includes(v) ? (v as T) : null;
const day = (v: unknown): string | null => {
  const s = str(v);
  return s && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : null;
};

/** Items from the model (checked), or the older single "item" text as one row. */
const itemsOf = (a: Record<string, unknown>): LineItem[] => {
  const list = cleanItems(a.items);
  if (list.length) return list;
  const one = str(a.item);
  return one ? cleanItems([{ name: one }]) : [];
};

/** One tool call -> a checked action, or null when the name or a required field is wrong. */
export function readAction(name: string, args: unknown): AgentAction | null {
  let a: Record<string, unknown> = {};
  if (typeof args === "string") { try { a = JSON.parse(args || "{}"); } catch { return null; } }
  else if (args && typeof args === "object") a = args as Record<string, unknown>;
  if (!a || typeof a !== "object") return null;
  const p = str(a.party);
  switch (name) {
    case "credit_given": return { tool: name, party: p, amount: rupees(a.amount), items: itemsOf(a), when: day(a.when) };
    case "money_received": return { tool: name, party: p, amount: rupees(a.amount), what: oneOf(a.what, ["salary", "advance", "rent_or_fee", "payment", "other"] as const) ?? "payment", when: day(a.when) };
    case "i_owe": return { tool: name, party: p, amount: rupees(a.amount), reason: str(a.reason) ?? "", when: day(a.when) };
    case "i_paid": return { tool: name, party: p, amount: rupees(a.amount), reason: str(a.reason) ?? "", items: itemsOf(a), when: day(a.when) };
    case "job_done": return { tool: name, party: p, price: rupees(a.price), received: rupees(a.received), items: itemsOf(a), when: day(a.when) };
    case "work_day": return { tool: name, party: p, leave: a.leave === true || a.leave === "true", tasks: Array.isArray(a.tasks) ? a.tasks.map(str).filter((t): t is string => !!t).slice(0, 8) : [], when: day(a.when) };
    case "add_person": return { tool: name, name: str(a.name), kind: oneOf(a.kind, ["workplace", "tenant_or_student", "customer", "person_i_pay"] as const), monthly: rupees(a.monthly) };
    case "ask_money": {
      const about = oneOf(a.about, ["they_owe_me", "i_owe", "received", "spent", "advance", "summary"] as const);
      return about ? { tool: name, party: p, about, period: oneOf(a.period, ["this_month", "last_month", "all_time"] as const) } : null;
    }
    case "ask_day": return { tool: name, when: day(a.when) };
    case "send_whatsapp": return { tool: name, party: p };
    case "open_page": {
      const page = oneOf(a.page, ["home", "records", "people", "overview", "settings", "person"] as const);
      return page ? { tool: name, page, party: p } : null;
    }
    case "yes_save": return { tool: name };
    case "no_cancel": return { tool: name };
    case "nothing_to_do": return { tool: name, why: oneOf(a.why, ["other_talk", "unclear", "greeting"] as const) ?? "unclear" };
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
}

const ENGINE_WORDS: Record<Engine, string> = {
  salary: "works at houses/places for monthly pay (work days, leave, advances, salary)",
  fees: "collects monthly rent or fees (tenants, students, members)",
  jobs: "does paid jobs for customers (repairs, services, laundry)",
  credit: "runs a shop or business with a credit book (udhaar: customers take goods/money and pay later)",
  spend: "keeps her own expenses",
};

export function agentPrompt(s: AgentState): string {
  const people: string[] = [];
  for (const h of s.households.filter((x) => !x.demo).slice(0, 40)) {
    const kind = !isEmployer(h) ? "person she pays/owes" : h.collect ? `pays her rent/fee ₹${h.monthly_pay}/month` : `workplace, pays her ₹${h.monthly_pay}/month`;
    const owe = s.owes.find((o) => o.partyId === h.id)?.left;
    const also = h.aliases.filter((a) => !h.display_name.toLowerCase().includes(a.toLowerCase())).slice(0, 3);
    people.push(`- ${h.display_name}${also.length ? ` (also: ${also.join(", ")})` : ""}: ${kind}${owe ? `; she owes them ₹${owe}` : ""}`);
  }
  for (const c of s.customers.slice(0, 40)) people.push(`- ${c.name}: customer${c.left ? `, owes her ₹${c.left}` : ""}`);
  const d = s.today;
  const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
  const y = new Date(d); y.setDate(d.getDate() - 1);
  return [
    "You are the voice assistant of Mera Hisaab, a money diary for Indian workers and small shopkeepers who speak Hindi, Hinglish, Marathi, Kannada, Tamil, Telugu or English (the text is a speech transcript and may have small errors).",
    `She ${[...s.engines].map((e) => ENGINE_WORDS[e]).join("; and she ")}.`,
    people.length ? `People in her diary:\n${people.join("\n")}` : "Her diary has nobody yet.",
    `Today is ${iso(d)} (${d.toLocaleDateString("en-IN", { weekday: "long" })}); yesterday was ${iso(y)}.`,
    s.lastParty ? `The conversation is about: ${s.lastParty}. "Uska", "unka", "him", "her", "ಅವರ" mean ${s.lastParty}.` : "",
    s.pending ? `On screen, waiting for her yes (not saved): ${s.pending}. If she agrees ("haan", "likh do", "save it"), call yes_save. If she does not want it, call no_cancel. If she corrects it ("nahi, 600", "Ramesh nahi Suresh"), call the same tool again with the corrected fields.` : "",
    s.history.length ? `Conversation so far:\n${s.history.map((t) => `${t.who === "her" ? "Her" : "App"}: ${t.text}`).join("\n")}` : "",
    "Turn what she just said into tool calls. Rules:",
    "1. Decide the DIRECTION of money carefully. Someone took/borrowed/will pay later/owes her = credit_given. Money came to her = money_received. She must pay later = i_owe. She paid or spent = i_paid.",
    "   'X ne liya / le gaya / udhaar liya / baad mein dega / X pe baaki / X owes me' = credit_given. 'X ko udhaar diya' (she lent) = credit_given. 'X ko diye' (she paid X) = i_paid. 'X se mile / X ne diye / X ne lautaye' = money_received. 'X ko dene hai / X ka baaki hai mera' = i_owe.",
    "2. Use names exactly as in her diary when she means one of them; a new name is fine. Never invent an amount, a person or a day she did not say; leave it out and the app will ask.",
    "3. When she names THINGS (2 bun maska, 1 chai; doodh 40, sabzi 60; puncture aur oil change), put each one in items, in her words, with the quantity and any price she said. Only the total she said goes in amount/price; never add up or guess prices yourself.",
    "4. One call per fact: 'Ramesh ne 500 liye aur Suresh ne 200 diye' is two calls. A question is ask_money / ask_day, never a record.",
    "5. If it is not for her diary, or too unclear, call nothing_to_do. Do not write any text reply.",
  ].filter(Boolean).join("\n");
}

// ---------------------------------------------------------------- one call to Sarvam

export interface AgentResult { actions: AgentAction[]; ms: number; }

/** Bounded (AGENT_TIMEOUT_MS, no retries). null on any failure, so the rules answer instead. */
export async function agentPlan(text: string, state: AgentState, keys: Keys, signal?: AbortSignal): Promise<AgentResult | null> {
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
        tools: AGENT_TOOLS,
        tool_choice: "required",
        temperature: 0.1,
        max_tokens: 500,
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
  | { kind: "credit"; name: string | null; charged: number | null; received: number | null; date: string; items: LineItem[]; credit: boolean; mismatch?: number; /** a cash sale at a shop, not a repair job */ sale?: boolean; /** paid back, no amount said: all he owes */ payAll?: boolean }
  | { kind: "entry"; householdId: string | null; guess: string | null; type: "work" | "leave" | "advance" | "extra"; amount: number | null; tasks: string[]; date: string }
  | { kind: "salary"; householdId: string; amount: number | null; date: string }
  | { kind: "ledger"; money: "obligation" | "payment_out"; partyId: string | null; partyName: string | null; amount: number | null; date: string; label: string; items?: LineItem[]; mismatch?: number }
  | { kind: "add"; name: string | null; role: "employer" | "person"; collect: boolean; monthly: number | null }
  | { kind: "ask"; partyId: string | null; partyName: string | null; customer: string | null; about: Extract<AgentAction, { tool: "ask_money" }>["about"]; period: "this_month" | "last_month" | "all_time" | null }
  | { kind: "day"; date: string }
  | { kind: "whatsapp"; partyId: string | null; partyName: string | null }
  | { kind: "open"; page: Extract<AgentAction, { tool: "open_page" }>["page"]; partyId: string | null }
  | { kind: "confirm" }
  | { kind: "cancel" }
  | { kind: "none"; why: "other_talk" | "unclear" | "greeting" };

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

/** The item prices add up to something else than the total she said: keep hers, note theirs. */
const diff = (said: number | null, sum: number | null): { mismatch?: number } => (said != null && sum != null && said !== sum ? { mismatch: sum } : {});

const tidy = (s: string | null) => (s ? s.replace(/[?.!।,]+$/g, "").trim().replace(/^\p{Ll}/u, (c) => c.toUpperCase()) : null);

const PRONOUN = /(^|[^\p{L}])(uska|uski|uske|unka|unki|unke|iska|iski|inka|usne|unhone|his|her|their|him|them|उसका|उसकी|उसके|उनका|उनकी|उनके|उसने|उन्होंने|त्याचे|त्याची|त्यांचे|त्यांची)(?=$|[^\p{L}])|ಅವರ|ಅವನ|ಅವಳ|அவர்|அவன்|அவள்|அவங்க|వారి|అతని|ఆమె/u;

/**
 * Where each action goes, using the records she already has. The same money can live in different books:
 * a house she works for (Entry / SalaryPayment), a person she pays (LedgerEntry), a customer (ServiceJob).
 */
export function planSteps(actions: AgentAction[], text: string, s: Pick<AgentState, "today" | "households" | "customers" | "engines" | "lastParty">): Step[] {
  const hh = s.households;
  const house = (name: string | null) => {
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
  for (const a of actions) {
    const date = "when" in a ? stepDate(a.when, text, s.today) : dateIso(s.today);
    switch (a.tool) {
      case "credit_given": {
        const h = house(a.party);
        const name = h?.display_name ?? findCustomer(a.party ?? s.lastParty, s.customers) ?? tidy(a.party);
        const sum = itemsSum(a.items);
        steps.push({ kind: "credit", name, charged: a.amount ?? sum, received: null, date, items: a.items, credit: true, ...diff(a.amount, sum) });
        break;
      }
      case "money_received": {
        const h = house(a.party);
        if (h && isEmployer(h)) {
          if (a.what === "advance") steps.push({ kind: "entry", householdId: h.id, guess: null, type: "advance", amount: a.amount, tasks: [], date });
          else steps.push({ kind: "salary", householdId: h.id, amount: a.amount, date });
        } else {
          const name = findCustomer(a.party ?? s.lastParty, s.customers) ?? h?.display_name ?? tidy(a.party);
          steps.push({ kind: "credit", name, charged: null, received: a.amount, date, items: [], credit: s.engines.has("credit"), ...(a.amount == null ? { payAll: true } : {}) });
        }
        break;
      }
      case "i_owe":
      case "i_paid": {
        const h = house(a.party);
        const list = a.tool === "i_paid" ? a.items : [];
        const sum = itemsSum(list);
        steps.push({ kind: "ledger", money: a.tool === "i_owe" ? "obligation" : "payment_out", partyId: h?.id ?? null, partyName: h?.display_name ?? tidy(a.party), amount: a.amount ?? sum, date, label: a.reason, ...(list.length ? { items: list } : {}), ...diff(a.amount, sum) });
        break;
      }
      case "job_done": {
        const h = house(a.party);
        if (h && isEmployer(h) && !h.collect) steps.push({ kind: "entry", householdId: h.id, guess: null, type: "extra", amount: a.price ?? a.received, tasks: [], date });
        else {
          const sum = itemsSum(a.items);
          const price = a.price ?? sum;
          // A sale with no money said as received is paid in full only when she said so; otherwise it stays a price.
          steps.push({ kind: "credit", name: findCustomer(a.party, s.customers) ?? tidy(a.party), charged: price, received: a.received, date, items: a.items, credit: false, ...diff(a.price, sum),
            ...(a.items.length && s.engines.has("credit") && !s.engines.has("jobs") ? { sale: true } : {}) });
        }
        break;
      }
      case "work_day": {
        const h = house(a.party);
        steps.push({ kind: "entry", householdId: h && isEmployer(h) ? h.id : null, guess: h ? null : tidy(a.party), type: a.leave ? "leave" : "work", amount: null, tasks: a.tasks, date });
        break;
      }
      case "add_person": {
        const kind = a.kind ?? (s.engines.has("credit") || s.engines.has("jobs") ? "customer" : s.engines.has("fees") ? "tenant_or_student" : "workplace");
        steps.push({ kind: "add", name: tidy(a.name), role: kind === "workplace" || kind === "tenant_or_student" ? "employer" : "person", collect: kind === "tenant_or_student", monthly: a.monthly });
        break;
      }
      case "ask_money": {
        // "kisne kitna udhaar liya?" is about everyone: the last person counts only for "uska / his / ಅವರ…".
        const named = a.party ?? inText ?? (PRONOUN.test(text) ? s.lastParty : null);
        const h = named ? house(named) : null;
        const customer = h ? null : findCustomer(named, s.customers);
        steps.push({ kind: "ask", partyId: h?.id ?? null, partyName: h?.display_name ?? customer ?? tidy(a.party), customer, about: a.about, period: a.period });
        break;
      }
      case "ask_day": steps.push({ kind: "day", date: stepDate(a.when, text, s.today) }); break;
      case "send_whatsapp": {
        const h = house(a.party ?? inText);
        steps.push({ kind: "whatsapp", partyId: h?.id ?? null, partyName: h?.display_name ?? tidy(a.party) });
        break;
      }
      case "open_page": steps.push({ kind: "open", page: a.page, partyId: house(a.party ?? inText)?.id ?? null }); break;
      case "yes_save": steps.push({ kind: "confirm" }); break;
      case "no_cancel": steps.push({ kind: "cancel" }); break;
      case "nothing_to_do": steps.push({ kind: "none", why: a.why }); break;
    }
  }
  return steps;
}

/** A one-line, English description of a step, for the next call's "on screen" and history. */
export function describeStep(st: Step): string {
  switch (st.kind) {
    case "credit": return describeCredit(st) + itemsNote(st.items);
    case "ledger": return `${st.money === "obligation" ? "i_owe" : "i_paid"} ${st.partyName ?? "?"} ₹${st.amount ?? "?"}` + itemsNote(st.items);
    default: return describeOther(st);
  }
}
const itemsNote = (items: LineItem[] | undefined) => (items?.length ? ` [${items.map((x) => (x.qty != null ? `${x.qty} ` : "") + x.name.toLowerCase()).join(", ")}]` : "");
function describeCredit(st: Extract<Step, { kind: "credit" }>): string {
  return st.charged != null && st.credit ? `credit_given ${st.name ?? "?"} ₹${st.charged}` : st.received != null && st.charged == null ? `money_received ${st.name ?? "?"} ₹${st.received}` : `job_done ${st.name ?? "?"} price ₹${st.charged ?? "?"} received ₹${st.received ?? "?"}`;
}
function describeOther(st: Step): string {
  switch (st.kind) {
    case "entry": return `${st.type} at ${st.guess ?? st.householdId ?? "?"}${st.amount != null ? ` ₹${st.amount}` : ""} on ${st.date}`;
    case "salary": return `money_received salary ₹${st.amount ?? "?"}`;
    case "add": return `add_person ${st.name ?? "?"}`;
    default: return st.kind;
  }
}

