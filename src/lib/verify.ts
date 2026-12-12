// Propose -> verify -> commit. The model only PROPOSES (which action, who, how much, which way); this file checks
// every part against her own words and her diary before anything is written:
//   amount     three votes: the model's number, the words it says she used ("paanch sau") read by the app's
//              parser, and the app's parser on her whole sentence. Corrections, "30 ka ek" sums and "aadha" are
//              worked out by the app, never by the model. Sound-alikes (saat / saath) are always asked.
//   person     her words for the person, scored against everyone in the diary (names.ts): match / ask / new.
//   direction  the verbs she used (diye / liye / lautaye / mile / dene hai…) must agree with the model's action.
//   risk       an amount far above anything before, a new person, settling up: asked, never assumed.
// Then: every check passes -> SAVE at once ("Likh liya. Galat ho to undo boliye"); exactly one part unsure -> ask
// ONLY that part; more than one -> read the whole entry back; nothing understood -> "dobara boliye".
import type { AgentAction } from "./agent";
import { readAmount, soundAlike, type AmountReading, type SoundAlike } from "./amounts";
import { normalize } from "./normalize";
import { resolvePerson, type Candidate, type NameMemory, type Person, type Resolution } from "./names";
import type { Engine } from "./categories";
import type { ScreenLang } from "./types";

export type Dir = "in" | "out" | "they_owe" | "i_owe";

export interface AmountCheck {
  /** The model's number. */
  model: number | null;
  /** The words the model says she used for it, and what the app's parser reads in them. */
  wordsSaid: string | null;
  words: number | null;
  /** The app's parser on her own words (this part of the sentence). */
  rules: number | null;
  how: AmountReading["how"];
  /** The amount to write (null = ask). */
  use: number | null;
  agree: boolean | null;
  soundAlike: SoundAlike | null;
  note: string;
}
export interface DirectionCheck { verbs: string[]; heard: Dir | null; expected: Dir[]; agree: boolean | null; note: string }

export type Ask =
  | { part: "amount"; options: number[]; why: string }
  | { part: "soundalike"; options: [number, number]; words: [string, string] }
  | { part: "person"; candidate: Candidate; heard: string }
  | { part: "person2"; a: Candidate; b: Candidate; heard: string }
  | { part: "new_person"; heard: string; closest: Candidate | null }
  | { part: "direction"; heard: Dir | null; tool: string }
  | { part: "risk"; amount: number; why: string };

export interface StepCheck {
  index: number;
  tool: AgentAction["tool"];
  /** commit = save now; ask = ask `ask` (or, when null, read the entry back); pass = not a record (answers, pages). */
  decision: "commit" | "ask" | "pass";
  ask: Ask | null;
  clause: string;
  amount?: AmountCheck;
  person?: Resolution;
  direction?: DirectionCheck;
  risks: string[];
  why: string;
}

export interface TurnCheck { decision: "commit" | "ask" | "pass" | "retry"; steps: StepCheck[]; why: string }

export interface VerifyContext {
  people: Person[];
  memory: NameMemory;
  /** ids of the people the conversation was just about, most recent first (the entry on screen first). */
  recent: string[];
  engines: Set<Engine>;
  lang: ScreenLang;
  source: "voice" | "typed";
  /** An entry is waiting on screen and this sentence corrects it ("nahi, 300"). */
  correcting: boolean;
  /** What this person owes her (they_owe) or she owes them (i_owe) right now. */
  balanceOf: (person: Candidate | null, which: "they_owe" | "i_owe") => number;
  /** The largest amount ever written with this person (0 = none). */
  historyMax: (person: Candidate | null) => number;
}

const MONEY_TOOLS = new Set(["credit_given", "money_received", "i_owe", "i_paid", "job_done"]);

// ---------------------------------------------------------------- which way the money went

