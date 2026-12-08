// The keyless parser (PRD "How a sentence is understood").
//  1. normalise  2. match household  3. pick intent  4. read amount  5. resolve date
//  6. all fields found -> read back; one missing -> ask for that field only.
import type { Draft, EntryType, Household, HouseholdDraft, ParseResult } from "./types";
import { comparable, isDevanagari, isSouthernScript, normalize, similarity, southernToDevanagari, tamilFold, tokenize, tokenSays, translit } from "./normalize";
import { LEX, hasAny } from "./lexicon";
import { findNumbers, isMoneyRun, type NumberRun } from "./numbers";
import { resolveDate, resolveMonth, iso } from "./dates";
import { DOMESTIC, type Vocabulary } from "../vocab/domestic";

export interface ParseContext {
  households: Household[];
  today: Date;
  vocab?: Vocabulary;
}

/** Tasks that are, by nature, extra work rather than the agreed daily job. */
export const EXTRA_TASKS = new Set(["party", "mehmaan", "deep_clean"]);

// Every single-word keyword, so they are never mistaken for a household name.
const STOP = new Set<string>(
  [
    ...LEX.confirm, ...LEX.deny, ...LEX.leave, ...LEX.advanceStrong, ...LEX.advanceWeak, ...LEX.extra, ...LEX.work,
    ...LEX.total, ...LEX.today, ...LEX.month, ...LEX.honorific, ...LEX.filler, ...LEX.addHousehold, ...LEX.cancel,
  ].flatMap((w) => w.split(" ")),
);

function stopWithVocab(vocab: Vocabulary): Set<string> {
  const s = new Set(STOP);
  for (const t of vocab.tasks) for (const w of t.words) for (const p of normalize(w).split(" ")) s.add(p);
  return s;
}

const DATE_WORDS = new Set(
  ["aaj", "aj", "kal", "kall", "kaal", "parson", "parso", "parva", "today", "yesterday", "आज", "कल", "काल", "परसों", "परसो", "परवा",
    "somvar", "mangalvar", "budhvar", "guruvar", "shukravar", "shanivar", "ravivar", "itvaar", "सोमवार", "मंगलवार", "मंगळवार", "बुधवार", "गुरुवार", "शुक्रवार", "शनिवार", "रविवार",
    "tarikh", "तारीख", "ಇವತ್ತು", "ನಿನ್ನೆ", "ಮೊನ್ನೆ", "இன்று", "நேத்து", "நேற்று", "ఈరోజు", "నిన్న", "మొన్న"].map(normalize),
);

// ---------------------------------------------------------------- household

export interface HouseholdMatch {
  id: string;
  score: number;
  tokenIdx: number;
}

/** Step 2: strip honorifics, then fuzzy-match tokens against saved names (both scripts). */
export function matchHousehold(tokens: string[], households: Household[], stop: Set<string> = STOP): HouseholdMatch | null {
  let best: HouseholdMatch | null = null;
  tokens.forEach((tok, i) => {
    if (stop.has(tok) || /^\d/.test(tok) || tok.length < 2) return;
    // "sharmaji" -> "sharma"; Marathi "शर्मांकडे" handled by prefix match below
    const bare = tok.replace(/(ji|jee|जी)$/u, "") || tok;
    const tc = comparable(bare);
    // Tamil has one letter for k/g, t/d, p/b and ch/s/j: compare both sides folded the same way
    const tamil = /[\u0b80-\u0bff]/.test(bare);
    for (const h of households) {
      for (const alias of [...h.aliases, h.display_name.replace(/\s+(ji|jee)$/i, "")]) {
        const a = normalize(alias);
        if (!a) continue;
        let score = 0;
        if (bare === a) score = 1;
        else if (a.length >= 3 && bare.startsWith(a)) score = 0.95; // शर्मांकडे, sharmaji, vermas
        else {
          const ac = comparable(a);
          if (ac.length >= 3 && tc.startsWith(ac)) score = 0.9;
          else score = similarity(tc, ac);
          if (tamil) {
            const tf = tamilFold(tc), af = tamilFold(ac);
            if (af.length >= 3 && tf.startsWith(af)) score = Math.max(score, 0.88);
            else score = Math.max(score, similarity(tf, af));
          }
        }
        if (score >= 0.75 && (!best || score > best.score)) best = { id: h.id, score, tokenIdx: i };
      }
    }
  });
  return best;
}