const W = (s: string) => new Set(s.split(" "));
const GAVE = W("diye diya di diyi de dedi dediye dediya dedo diyela दिए दिया दी दिये दे दिले दिला दिली paid gave given sent bheje bheja भेजे भेजा");
const GOT = W("mile mila mili milay aaye aaya aayi aa received got मिले मिला मिली आए आया आये मिळाले मिळाला ಸಿಕ್ಕಿತು ಸಿಕ್ತು ಬಂತು ಬಂದಿದೆ கிடைத்தது கிடைச்சது வந்தது వచ్చింది వచ్చాయి");
const RETURNED = W("lautaye lautaya lautai lauta lautayi wapas waapas vapas chukaye chukaya chuka returned लौटाए लौटाया लौटाये वापस चुकाए चुकाया परत");
const TOOK = W("liye liya li le leliya lelia took borrowed लिए लिया ली ले लिये घेतले घेतला");
const TOOK_AWAY = W("gaya gayi gaye गया गई गए");
const OWE_LATER = W("dena dene deni dega degi denge lautana chukana देना देने देनी देगा देगी देंगे लौटाना द्यायचे द्यायचं देणार owe owes");
const TAKE_LATER = W("lena lene leni vasool vasooli wasool लेना लेने लेनी वसूल घ्यायचे");
const DUE = W("baaki baki बाकी बाक़ी पेंडिंग pending due");
const LOAN = W("udhaar udhar udhari karz karza loan credit lent उधार उधारी कर्ज़ कर्ज ಸಾಲ கடன் అప్పు");
// goods taken from a shop: "500 ka saaman diya" is credit when nothing was paid
const GOODS = W("saaman samaan saman maal sauda ration goods सामान माल सौदा राशन ಸಾಮಾನು ಸಾಮಾನ ಸರಕು சாமான் பொருள் సామాను సరుకు");
const ME = W("main maine mai mein mujhe muje mujhko mereko mera meri mere मैं मैंने मुझे मुझको मेरा मेरी मेरे मी मला माझे i me my");
const KO = W("ko को ला"), NE = W("ne ने नी"), SE = W("se से कडून from");
// Kannada / Tamil / Telugu verb forms (first person = she did it; third person = they did it)
const I_GAVE = W("ಕೊಟ್ಟೆ ಕೊಟ್ಟಿದ್ದೇನೆ ಕೊಟ್ಟಿದೀನಿ கொடுத்தேன் குடுத்தேன் ఇచ్చాను ఇచ్చా");
const THEY_GAVE = W("ಕೊಟ್ಟರು ಕೊಟ್ರು ಕೊಟ್ಟ ಕೊಟ್ಟನು ಕೊಟ್ಟಳು கொடுத்தார் கொடுத்தாங்க குடுத்தாங்க கொடுத்தான் ఇచ్చారు ఇచ్చాడు ఇచ్చింది");
const THEY_TOOK = W("ತೆಗೆದುಕೊಂಡರು ತಗೊಂಡ್ರು ತೆಗೆದುಕೊಂಡ ವಾங்கினார் வாங்கினான் வாங்கிட்டாங்க తీసుకున్నాడు తీసుకున్నారు తీసుకుంది");

/** Which way the money went, from her verbs and the case words around the name. */
export function directionOf(clause: string): { dir: Dir | null; verbs: string[] } {
  const t = normalize(clause).split(" ").filter(Boolean);
  const has = (s: Set<string>) => t.filter((w) => s.has(w));
  const verbs: string[] = [];
  const pick = (dir: Dir | null, ...v: string[][]) => { for (const x of v) verbs.push(...x); return { dir, verbs }; };
  const loan = has(LOAN), ko = has(KO), ne = has(NE), se = has(SE), me = has(ME);
  const oweLater = has(OWE_LATER), takeLater = has(TAKE_LATER), due = has(DUE);
  const gave = has(GAVE), got = has(GOT), ret = has(RETURNED), took = has(TOOK), away = has(TOOK_AWAY);
  const iGave = has(I_GAVE), theyGave = has(THEY_GAVE), theyTook = has(THEY_TOOK);
  const paidAlready = gave.length || got.length || ret.length;
  // English word order: "I gave Ramesh", "Ramesh paid me", "Ramesh owes me", "I owe Ramesh"
  if (/\b(i|we)\s+(owe)\b/.test(t.join(" "))) return pick("i_owe", ["owe"]);
  if (/\bowes?\s+(me|us)\b/.test(t.join(" "))) return pick("they_owe", ["owes me"]);
  if (/\b(i|we)\s+(gave|paid|sent|lent)\b/.test(t.join(" "))) return pick(t.includes("lent") ? "they_owe" : "out", ["i gave"]);
  if (/\b(gave|paid|sent|returned)\s+(me|us)\b|\b(got|received)\b/.test(t.join(" "))) return pick("in", ["paid me"]);
  // Kannada / Tamil / Telugu
  if (theyTook.length) return pick("they_owe", theyTook);
  if (iGave.length) return pick(loan.length ? "they_owe" : "out", iGave);
  if (theyGave.length) return pick("in", theyGave);
  // still to pay ("dena hai", "lena hai", "baaki")
  if (!paidAlready && (oweLater.length || takeLater.length || due.length)) {
    if (takeLater.length) return pick("they_owe", takeLater, se); // "Ramesh se lena hai"
    // "Mujhe Ramesh ko dena hai" -> she owes; "Ramesh ko mujhe dena hai" / "Ramesh dega" -> they owe
    const iFirst = t.findIndex((w) => ME.has(w)), koAt = t.findIndex((w) => KO.has(w));
    if (oweLater.some((w) => /dega|degi|denge|देगा|देगी|देंगे|देणार/.test(w))) return pick("they_owe", oweLater);
    if (oweLater.length && iFirst >= 0 && (koAt < 0 || iFirst < koAt - 1)) return pick("i_owe", oweLater, me);
    if (oweLater.length && koAt >= 0 && iFirst > koAt) return pick("they_owe", oweLater, ko);
    if (oweLater.length && koAt >= 0 && iFirst < 0) return pick("i_owe", oweLater, ko); // "Rajesh ko 800 dene hai": she pays Rajesh
    if (due.length && me.length) return pick("i_owe", due, me); // "mera baaki hai"
    if (due.length) return pick("they_owe", due); // "Ramesh pe 500 baaki"
    if (oweLater.length) return pick(null, oweLater);
  }
  // already paid
  if (got.length) return pick(loan.length && me.length ? "i_owe" : "in", got);
  if (ret.length) return pick(ko.length && !ne.length ? "out" : "in", ret, ko.length ? ko : ne);
  if (took.length || away.length) {
    if (se.length && me.length) return pick(loan.length ? "i_owe" : "in", took, se); // "maine Suresh se liye"
    if (se.length) return pick(loan.length ? "i_owe" : "in", took, se); // "Suresh se 200 liye"
    return pick("they_owe", took.length ? took : away, ne); // "Ramesh ne liye", "Ramesh le gaya"
  }
  if (gave.length) {
    if (ne.length && !me.some((w) => w === "maine" || w === "मैंने")) return pick("in", gave, ne); // "Ramesh ne diye"
    if (me.some((w) => w === "mujhe" || w === "मुझे" || w === "मला") && !ko.length) return pick("in", gave, me); // "mujhe 500 diye"
    if (ko.length || me.length) return pick(loan.length ? "they_owe" : "out", gave, ko.length ? ko : me); // "Ramesh ko diye", "maine diye"
    return pick(null, gave); // "500 diye": who gave whom is not said
  }
  return { dir: null, verbs };
}