/** When nothing matches, what name did she probably say? (the word before "ji"/"didi"/...) */
export function guessName(tokens: string[], stop: Set<string> = STOP): string | null {
  for (let i = 1; i < tokens.length; i++) {
    if (LEX.honorific.includes(tokens[i]) && !stop.has(tokens[i - 1]) && !/^\d/.test(tokens[i - 1])) {
      return tokens[i - 1];
    }
  }
  const glued = tokens.find((t) => /^[a-z]{3,}(ji|jee)$/.test(t) || /^[ऀ-ॿ]{2,}जी$/.test(t));
  if (glued) return glued.replace(/(ji|jee|जी)$/u, "");
  return null;
}

// ---------------------------------------------------------------- tasks

export function findTasks(text: string, vocab: Vocabulary = DOMESTIC): string[] {
  const norm = normalize(text);
  const padded = ` ${norm} `;
  const tokens = tokenize(norm);
  const found: { id: string; pos: number }[] = [];
  for (const t of vocab.tasks) {
    let pos = -1;
    for (const w of t.words) {
      const nw = normalize(w);
      if (nw.includes(" ")) {
        const p = padded.indexOf(` ${nw} `);
        if (p >= 0 && (pos < 0 || p < pos)) pos = p;
      } else {
        const idx = tokens.findIndex(
          (tok) => tok === nw || (isDevanagari(nw) && nw.length >= 3 && tok.startsWith(nw)) || tokenSays(tok, nw),
        );
        if (idx >= 0) {
          const p = padded.indexOf(` ${tokens[idx]}`);
          if (pos < 0 || p < pos) pos = p;
        }
      }
    }
    if (pos >= 0) found.push({ id: t.id, pos });
  }
  return found.sort((a, b) => a.pos - b.pos).map((f) => f.id);
}

// ---------------------------------------------------------------- yes / no

export type YesNo = "yes" | "no" | "cancel" | null;

export function parseYesNo(text: string): YesNo {
  const norm = normalize(text);
  if (!norm) return null;
  if (hasAny(norm, LEX.cancel)) return "cancel";
  if (hasAny(norm, LEX.deny)) return "no";
  if (hasAny(norm, LEX.confirm)) return "yes";
  return null;
}

/**
 * parseYesNo for an answer to the app's own question, safe when someone else talks too. A short answer
 * ("haan", "nahi, teen sau", "chhodo") counts as before. In a longer stretch of speech only the first two
 * words decide: "arre sun, haan wo doodh le aana" (said to a child) or "chhodo yaar, chai piyogi?" in the
 * middle of other talk is null, so the app asks again instead of saving or deleting her entry.
 * A start that contradicts the rest ("haan... nahi nahi") is null too.
 */
export function answerYesNo(text: string): YesNo {
  const words = normalize(text).split(" ").filter(Boolean);
  if (!words.length) return null;
  if (words.length <= 4) return parseYesNo(text);
  const lead = parseYesNo(words.slice(0, 2).join(" "));
  if (!lead) return null;
  if (words.length > 12) return null; // a long stretch of talk is not an answer
  const rest = parseYesNo(words.slice(2).join(" "));
  if (lead === "yes" && (rest === "no" || rest === "cancel")) return null;
  return lead;
}

// ---------------------------------------------------------------- type

function detectType(norm: string, tasks: string[], amount: number | null): EntryType | null {
  if (hasAny(norm, LEX.leave)) return "leave";
  const extraWord = hasAny(norm, LEX.extra);
  const advStrong = hasAny(norm, LEX.advanceStrong);
  if (advStrong && !extraWord) return "advance";
  if (extraWord) return "extra";
  if (amount != null && tasks.some((t) => EXTRA_TASKS.has(t))) return "extra";
  if (amount != null && hasAny(norm, LEX.advanceWeak)) return "advance";
  if (hasAny(norm, LEX.work) || tasks.length) return amount != null ? null : "work";
  return null;
}

/** The money amount, ignoring numbers that are part of a date ("15 tarikh"). */
function moneyAmount(runs: NumberRun[], dateIdx: number[], tokens: string[]): number | null {
  const money = runs.filter((r) => !dateIdx.includes(r.start) && isMoneyRun(tokens, r));
  if (!money.length) return null;
  return Math.max(...money.map((r) => r.value));
}

// ---------------------------------------------------------------- main