/** The directions that agree with the model's action. */
export function expectedDirs(tool: string, engines: Set<Engine>, clause: string): Dir[] {
  const words = normalize(clause).split(" ");
  const loan = words.some((w) => LOAN.has(w));
  // "Ramesh ko 500 diye" alone is a payment; it is credit only with udhaar / loan, or goods from her shop
  const goods = engines.has("credit") && words.some((w) => GOODS.has(w));
  switch (tool) {
    case "credit_given": return loan || goods ? ["they_owe", "out"] : ["they_owe"];
    case "money_received": return ["in"];
    case "i_owe": return loan ? ["i_owe", "in"] : ["i_owe"];
    case "i_paid": return ["out"];
    default: return [];
  }
}

// ---------------------------------------------------------------- the parts of her sentence

/** Her sentence split where a new action starts ("…diye aur Suresh se 200 liye"). */
export function clauses(text: string): string[] {
  return text.split(/\s*(?:,|;|।|\.(?!\d)|\band then\b|\bthen\b|\baur phir\b|\bphir\b|\baur\b|\band\b|\bऔर\b|\bफिर\b|\bआणि\b|ಮತ್ತು|மற்றும்|మరియు)\s*/iu).map((s) => s.trim()).filter(Boolean);
}

/** The part of her sentence an action is about: the clause that names its person, else the n-th clause. */
function clauseFor(i: number, a: AgentAction, text: string, n: number, people: Person[]): string {
  const parts = clauses(text);
  if (n <= 1 || parts.length <= 1) return text;
  const who = ("party" in a ? a.party : null) ?? said(a).name;
  if (who) {
    const key = resolvePerson(who, people).key.split(" ")[0];
    const hit = parts.filter((p) => resolvePerson(p, []).key.split(" ").some((k) => k && key && (k === key || k.startsWith(key) || key.startsWith(k))));
    if (hit.length === 1) return hit[0];
    // "Ramesh ko 500 diye" -> the clause with this person's name in it, by its own words
    const plain = parts.filter((p) => normalize(p).includes(normalize(who).split(" ")[0]));
    if (plain.length === 1) return plain[0];
  }
  // clauses with an amount, in order
  const withMoney = parts.filter((p) => readAmount(p).all.length || readAmount(p).how === "relative");
  return withMoney[i] ?? parts[i] ?? text;
}

const said = (a: AgentAction): { amount: string | null; name: string | null } => ("said" in a && a.said ? a.said : { amount: null, name: null });

function modelAmount(a: AgentAction): number | null {
  switch (a.tool) {
    case "credit_given": case "money_received": case "i_owe": case "i_paid": return a.amount;
    case "job_done": return a.price ?? a.received;
    default: return null;
  }
}

// ---------------------------------------------------------------- one action

function checkAmount(a: AgentAction, clause: string, ctx: VerifyContext, person: Candidate | null, several: boolean): { check: AmountCheck; ask: Ask | null; risks: string[] } {
  const model = modelAmount(a);
  const wordsSaid = said(a).amount;
  const words = wordsSaid ? readAmount(wordsSaid).value : null;
  const r = readAmount(clause);
  const base = { model, wordsSaid, words, rules: r.value, how: r.how, soundAlike: null as SoundAlike | null };
  const out = (use: number | null, agree: boolean | null, note: string, ask: Ask | null, risks: string[] = []) => ({ check: { ...base, use, agree, note }, ask, risks });
  switch (r.how) {
    case "corrected":
      return out(r.value, model === r.value, `she corrected herself: ₹${r.corrected!.from} → ₹${r.corrected!.to}${model !== r.value ? ` (the model said ${model ?? "nothing"}; the app uses her last number)` : ""}`, null);
    case "arithmetic":
      return out(r.value, model === r.value, `the app worked it out: ${r.arithmetic!.qty} × ₹${r.arithmetic!.each} = ₹${r.arithmetic!.total}${model !== r.value ? ` (the model said ${model ?? "nothing"})` : ""}`, null);
    case "relative": {
      const which = a.tool === "i_paid" || a.tool === "i_owe" ? "i_owe" : "they_owe";
      const bal = ctx.balanceOf(person, which);
      if (!bal) return out(null, null, `"${r.relative!.word}" of what? nothing is due with this person`, { part: "amount", options: [], why: "relative amount with no balance" });
      const use = Math.round(bal * r.relative!.fraction);
      return out(use, model === use, `"${r.relative!.word}" = ${r.relative!.fraction} × ₹${bal} due = ₹${use} (worked out by the app)`, null);
    }
    case "range":
      return out(null, false, `a range: ₹${r.range![0]} or ₹${r.range![1]}`, { part: "amount", options: [r.range![0], r.range![1]], why: "she said a range" });
    case "vague":
      return out(null, false, `"${r.vague}" is not an amount`, { part: "amount", options: r.all.slice(0, 1), why: "vague amount" });
    case "none":
      if (model != null) return out(null, false, `₹${model} is not in her words: the model made it up`, { part: "amount", options: [], why: "no amount in her words" });
      return out(null, null, "no amount said", { part: "amount", options: [], why: "no amount said" });
    case "several": {
      // several amounts in this part: the model's must be one of them, and match its own words
      const ok = model != null && r.all.includes(model) && (words == null || words === model);
      if (ok && !several) return out(model, true, `₹${model} is one of the amounts she said (${r.all.map((x) => "₹" + x).join(", ")})`, { part: "amount", options: r.all.slice(0, 2), why: "two amounts, one action" });
      return ok ? out(model, true, `₹${model} matches her words`, null) : out(null, false, `the model's ₹${model ?? "—"} is not one of ${r.all.map((x) => "₹" + x).join(", ")}`, { part: "amount", options: r.all.slice(0, 2), why: "amounts disagree" });
    }
    case "said": {
      const rules = r.value!;
      if (model == null && (words == null || words === rules)) return out(rules, true, `₹${rules} from her words (the model left it out)`, null);
      const agree = model === rules && (words == null || words === rules);
      if (!agree) return out(null, false, `votes differ: model ₹${model ?? "—"}, its words "${wordsSaid ?? "—"}" = ₹${words ?? "—"}, her sentence ₹${rules}`, { part: "amount", options: [rules, ...(model != null && model !== rules ? [model] : words != null && words !== rules ? [words] : [])], why: "amounts disagree" });
      const vote = words != null ? `3 of 3 agree (model ₹${model}, "${wordsSaid}" = ₹${words}, her sentence ₹${rules})` : `2 of 2 agree (model ₹${model}, her sentence ₹${rules})`;
      return out(rules, true, vote, null);
    }
  }
}

function riskOf(amount: number | null, person: Candidate | null, ctx: VerifyContext): string | null {
  if (!amount) return null;
  const max = ctx.historyMax(person);
  if (amount >= 100000 && max < amount / 2) return `₹${amount} is a very large amount`;
  if (max > 0 && amount >= 10000 && amount >= max * 10) return `₹${amount} is ${Math.round(amount / max)}× the most ever written with ${person?.name ?? "them"} (₹${max})`;
  return null;
}