export function parseUtterance(text: string, ctx: ParseContext): ParseResult {
  const vocab = ctx.vocab ?? DOMESTIC;
  const stop = stopWithVocab(vocab);
  const norm = normalize(text);
  const tokens = tokenize(norm);
  const empty: ParseResult = { intent: "unknown", missing: [], confidence: 0, via: "rules" };
  if (!tokens.length) return empty;

  // Add household (P1): "Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti"
  if (hasAny(norm, LEX.addHousehold)) {
    return parseAddHousehold(text, norm, tokens, vocab, stop);
  }

  const hh = matchHousehold(tokens, ctx.households, stop);
  const runs = findNumbers(tokens);
  const dateHit = resolveDate(text, ctx.today);
  const amount = moneyAmount(runs, dateHit.tokenIdx, tokens);

  // Ask total: "Sharma ji ka kitna hua?"
  if (hasAny(norm, LEX.total) && !hasAny(norm, LEX.today)) {
    return {
      intent: "total",
      household_id: hh?.id ?? null,
      month: resolveMonth(text, ctx.today, LEX.prevMonth),
      missing: [],
      confidence: hh ? 0.9 : 0.75,
      via: "rules",
    };
  }
  // Ask today: "Aaj kahan kaam kiya?"
  if (hasAny(norm, LEX.today) && amount == null && (!hh || hasAny(norm, LEX.total))) {
    return { intent: "today", date: dateHit.date, missing: [], confidence: 0.85, via: "rules" };
  }

  const tasks = findTasks(text, vocab);
  const type = detectType(norm, tasks, amount);

  if (!hh && !type && !tasks.length && amount == null) {
    return { ...empty, confidence: 0.1 };
  }

  const draft: Draft = {
    household_id: hh?.id ?? null,
    household_guess: hh ? null : guessName(tokens, stop),
    date: dateHit.date,
    type,
    tasks,
    amount: type === "work" || type === "leave" ? null : amount,
    raw_text: text,
    confidence: 0,
  };
  const missing: ParseResult["missing"] = [];
  if (!draft.household_id) missing.push("household");
  if (!draft.type) missing.push("type");
  if ((draft.type === "advance" || draft.type === "extra") && draft.amount == null) missing.push("amount");

  let conf = 0.35;
  if (hh) conf += 0.35 * hh.score;
  if (type) conf += 0.2;
  if (type === "work" && tasks.length) conf += 0.1;
  if ((type === "advance" || type === "extra") && amount != null) conf += 0.1;
  if (type === "leave") conf += 0.1;
  draft.confidence = Math.min(1, Math.round(conf * 100) / 100);

  return { intent: "log", draft, missing, confidence: draft.confidence, via: "rules" };
}

function parseAddHousehold(text: string, norm: string, tokens: string[], vocab: Vocabulary, stop: Set<string>): ParseResult {
  // Name: first token after the "naya ghar" phrase that is not a keyword or number.
  const phrase = LEX.addHousehold.find((p) => ` ${norm} `.includes(` ${p} `))!;
  const after = phrase.split(" ").length + tokens.findIndex((_, i) => tokens.slice(i, i + phrase.split(" ").length).join(" ") === phrase);
  let name: string | null = null;
  for (let i = after; i < tokens.length; i++) {
    const t = tokens[i];
    if (stop.has(t) || /^\d/.test(t) || findNumbers([t]).length) continue;
    name = t.replace(/(ji|jee|जी)$/u, "") || t;
    break;
  }
  const runs = findNumbers(tokens);
  // Allowed leave: the number right before "chutti"
  const leaveIdx = tokens.findIndex((t) => LEX.leave.includes(t));
  const leaveRun = leaveIdx > 0 ? runs.find((r) => r.end === leaveIdx - 1) : undefined;
  const payRuns = runs.filter((r) => r !== leaveRun);
  const pay = payRuns.length ? Math.max(...payRuns.map((r) => r.value)) : null;
  const tasks = findTasks(text, vocab).filter((t) => !EXTRA_TASKS.has(t));

  const south = !!name && isSouthernScript(name);
  const latin = name ? (south ? latinName(name) : isDevanagari(name) ? translit(name) : name) : "";
  const hd: HouseholdDraft = {
    display_name: name ? (south ? titleCase(latin) : `${titleCase(latin)} ji`) : "",
    aliases: name ? [...new Set([name, latin, ...(south ? [southernToDevanagari(name)] : [])].map((a) => a.toLowerCase()))] : [],
    monthly_pay: pay,
    agreed_tasks: tasks,
    allowed_leave_days: leaveRun ? leaveRun.value : 2,
  };
  const missing: ParseResult["missing"] = [];
  if (!name) missing.push("name");
  if (pay == null) missing.push("pay");
  return { intent: "add_household", householdDraft: hd, missing, confidence: missing.length ? 0.5 : 0.9, via: "rules" };
}

/** "ಮೆಹ್ತಾ" / "மேத்தா" / "మెహతా" -> "mehta": through Devanagari, with the long final vowel shortened. */
function latinName(word: string): string {
  return translit(southernToDevanagari(word)).replace(/aa$/, "a");
}

function titleCase(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

// ---------------------------------------------------------------- correction (FR-10)

export interface CorrectionResult {
  draft: Draft;
  changed: ("household" | "amount" | "date" | "type" | "tasks")[];
}

/**
 * "Nahi, teen sau" -> amount 300. "Nahi, Verma ji" -> household Verma.
 * "Nahi, kal" -> date yesterday. "Nahi, chutti thi" -> type leave.
 * Returns null when the sentence carries no field at all (then we ask what to change).
 */
export function applyCorrection(text: string, draft: Draft, ctx: ParseContext): CorrectionResult | null {
  const vocab = ctx.vocab ?? DOMESTIC;
  const stop = stopWithVocab(vocab);
  const norm = normalize(text);
  const tokens = tokenize(norm).filter((t) => !LEX.deny.includes(t));
  const next: Draft = { ...draft, tasks: [...draft.tasks] };
  const changed: CorrectionResult["changed"] = [];

  const hh = matchHousehold(tokens, ctx.households, stop);
  if (hh && hh.id !== draft.household_id) {
    next.household_id = hh.id;
    next.household_guess = null;
    changed.push("household");
  }
  const dateHit = resolveDate(tokens.join(" "), ctx.today);
  if (dateHit.word && dateHit.date !== draft.date) {
    next.date = dateHit.date;
    changed.push("date");
  }
  const runs = findNumbers(tokens);
  const amount = moneyAmount(runs, dateHit.tokenIdx, tokens);
  if (amount != null) {
    next.amount = amount;
    if (next.type === "work" || next.type === "leave" || next.type == null) {
      // An amount said as a correction implies money; keep advance unless "extra" said.
      next.type = hasAny(norm, LEX.extra) ? "extra" : next.type === "work" && next.tasks.length ? "advance" : next.type ?? "advance";
      if (draft.type !== next.type) changed.push("type");
    }
    changed.push("amount");
  }
  let newType: EntryType | null = null;
  if (hasAny(norm, LEX.leave)) newType = "leave";
  else if (hasAny(norm, LEX.extra)) newType = "extra";
  else if (hasAny(norm, LEX.advanceStrong)) newType = "advance";
  if (newType && newType !== next.type) {
    next.type = newType;
    if (newType === "leave") next.amount = null;
    if (!changed.includes("type")) changed.push("type");
  }
  const tasks = findTasks(tokens.join(" "), vocab);
  if (tasks.length && tasks.join() !== draft.tasks.join()) {
    next.tasks = tasks;
    changed.push("tasks");
    if (next.type == null) next.type = "work";
  }
  if (!changed.length) return null;
  next.raw_text = draft.raw_text; // the original words are kept; the correction is logged separately
  return { draft: next, changed };
}

/** Answer to "Kaunse ghar?" - just a name, possibly with honorific. */
export function parseHouseholdAnswer(text: string, ctx: ParseContext): string | null {
  const tokens = tokenize(normalize(text));
  return matchHousehold(tokens, ctx.households, stopWithVocab(ctx.vocab ?? DOMESTIC))?.id ?? null;
}

/** Answer to "Kitne rupaye?" */
export function parseAmountAnswer(text: string): number | null {
  const runs = findNumbers(tokenize(normalize(text)));
  return runs.length ? Math.max(...runs.map((r) => r.value)) : null;
}

/** Answer to "Kaam, chutti, advance ya extra?" */
export function parseTypeAnswer(text: string): EntryType | null {
  const norm = normalize(text);
  if (hasAny(norm, LEX.leave)) return "leave";
  if (hasAny(norm, LEX.extra)) return "extra";
  if (hasAny(norm, LEX.advanceStrong) || hasAny(norm, LEX.advanceWeak)) return "advance";
  if (hasAny(norm, LEX.work)) return "work";
  return null;
}

export const _internal = { DATE_WORDS, iso };