export function verifyAction(i: number, a: AgentAction, text: string, n: number, ctx: VerifyContext): StepCheck {
  const clause = clauseFor(i, a, text, n, ctx.people);
  const base = { index: i, tool: a.tool, clause, risks: [] as string[] };
  if (a.tool === "add_person") return { ...base, decision: "ask", ask: null, why: "a new person is always read back first" };
  if (!MONEY_TOOLS.has(a.tool) && a.tool !== "work_day") return { ...base, decision: "pass", ask: null, why: "not a record" };

  // ---- who
  const spokenName = said(a).name ?? ("party" in a ? a.party : null);
  const personal = !(ctx.engines.size === 1 && ctx.engines.has("spend"));
  let person: Resolution | undefined;
  let who: Candidate | null = null;
  const asks: Ask[] = [];
  if (personal) {
    person = resolvePerson(spokenName, ctx.people, ctx.memory, ctx.recent);
    // the model picked someone else than her words point to
    const modelPick = "party" in a && a.party ? resolvePerson(a.party, ctx.people, ctx.memory).best : null;
    if (person.decision === "match" && modelPick && person.best && modelPick.id !== person.best.id && modelPick.score >= 0.97) {
      asks.push({ part: "person2", a: person.best, b: modelPick, heard: spokenName ?? "" });
    } else if (person.decision === "match") who = person.best;
    else if (person.decision === "ask" && person.second) asks.push({ part: "person2", a: person.best!, b: person.second, heard: spokenName ?? "" });
    else if (person.decision === "ask") { asks.push({ part: "person", candidate: person.best!, heard: spokenName ?? "" }); who = person.best; }
    else if (person.decision === "new") {
      // a garage's vehicles and a shop's walk-in customers are new every day; elsewhere a new khaata is asked
      if (a.tool === "job_done" || (a.tool === "i_paid" && ctx.engines.has("spend"))) { /* fine */ }
      else asks.push({ part: "new_person", heard: spokenName ?? "", closest: person.best });
    } else if (person.decision === "none" && !ctx.correcting) asks.push({ part: "new_person", heard: "", closest: null });
  }

  if (a.tool === "work_day") {
    const ok = !asks.length;
    return { ...base, decision: ok ? "commit" : "ask", ask: asks.length === 1 && asks[0].part !== "new_person" ? asks[0] : null, person, why: ok ? `work day at ${who?.name}` : "which house is not sure" };
  }

  // ---- how much
  const several = n > 1;
  const am = checkAmount(a, clause, ctx, who, several);
  if (am.ask) asks.push(am.ask);
  const sa = ctx.source === "voice" && am.check.use != null && am.check.how === "said" ? soundAlike(am.check.use, ctx.lang) : null;
  if (sa) { am.check.soundAlike = sa; asks.push({ part: "soundalike", options: [sa.heard, sa.alt], words: [sa.heardWord, sa.altWord] }); }

  // ---- which way
  let direction: DirectionCheck | undefined;
  if (a.tool !== "job_done") {
    const d = directionOf(clause);
    const expected = expectedDirs(a.tool, ctx.engines, clause);
    const agree = d.dir ? expected.includes(d.dir) : null;
    direction = { verbs: d.verbs, heard: d.dir, expected, agree, note: d.dir ? (agree ? `"${d.verbs.join(" ")}" → ${d.dir}, agrees with ${a.tool}` : `"${d.verbs.join(" ")}" → ${d.dir}, but the model chose ${a.tool}`) : `no verb that says which way (${a.tool} not confirmed)` };
    // a correction of the entry on screen ("nahi, 300") keeps the way she already said
    if (!ctx.correcting && agree !== true) asks.push({ part: "direction", heard: d.dir, tool: a.tool });
  }

  // ---- risk
  const risk = riskOf(am.check.use, who, ctx);
  if (risk) { base.risks.push(risk); asks.push({ part: "risk", amount: am.check.use!, why: risk }); }
  if (a.tool === "money_received" && a.what === "salary" && am.check.use == null) base.risks.push("settling up the month: read back first");

  const parts = [person?.why, am.check.note, direction?.note, ...base.risks].filter(Boolean).join(" · ");
  if (!asks.length && !base.risks.length) return { ...base, decision: "commit", ask: null, amount: am.check, person, direction, why: `all checks pass: ${parts}` };
  // exactly one thing unsure: ask only that; several: read the whole entry back
  return { ...base, decision: "ask", ask: asks.length === 1 ? asks[0] : null, amount: am.check, person, direction, why: `${asks.length === 1 ? "one part unsure" : asks.length ? "several parts unsure" : "read back"}: ${parts}` };
}

/** Every action of her sentence, checked. */
export function verifyTurn(text: string, actions: AgentAction[], ctx: VerifyContext): TurnCheck {
  if (!actions.length) return { decision: "retry", steps: [], why: "nothing understood: ask her to say it again" };
  const steps = actions.map((a, i) => verifyAction(i, a, text, actions.length, ctx));
  const records = steps.filter((s) => s.decision !== "pass");
  if (!records.length) return { decision: "pass", steps, why: "a question, a page or a greeting: no record to check" };
  const asking = records.filter((s) => s.decision === "ask");
  return { decision: asking.length ? "ask" : "commit", steps, why: asking.length ? `${asking.length} of ${records.length} need her answer` : `${records.length === 1 ? "the record passes" : `all ${records.length} records pass`} every check: save, then offer undo` };
}

// ---------------------------------------------------------------- using the checks

type MoneyTool = "credit_given" | "money_received" | "i_owe" | "i_paid";

/** The action with what the checks settled: the person her words point to, the amount the app worked out. */
export function applyCheck(a: AgentAction, c: StepCheck): AgentAction {
  const party = c.person?.decision === "match" && c.person.best ? c.person.best.name : "party" in a ? a.party : null;
  return applyFix(a, { party: party ?? undefined, amount: c.amount?.use ?? undefined });
}

/** The action with her answer to the one unsure part: the amount, the person, or which way the money went. */
export function applyFix(a: AgentAction, fix: { amount?: number; party?: string; tool?: MoneyTool }): AgentAction {
  const party = fix.party ?? ("party" in a ? a.party : null);
  const when = "when" in a ? a.when : null;
  const sd = said(a);
  if (fix.tool && fix.tool !== a.tool) {
    const amount = fix.amount ?? modelAmount(a);
    switch (fix.tool) {
      case "credit_given": return { tool: "credit_given", party, amount, item: "", when, said: sd };
      case "money_received": return { tool: "money_received", party, amount, what: "payment", when, said: sd };
      case "i_owe": return { tool: "i_owe", party, amount, reason: "", when, said: sd };
      case "i_paid": return { tool: "i_paid", party, amount, reason: "", when, said: sd };
    }
  }
  switch (a.tool) {
    case "credit_given": case "money_received": case "i_owe": case "i_paid": return { ...a, party, amount: fix.amount ?? a.amount };
    case "job_done": return { ...a, party, ...(fix.amount != null ? (a.price != null || a.received == null ? { price: fix.amount } : { received: fix.amount }) : {}) };
    case "work_day": return { ...a, party };
    default: return a;
  }
}

/** Which way the money goes for each money tool (and back). */
export const DIR_OF: Record<MoneyTool, Dir> = { credit_given: "they_owe", money_received: "in", i_owe: "i_owe", i_paid: "out" };
export const TOOL_OF: Record<Dir, MoneyTool> = { they_owe: "credit_given", in: "money_received", i_owe: "i_owe", out: "i_paid" };

/** The two readings to offer when the way the money went is unsure: hers (from her verbs) and the model's. */
export function directionOptions(tool: string, heard: Dir | null): [MoneyTool, MoneyTool] {
  const mine = (tool in DIR_OF ? tool : "i_paid") as MoneyTool;
  const other: MoneyTool = heard && TOOL_OF[heard] !== mine ? TOOL_OF[heard]
    : mine === "credit_given" ? "money_received" : mine === "money_received" ? "i_paid" : mine === "i_paid" ? "money_received" : "credit_given";
  return [mine, other];
}

/** Her short answer to "did you give or get it?": "diye" / "maine diye" = out, "mile" = in, "udhaar" = they owe. */
export function answerDirection(text: string): Dir | null {
  const d = directionOf(text).dir;
  if (d) return d;
  const t = normalize(text).split(" ").filter(Boolean);
  const has = (s: Set<string>) => t.some((w) => s.has(w));
  if (has(I_GAVE)) return "out";
  if (has(THEY_GAVE) || has(GOT)) return "in";
  if (has(LOAN) || has(DUE) || has(TAKE_LATER)) return "they_owe";
  if (has(OWE_LATER)) return "i_owe";
  if (has(GAVE) || has(RETURNED)) return "out";
  if (has(TOOK) || has(THEY_TOOK)) return "they_owe";
  return null;
}
