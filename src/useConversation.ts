// The voice loop (PRD "Core user journey"):
//   tap Speak -> speak -> read-back -> "haan" saves / "nahi, teen sau" corrects -> read-back again
//   a missing field is asked for alone ("Kaunse ghar? Sharma, Verma ya Gupta?")
//   "Sharma ji ka kitna hua?" -> spoken payday answer
// Only confirmed entries reach the payday total. Money is never saved without a confirm.
//
// Safety rules added in v2:
//  - every user action starts a new "turn"; anything an older turn was waiting for (a cloud reply, a
//    transcript, a slow parse) is dropped when it arrives late, so it can never speak over a newer turn
//  - the microphone opens for an answer ONLY when the phone reported that the question played
//  - one draft saves exactly once (ids come from the draft id; concurrent confirms share one write);
//    "Saved" is shown only after the write succeeded; a failed write keeps the draft on screen
import { useCallback, useEffect, useRef, useState } from "react";
import { lookup, periodOf, type Choice } from "./lib/lookup";
import { batchPhrase, completeRow, isQuestion, mentions, moneyKind, nameKey, parseServices, sameName, serviceDate, type ServiceBatch } from "./lib/services";
import { saveServiceBatch, saveLedgerDraft, saveSalaryOnce, householdMonthEntries, householdMonthPayments } from "./lib/db";
import { resolve, withClarification, findParty, guessName, amountOf, type ConvContext, type Measure } from "./lib/assistant";
import { answerMoney, ledgerReadBack, partyLabel, type Insight, type LedgerDraft } from "./lib/answers";
import { openObligations, toPay as toPayFor } from "./lib/ledger";
import { answers as R, incomeTotalReply, spendTotalReply, dueNowAnswer, detail, DETAIL_WORDS, entryReadBack, householdReadBack, paymentReadBack, personUpdateReadBack, salaryReadBack, saved as S, spokenAnswer, voice as V } from "./lib/replies";
import { checkAnswer, diaryFacts, dueNow, savedToday, type Diary, type Facts } from "./lib/facts";
import { parseCommand, type Command } from "./lib/commands";
import { localized, money as moneyText } from "./lib/services";
import { normalize } from "./lib/normalize";
import { LEX, hasAny } from "./lib/lexicon";
import { isEmployer } from "./lib/types";
import { fromIso, iso, resolveDate } from "./lib/dates";
import type { ScreenLang, Draft, Household, HouseholdDraft, Lang } from "./lib/types";
import {
  answerYesNo, applyCorrection, findTasks, parseAmountAnswer, parseHouseholdAnswer, parseTypeAnswer, parseUtterance, parseYesNo,
} from "./lib/parser";
import { db, entriesBetween, entriesForMonth, newHousehold, paymentsForMonth, uid } from "./lib/db";
import {
  allTotalsPhrase, askHousehold, P, paydayPhrase, todayPhrase, type Phrase, type PhraseFn,
} from "./lib/phrases";
import { computePayday } from "./lib/payday";
import {
  listen, played, setMuted as setSpeechMuted, speak, speechSupported, stopSpeaking, tone, vibrate, type Listener, type PlayOutcome,
} from "./lib/speech";
import { recordWithSarvamRealtime } from "./lib/realtime";
import { needsCheck, plan } from "./lib/quality";
import { getKeys, llmParse, recordClip, recordWithSarvam, sarvamKeyterms } from "./lib/upgrades";
import { addNote, offlineMode, updateNote, wantsAnswer } from "./lib/notes";
import { reply as buildReply } from "./lib/replies";
import { agentDecide } from "./lib/decide";
import { addRequest, addStep, describeStep, fixDirection, monthlyRequest, oweDirection, personIn, planSteps, type AgentAction, type AgentState, type Step } from "./lib/agent";
import { billRule, creditRule } from "./lib/creditRules";
import { readReplyLock } from "./lib/replyLang";
import { creditByCustomer, enginesOf, SPEND_HEADS, spendHeadFor, spendPartyId, spendWhat, spendWhatFrom, INCOME_PARTY } from "./lib/categories";
import { getWorker } from "./lib/db";
import { credit as CR, agentSay } from "./lib/replies/credit";
import { requestSend } from "./lib/whatsapp";
import { podLink, setCallRoute } from "./lib/podLink";
import { spokenLanguage } from "./lib/spokenLang";
import { homeLang, SPOKEN_LANGS } from "./lib/langs";
import { purposesOf } from "./lib/purpose";
import { incomeNameFrom, isMoneyIn } from "./lib/moneyIn";
import { ownExpense, paidByHer } from "./lib/paidOwn";
import { askedTab, cleanItems, itemsText, itemsWithPrices, openTab, readShopSale, whenText } from "./lib/shopItems";
import { askedSpend, matchSpend } from "./lib/spendAsk";
import { beginTrial, finishTrial, getLab, setLab, LAB_DEFAULTS, labControls, logSpeechError, markDraft, onLabChange, pendingSummary, trialReply, wantAudio } from "./lib/lab";
import { b64ToBlob, canTapeBesideRecognizer, startTape } from "./lib/audio";
import { Echo as EchoNative, isNative } from "./native/echo";
import { takeNativeAudio } from "./native/speechShims";
import { monthKey } from "./lib/dates";
import { loadAll } from "./lib/records";
import { moneyTotals } from "./v4/totals";
import { draftComplete, ensureDraftId, saveDraftOnce } from "./lib/drafts";
import type { StrKey } from "./lib/i18n";
import { cloudLimited } from "./lib/cloud";
import { answerDirection, applyCheck, applyFix, directionOptions, DIR_OF, verifyTurn, type Ask, type Dir, type StepCheck, type TurnCheck, type VerifyContext } from "./lib/verify";
import { learnAlias, learnNotSame, type Candidate, type Person } from "./lib/names";
import { readAmount } from "./lib/amounts";
import { getNameMemory, logEvent, logUndo, saveUtterance, setNameMemory } from "./lib/audit";
import { logXRay, noteXRay, patchXRay, setXRay, xrayOn } from "./lib/xray";
import { askDirection, askPhrase, dirLabel, noDeleteAll, nothingToUndo, offTopic, undone, W6, withUndoHint } from "./lib/replies/check";
import { deleteEntry, deleteLedger, deletePayment, type DiaryEvent } from "./lib/db";
import { activeProfile, findProfile, listProfiles, MAX_PROFILES, profileName } from "./lib/profiles";
import { tasks as T } from "./lib/replies/tasks";
import { backupNow } from "./lib/cloudBackup";

export type Phase = "idle" | "listening" | "thinking" | "speaking";
export type Awaiting = "command" | "confirm" | "correction" | "household" | "amount" | "type" | "name" | "pay" | "party" | "direction";

export interface Turn {
  id: number;
  who: "me" | "app";
  text: string; // what she said, or the reply in her spoken language
  byLang?: Record<ScreenLang, string>; // the reply in every screen language
  kind?: "question" | "saved" | "error" | "answer" | "info";
  via?: "rules" | "llm";
}

export interface SalaryDraft {
  id: string;
  household_id: string;
  pay_month: string;
  amount: number;
  date: string;
  raw_text?: string;
}

export interface Pending {
  kind: "entry" | "household" | "services" | "ledger" | "salary";
  ledger?: LedgerDraft;
  open?: { id: string; left: number; amount: number; date: string }[]; // obligations a payment could settle
  salary?: SalaryDraft;
  batch?: ServiceBatch;
  draft?: Draft;
  hd?: HouseholdDraft;
  readBack: PhraseFn | null; // null while a field is still missing
}

export type VoiceStatus = "idle" | "loading" | "playing" | "done" | "unsure" | "failed" | "muted" | "interrupted";
export interface VoiceState {
  status: VoiceStatus;
  reason?: string;
}
export type SaveState = "idle" | "saving" | "saved" | "failed";
/** How the words of a turn were heard (Test lab). */
export interface TurnMeta {
  engine?: string; audio?: Blob | null; listenMs?: number; sttMs?: number; heard?: ScreenLang;
  /** Said earlier (a voice note kept with no internet): "aaj", "kal" in it are read from that moment. */
  at?: number;
  /** Heard with no internet by the phone's own listening: a new entry is kept for the call back (questions answered now). */
  offlineNote?: boolean;
}

/** The sentence being handled: her words, her voice (when the engine kept it), what the model proposed, the checks. */
interface TurnInfo { id: string; text: string; lang: ScreenLang; engine: string; audio: Blob | null; at: number; stored: boolean; actions?: AgentAction[]; check?: TurnCheck; agentMs?: number }
/** A step's check, with the action it was made from and the sentence it came from. */
type Checked = StepCheck & { action: AgentAction; turn: TurnInfo | null };
/** One save made by voice: what "undo" takes back. */
interface Committed { table: DiaryEvent["table"]; ids: string[]; label: string; at: number; card: string }
/** The card after a save: who, how much, which way, the new balance, and a big UNDO. */
export interface SavedCard {
  id: string; name: string; amount: number; dir: Dir;
  balance: number | null; balanceDir: "they_owe" | "i_owe" | null;
  /** Saved without a question (every check passed). */
  auto: boolean;
  /** Her sentence (and voice) behind it. */
  utteranceId: string | null;
  undone: boolean; at: number;
}

let turnId = 0;
const MIC_AUTO = "mh-mic-auto";
function readMicAuto(): boolean { try { return localStorage.getItem(MIC_AUTO) === "1"; } catch { return false; } }
function writeMicAuto(v: boolean) { try { localStorage.setItem(MIC_AUTO, v ? "1" : "0"); } catch { /* storage blocked */ } }
const OFFLINE = () => typeof navigator !== "undefined" && navigator.onLine === false;

export function voiceStateFrom(o: PlayOutcome): VoiceState {
  switch (o.result) {
    case "finished": return { status: "done" };
    case "timeout": return { status: o.started ? "unsure" : "failed", reason: o.reason };
    case "muted": return { status: "muted" };
    case "interrupted": return { status: "interrupted" };
    case "unavailable": return { status: "failed", reason: o.reason ?? "no-synth" };
    default: return { status: "failed", reason: o.reason };
  }
}

/** Short-lived conversation memory per scope ("real" diary / "demo"), kept while the app is open. */
interface Snapshot { turns: Turn[]; pending: Pending | null; awaiting: Awaiting; ctx: ConvContext; insight: Insight | null; clarify: string | null }
const SNAPSHOTS = new Map<string, Snapshot>();

const ASK_PARTY: PhraseFn = localized((l) => ({ en: "To whom?", hi: "किसको?", mr: "कोणाला?", kn: "ಯಾರಿಗೆ?", ta: "யாருக்கு?", te: "ఎవరికి?" }[l]), "hi");
const ASK_SETTLE: PhraseFn = localized((l) => ({ en: "Which amount to pay does this payment settle? Choose one below.", hi: "यह भुगतान किस बकाया में गिनूँ? नीचे चुनिए।", mr: "हा भरणा कोणत्या बाकीत धरू? खाली निवडा.", kn: "ಈ ಪಾವತಿ ಯಾವ ಕೊಡಬೇಕಾದ ಹಣವನ್ನು ತೀರಿಸುತ್ತದೆ? ಕೆಳಗೆ ಒಂದನ್ನು ಆರಿಸಿ.", ta: "இந்தப் பணம் எந்தக் கொடுக்க வேண்டிய தொகையைத் தீர்க்கிறது? கீழே ஒன்றைத் தேர்ந்தெடுங்கள்.", te: "ఈ చెల్లింపు ఏ ఇవ్వాల్సిన మొత్తాన్ని తీరుస్తుంది? కింద ఒకటి ఎంచుకోండి." }[l]), "hi");
const EK_AUR = /^\s*(?:ek aur|aur ek|one more|another one|another|add another|एक और|और एक|आणखी एक)\b[\s,]*(?:(?:add|jod|jodo|jod do|जोड़ो|जोडा)\s*(?:karo|kar do|kijiye|do|करो)?)?[\s,:।-]*/i;
// "how much" in her words: a question about someone's money
/** A question about her spending. */
const SPENT_WORDS = /\b(kharcha|kharch|kharche|kharchaa|spent|spend|spending|expense|expenses|lagaya|lage)\b|खर्च|ಖರ್ಚ|செலவ|ఖర్చ/i;
/** Money that came to her (not an expense): "mila", "received", "salary aayi"… */
const CAME_IN = /\b(mila|mile|mili|milaa|aaya|aayi|aaye|received|receive|got|salary|income|kamaya|kamai|jama)\b|मिला|मिले|मिली|आया|आई|आए|मिळाले|मिळाला|मिळाली|ಸಿಕ್ಕಿತು|ಸಿಕ್ಕಿದೆ|ಬಂತು|ಬಂದಿದೆ|கிடைத்தது|வந்தது|వచ్చింది|వచ్చాయి/i;
const NOT_A_NAME = /^(maine|main|mai|mujhe|mujhko|humne|hum|usko|isko|unko|inko|sabko|kisko|aaj|kal|parso|ghar|the|my|a|an|me|him|her|them|pay|buy|get|go|do|it|this|that|be|rupees?|rs)$/i;
/** Who she paid, if she said: "Ramesh ko", "Sharma ji ko", "to Ramesh", "रमेश को", "रमेशला", "ರಮೇಶ್‌ಗೆ", "ரமேஷுக்கு", "రమేష్‌కి". */
function paidTo(text: string): string | null {
  const pats = [
    /\b([a-z][a-z.]*(?:\s+(?:ji|bhai|bhaiya|didi|sir|madam|aunty|uncle|kaka|kaku|tai|anna|akka|amma))?)\s+(?:ko|ku)\b/i,
    /\bto\s+([a-z][a-z.]*(?:\s+(?:ji|bhai|sir|madam))?)\b/i,
    /([\u0900-\u097F]+(?:\s+जी)?)\s+को(?:\s|$)/,
    /([\u0900-\u097F]+?)(?:ला|ना)(?:\s|$)/,
    /([\u0C80-\u0CFF]+?)(?:\s*ಅವರಿಗೆ|ಗೆ)(?:\s|$)/,
    /([\u0B80-\u0BFF]+?)(?:\s*அவர்களுக்கு|க்கு|உக்கு)(?:\s|$)/,
    /([\u0C00-\u0C7F]+?)(?:\s*గారికి|కి|కు)(?:\s|$)/,
  ];
  for (const re of pats) {
    const m = text.match(re)?.[1]?.trim();
    if (!m || NOT_A_NAME.test(m) || spendHeadFor(m) !== "other" || /\d/.test(m)) continue;
    return m.charAt(0).toUpperCase() + m.slice(1);
  }
  return null;
}

/** "How much did I get / earn?", "salary kitna aaya?": a question about money in. */
const INCOME_ASKED = /\b(get|got|receive|received|earn|earned|income|salary)\b|सैलरी|पगार|ಸಂಬಳ|சம்பளம்|జీతం/i;
const HOW_MUCH = /kitna|kitne|kitni|how much|baaki|baki|hisaab|hisab|कितना|कितने|कितनी|बाकी|हिसाब|किती|हिशोब|ಎಷ್ಟ|ಬಾಕಿ|ಲೆಕ್ಕ|எவ்வளவு|பாக்கி|கணக்கு|ఎంత|బాకీ|లెక్క/iu;
// "Open it?" answered with "kholo" / "open" / "ತೆರೆ" (also as heard: "ತೇರಿ")
const OPEN_IT = /^(?:haan |ha |ok |han )?(?:kholo|khol do|kholiye|kholna|open|open it|show|dikhao|खोलो|खोल दो|खोलिए|दिखाओ|उघडा|उघड|दाखवा|ತೆರೆ|ತೆರೆಯಿರಿ|ತೆರೆಯಿ|ತೆರಿ|ತೇರಿ|ತೆಗಿ|ತೋರಿಸು|திற|திறங்க|திறக்கவும்|காட்டு|తెరువు|తెరవండి|తెరు|చూపించు)[.!।]?$/iu;
const BATCH_TOTAL = /\b(total|kul|sum|sab jod|sab jodo|jod do|jodo|kitna hua|kitne hue|kitna hai)\b|कुल|जोड़|एकूण|किती झाले/i;

/** What a voice command may do outside the conversation (provided by the app shell). */
export interface VoiceControls {
  navigate?: (hash: string) => void;
  setMuted?: (muted: boolean) => void;
  /** She chose the language she speaks and hears: keep it. */
  setSpoken?: (l: ScreenLang) => void;
  /** Screen language. English on screen = the app also listens in Indian English and answers in English. */
  screen?: ScreenLang;
  /** The voice runs the app too: the screen language, profiles, the demo diary. */
  setScreen?: (l: ScreenLang) => void;
  pickProfile?: (id: string) => Promise<void>;
  addProfile?: () => void;
  switchMode?: (m: "real" | "demo") => Promise<void>;
  mode?: "real" | "demo";
}

const SESSION_MAX_TURNS = 40; // a hands-free session never runs forever

/** A question about what is due ("kisko kitna dena baaki hai?", "who owes me?"), in any of her languages. */
const DUE_WORDS = /baa?ki|बाकी|बकाया|\bdue\b|\bowe|lena|लेना|dena|देना|शिल्लक|येणे|घेणे|ಬಾಕಿ|ಬರಬೇಕು|ಕೊಡಬೇಕು|பாக்கி|வர வேண்டும்|தர வேண்டும்|బాకీ|రావాలి|ఇవ్వాలి/i;

export function useConversation(spoken: ScreenLang, households: Household[], scope = "real", controls: VoiceControls = {}) {
  const snap = SNAPSHOTS.get(scope);
  const controlsRef = useRef(controls);
  controlsRef.current = controls;
  // Hands-free session: one tap starts it; the mic re-opens after every reply that played, until
  // "bas", 8 s of silence, a tap elsewhere, or a reply she could not have heard.
  const [session, setSessionState] = useState(false);
  const sessionRef = useRef(false);
  const sessionTurns = useRef(0);
  const lastPlayed = useRef(false);
  const fails = useRef(0); // consecutive turns not understood
  const voiceAction = useRef<"nav" | "mute" | null>(null); // set while a voice command changes route / mute
  const setSession = (on: boolean) => { sessionRef.current = on; setSessionState(on); if (on) sessionTurns.current = 0; };
  const ctxRef = useRef<ConvContext>(snap?.ctx ?? {});
  const clarifyRef = useRef<string | null>(snap?.clarify ?? null);
  const [insight, setInsightState] = useState<Insight | null>(snap?.insight ?? null);
  const insightRef = useRef<Insight | null>(snap?.insight ?? null);
  const setInsight = (i: Insight | null) => { insightRef.current = i; setInsightState(i); };
  const [choices, setChoices] = useState<Choice[]>([]);
  const choicesRef = useRef<Choice[]>([]);
  const offer = (options:Choice[]) => { choicesRef.current=options; setChoices(options); };
  const [micLang,setMicLang] = useState<ScreenLang>(spoken);
  const micLangRef = useRef<ScreenLang>(spoken);
  // The mic listens for HER language, never the screen's: an English screen does not make her speak English.
  // The mic listens in her chosen language. Only "Any (detect)" in Menu lets Sarvam detect it for every sentence.
  useEffect(()=>{micLangRef.current=spoken;setMicLang(spoken);},[spoken]);
  const [micAuto, setMicAutoState] = useState<boolean>(() => readMicAuto());
  const micAutoRef = useRef(micAuto);
  const chooseMicLang=(l:ScreenLang|"auto")=>{
    interrupt();
    const auto = l === "auto";
    micAutoRef.current = auto; setMicAutoState(auto); writeMicAuto(auto);
    if (!auto) chooseLanguage(l);
  };
  /** Every reply is spoken (and read back) in this language: her choice (her last sentence's, with that turned off). */
  const heardRef = useRef<ScreenLang>(spoken);
  const [phase, setPhaseState] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [turns, setTurns] = useState<Turn[]>(snap?.turns ?? []);
  const [pending, setPending] = useState<Pending | null>(snap?.pending ?? null);
  const [awaitingState, setAwaitingState] = useState<Awaiting>(snap?.awaiting ?? "command");
  const [voice, setVoice] = useState<VoiceState>({ status: "idle" });
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [notice, setNotice] = useState<StrKey | null>(null);
  const [lastAnswer, setLastAnswer] = useState<{ household_id: string | null; month: string } | null>(null);

  // Refs avoid stale closures inside async speech callbacks.
  const phaseRef = useRef<Phase>("idle");
  const awaiting = useRef<Awaiting>(snap?.awaiting ?? "command");
  const pendingRef = useRef<Pending | null>(snap?.pending ?? null);
  const hhRef = useRef(households);
  const langRef = useRef<Lang>(homeLang(spoken));
  const spokenRef = useRef<ScreenLang>(spoken);
  const listener = useRef<Listener | null>(null);
  const voiceMode = useRef(false); // true when the last input was spoken -> keep the loop hands-free
  const podTurn = useRef(false); // the last thing she said came through the Echo Pod
  const podListener = useRef<Listener | null>(null); // the current listen is the pod's (see startListening)
  const turnGen = useRef(0); // bumped by every user action; late results from older turns are ignored
  /** When the sentence was said: now, or a kept voice note's time (its "today" is that day). */
  const clockRef = useRef<number | null>(null);
  const turnNow = () => new Date(clockRef.current ?? Date.now());
  const sayGen = useRef(0);
  const confirmRetries = useRef(0);
  const lastQuestion = useRef<PhraseFn>(() => ({ display: "", speech: "" }));
  const lastSaid = useRef<PhraseFn | null>(null);
  const handleRef = useRef<(t: string, s: "voice" | "typed", g: number, meta?: TurnMeta) => Promise<void>>(async () => undefined);
  const trialRef = useRef<string | null>(null); // Test lab: the turn being logged
  const correctionAsks = useRef(0);
  const askRetries = useRef(0);
  const saving = useRef(false);
  const justSaved = useRef(false);
  const sourceRef = useRef<"voice" | "typed" | "manual">("voice");
  useEffect(() => { hhRef.current = households; }, [households]);
  useEffect(() => { langRef.current = homeLang(spoken); spokenRef.current = spoken; heardRef.current = spoken; }, [spoken]);
  // Keep this scope's memory so leaving the demo (or a page) and coming back restores the draft and context.
  useEffect(() => {
    SNAPSHOTS.set(scope, { turns, pending, awaiting: awaitingState, ctx: ctxRef.current, insight, clarify: clarifyRef.current });
  }, [scope, turns, pending, awaitingState, insight]);

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const setAwait = (a: Awaiting) => { awaiting.current = a; setAwaitingState(a); };
  const setPend = (p: Pending | null) => {
    offer([]);
    pendingRef.current = p;
    setPending(p);
    if (p) setSaveState((s) => (s === "saving" ? s : "idle"));
  };
  /** The last few lines, in English where there is one, for the agent's context. */
  const historyRef = useRef<{ who: "her" | "app"; text: string }[]>([]);
  const addTurn = (t: Omit<Turn, "id">) => {
    historyRef.current = [...historyRef.current.slice(-5), { who: t.who === "me" ? "her" : "app", text: (t.byLang?.en ?? t.text).slice(0, 160) }];
    setTurns((ts) => [...ts.slice(-30), { ...t, id: ++turnId }]);
  };
  /** More actions from one sentence ("Ramesh ne 500 liye aur Suresh ne 200 diye"), run after the one on screen. */
  const agentQueue = useRef<Step[]>([]);
  const agentNext = useRef<(() => Promise<void>) | null>(null);
  /** The agent already read this sentence: the older one-shot parser is not asked again. */
  const agentTried = useRef(false);
  // ---- propose -> verify -> commit (verify.ts)
  const turnRef = useRef<TurnInfo | null>(null);
  /** The sentence that made the record on screen: its receipt is kept when the record is saved. */
  const recordTurn = useRef<TurnInfo | null>(null);
  const checks = useRef(new WeakMap<Step, Checked>());
  /** Armed by runStep for a checked step: at its read-back, save at once or ask only the unsure part. */
  const readBackHook = useRef<((fn: PhraseFn) => Promise<boolean>) | null>(null);
  /** The save being made was not asked about: "galat ho to undo boliye" goes after it. */
  const undoHint = useRef(false);
  /** The voice's saves, newest last ("undo" takes back the newest). */
  const committed = useRef<Committed[]>([]);
  const [savedCard, setSavedCard] = useState<SavedCard | null>(null);
  const bump = () => ++turnGen.current;
  /** Hindi or Marathi for phrases that exist only in those two: her last language (English -> her own). */
  const lang = (): Lang => (heardRef.current === "en" ? langRef.current : heardRef.current);
  /** Language for a read-back: the language she is speaking now (set once per turn by spokenLanguage, and kept
   *  until she clearly speaks another one). Never re-guessed from loanwords: "advance" in Kannada is Kannada. */
  const replyLangOf = (_raw?: string): ScreenLang => heardRef.current;
  /** Households the voice can match: real ones first, so a demo "Sharma ji" never wins over hers. */
  const voiceHouseholds = () => [...hhRef.current].sort((a, b) => Number(!!a.demo) - Number(!!b.demo));

  /** She chose a language herself (Menu, or by asking): it holds from now on and is remembered. */
  const chooseLanguage = (l: ScreenLang) => {
    spokenRef.current = l; langRef.current = homeLang(l); heardRef.current = l;
    micLangRef.current = l; setMicLang(l);
    controlsRef.current.setSpoken?.(l);
  };
  /** The language to answer in about words that were heard earlier (a kept voice note). */
  const answerIn = (heard?: ScreenLang): ScreenLang => (readReplyLock() ? spokenRef.current : heard ?? heardRef.current);

  /** Speak one reply through the shared playback path and show it in every screen language. */
  const say = useCallback(async (fn: PhraseFn, kind: Turn["kind"] = "info", via?: Turn["via"], opts: { log?: boolean } = {}): Promise<PlayOutcome> => {
    const l = lang();
    const ph = fn(l);
    lastSaid.current = fn;
    trialReply(trialRef.current, { text: ph.display, kind, via });
    if (opts.log !== false) {
      const byLang = inEveryLang(fn, l, ph);
      addTurn({ who: "app", text: ph.display, byLang, kind, via });
    }
    if (kind === "saved") { tone("saved"); vibrate([40, 40, 80]); }
    if (kind === "error") tone("error");
    setPhase("speaking");
    setVoice({ status: "loading" });
    const mine = ++sayGen.current;
    // Spoken in the language she spoke, whatever the screen shows: a reply built for one language keeps it;
    // a general one is said in English when she spoke English, else in her Hindi or Marathi.
    const english = !ph.speechLang && heardRef.current === "en";
    const o = await speak(english ? ph.en ?? ph.display : ph.speech, english ? "en" : ph.speechLang ?? l, { onStart: () => { if (mine === sayGen.current) setVoice({ status: "playing" }); } });
    if (mine === sayGen.current) setVoice(voiceStateFrom(o)); // an older reply never overwrites a newer one's status
    if (mine === sayGen.current) lastPlayed.current = played(o);
    if (mine === sayGen.current && phaseRef.current === "speaking") setPhase("idle");
    return o;
  }, []);

  // ---------------------------------------------------------------- listening

  const micProblem = (code: string, engine = "mic", audio?: Promise<Blob | null> | Blob | null) => {
    // Test lab: a turn where no words came back is logged too, with its recording when there is one.
    void Promise.resolve(audio ?? null).then((a) => logSpeechError({ text: "", source: "mic", engine, lang: micLangRef.current, awaiting: awaiting.current, error: cloudLimited() ? "daily-limit" : code, audio: a }));
    listener.current = null;
    voiceMode.current = false;
    setInterim("");
    setPhase("idle");
    // The server's Sarvam calls for today are used up: say so (not "no internet"); the next try uses the phone.
    if (cloudLimited()) {
      setNotice("cloudLimit");
      tone("error");
      setSession(false);
      void say(V.cloudLimit(heardRef.current), "error");
      return;
    }
    const key: StrKey =
      code === "not-allowed" || code === "service-not-allowed" || code === "NotAllowedError" ? "micDenied"
        : code === "network" || code === "offline" ? "micNetwork"
          : code === "audio-capture" || code === "NotFoundError" ? "micNoDevice"
            // The phone's recognizer has no offline pack for this language (no internet, pack not downloaded).
            : code === "language-unavailable" || code === "language-not-supported" ? "micOfflinePack"
            : code === "timeout" ? "cloudSlow"
              : code === "unsupported" ? "micNone" : "cloudSlow";
    setNotice(key);
    tone("error");
    setSession(false);
    if (key === "micNetwork") void say(V.offline(heardRef.current), "error");
  };

  /**
   * The language Sarvam listens in. Normally it finds the language itself ("auto"), but a short answer to the
   * app's question ("ಹತ್ತು ಸಾವಿರ", "ಹೌದು") is too short for that: it came back as Hindi gibberish. So an answer
   * is heard in the language of the conversation (Kannada, Tamil, Telugu, Marathi; Hindi and English are found fine).
   */
  const listenLang = useCallback((purpose: Awaiting = awaiting.current): ScreenLang | "auto" => {
    if (!micAutoRef.current) return micLangRef.current;
    const h = heardRef.current;
    return purpose !== "command" && (h === "kn" || h === "ta" || h === "te" || h === "mr") ? h : "auto";
  }, []);

  const noSpeechMsFor = (purpose: Awaiting) => (purpose === "confirm" ? 5000 : 8000);
  /** The next listen uses the phone's own listening even with no internet ("Add now" on a kept note). */
  const liveOnce = useRef(false);
  /** While the app is "calling" her about her notes, the call hears her first ("I forgot", "play it"). */
  const interceptRef = useRef<((text: string) => Promise<boolean>) | null>(null);

  /** The phone's own listening can't work offline here (no language pack): record her voice instead. */
  const recognizerDown = useRef(false);

  /**
   * No internet, a new entry: her recording (and the phone's own reading of it, when there is one) is kept on the
   * phone; she hears "noted, I'll call you back". With a recording, Sarvam writes it out properly once online.
   */
  const keepNote = async (audio: Blob | null, by: "mic" | "pod", text?: string) => {
    await addNote({ profileId: activeProfile().id, at: Date.now(), audio, text, heard: heardRef.current, lang: heardRef.current, stt: listenLang("command"), by, state: audio ? "waiting" : "ready" });
    setPhase("idle");
    voiceMode.current = false;
    await say(V.kept(heardRef.current), "info");
  };
  /* (older wording, kept for reference in translations review)
    await say(buildReply((x, sp) => ({
      en: "No internet right now. I have kept what you said. When the internet is back, I will call you to check it.",
      hi: sp ? "अभी इंटरनेट नहीं है। आपकी बात मैंने रख ली है। इंटरनेट आते ही मैं आपको कॉल करके पूछ लूँगा।" : "Abhi internet nahi hai. Aapki baat maine rakh li hai. Internet aate hi main aapko call karke poochh lunga.",
      mr: "आत्ता इंटरनेट नाही. तुम्ही सांगितलेलं मी ठेवलं आहे. इंटरनेट आल्यावर मी कॉल करून विचारेन.",
      kn: "ಈಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ನೀವು ಹೇಳಿದ್ದನ್ನು ಇಟ್ಟುಕೊಂಡಿದ್ದೇನೆ. ಇಂಟರ್ನೆಟ್ ಬಂದ ತಕ್ಷಣ ಕಾಲ್ ಮಾಡಿ ಕೇಳುತ್ತೇನೆ.",
      ta: "இப்போது இணையம் இல்லை. நீங்கள் சொன்னதை வைத்திருக்கிறேன். இணையம் வந்ததும் அழைத்துக் கேட்கிறேன்.",
      te: "ఇప్పుడు ఇంటర్నెట్ లేదు. మీరు చెప్పింది దాచి ఉంచాను. ఇంటర్నెట్ రాగానే కాల్ చేసి అడుగుతాను.",
    })[x], heardRef.current), "info");
  */

  const startListening = useCallback(async (purpose: Awaiting = awaiting.current) => {
    if (listener.current) return;
    const g = bump();
    stopSpeaking(); // stops browser AND cloud audio before the mic opens
    setAwait(purpose);
    voiceMode.current = true;
    setNotice(null);
    setInterim("");
    // The last thing she said came through the Echo Pod: hear the answer through the pod as well.
    const pl = podTurn.current ? podLink() : null;
    if (pl) {
      setPhase("listening");
      const ok = await pl.listen(purpose === "confirm" ? 5000 : 8000).catch(() => false);
      if (g !== turnGen.current) { if (ok) pl.abort(); return; }
      if (ok) {
        const h: Listener = { stop: () => { setPhase("thinking"); pl.stop(); }, abort: () => pl.abort() };
        listener.current = h;
        podListener.current = h;
        return;
      }
      podTurn.current = false; // the pod is gone: the phone mic takes over
    }
    const l = micLangRef.current;
    // No internet: the website cannot listen (Chrome's recogniser is online only), but the Android app asks the
    // phone's own recogniser to work offline (its downloaded language pack). Sarvam is skipped: it needs the network.
    const offline = OFFLINE();
    // No internet and a new sentence: the phone's own listening writes it; a question is answered at once from the
    // records, a new entry is kept (with her voice) and read back in a "call" when the internet returns - unless she
    // chose "write it now" (Settings) or tapped "Add now". Where the phone can't listen offline (the website, or no
    // language pack), her voice is recorded and kept as it is.
    const live = liveOnce.current;
    liveOnce.current = false;
    const noteMode = offline && !live && purpose === "command" && !pendingRef.current && offlineMode() === "later";
    if (noteMode && (!isNative() || recognizerDown.current)) {
      const lab = labControls();
      tone("listen");
      vibrate(30);
      setPhase("listening");
      try {
        const rec = await recordClip({
          onDone: (audio, heardSpeech) => {
            if (g !== turnGen.current) return;
            listener.current = null;
            if (!heardSpeech) { setPhase("idle"); return; }
            void keepNote(audio, "mic");
          },
        }, lab.silenceMs, noSpeechMsFor(purpose));
        if (g !== turnGen.current) { rec?.abort(); return; }
        if (rec) { listener.current = { stop: () => { setPhase("thinking"); rec.stop(); }, abort: rec.abort }; return; }
      } catch { /* no recorder in this web view: the phone's own listening below */ }
      setPhase("idle");
    }
    if (offline && !isNative()) return micProblem("offline"); // buttons still work
    const keys = await getKeys();
    if (g !== turnGen.current) return;
    const noSpeechMs = noSpeechMsFor(purpose);
    const lab = labControls(); // Test lab: engine choice and pause length (defaults unless test mode is on)
    const t0 = Date.now();

    if (keys.sarvam && !offline && lab.stt !== "phone" && plan().stt === "realtime" && typeof WebSocket !== "undefined") {
      // Best mode: Sarvam realtime. Words appear while she speaks; falls back to one upload by itself.
      try {
        tone("listen");
        setPhase("listening");
        const endMs = lab.silenceMs !== LAB_DEFAULTS.silenceMs ? lab.silenceMs : plan().endMs;
        const rec = await recordWithSarvamRealtime(listenLang(purpose), keys, {
          onPartial: (t) => { if (g === turnGen.current) setInterim(t); },
          onFinal: (text, audio, sttMs, engine, heard) => {
            if (g !== turnGen.current) return;
            listener.current = null;
            setInterim("");
            setPhase("thinking"); // "" (nothing said) is handled like the other engines: ask again or stop
            void handleRef.current(text, "voice", g, { engine, audio, listenMs: Date.now() - t0, sttMs, heard }).then(() => rearm(g));
          },
          onError: (e, audio) => { if (g === turnGen.current) micProblem(e, "sarvam-rt", audio); },
        }, { endMs, noSpeechMs, keyterms: sarvamKeyterms(hhRef.current) });
        if (g !== turnGen.current) { rec?.abort(); return; }
        if (rec) {
          listener.current = { stop: () => { setPhase("thinking"); rec.stop(); }, abort: rec.abort };
          return;
        }
      } catch (err) {
        const name = (err as { name?: string })?.name ?? "";
        // In the app a refused web-view mic still leaves Android's own recognizer: use that instead.
        if ((name === "NotAllowedError" && !isNative()) || name === "NotFoundError") return micProblem(name, "sarvam-rt");
        /* otherwise try the upload path below */
      }
    }
    if (keys.sarvam && !offline && lab.stt !== "phone") {
      try {
        tone("listen");
        setPhase("listening");
        const rec = await recordWithSarvam(listenLang(purpose), keys, {
          onFinal: (text, audio, sttMs, heard) => {
            if (g !== turnGen.current) return;
            listener.current = null;
            setPhase("thinking");
            void handleRef.current(text, "voice", g, { engine: "sarvam", audio, listenMs: Date.now() - t0, sttMs, heard }).then(() => rearm(g));
          },
          onError: (e, audio) => { if (g === turnGen.current) micProblem(e, "sarvam", audio); },
        }, lab.silenceMs, sarvamKeyterms(hhRef.current));
        if (g !== turnGen.current) { rec?.abort(); return; }
        if (rec) {
          listener.current = { stop: () => { setPhase("thinking"); rec.stop(); }, abort: rec.abort };
          return;
        }
      } catch (err) {
        const name = (err as { name?: string })?.name ?? "";
        if ((name === "NotAllowedError" && !isNative()) || name === "NotFoundError") return micProblem(name, "sarvam");
        /* otherwise fall through to the browser (or Android) recogniser */
      }
    }
    if (!speechSupported()) return micProblem("unsupported");
    const native = isNative();
    const engine = native ? "android" : "browser";
    // Test lab: keep the recording. Website: a side recorder (not on Android Chrome, whose recognizer
    // needs the mic to itself). App: the native side records and sends it with the result.
    const tape = wantAudio() && !native && canTapeBesideRecognizer() ? await startTape() : null;
    if (g !== turnGen.current) { tape?.abort(); return; }
    const recording = (): Promise<Blob | null> | Blob | null => {
      if (tape) return tape.stop();
      const b = native && (wantAudio() || noteMode) ? takeNativeAudio() : null;
      return b ? b64ToBlob(b, "audio/wav") : null;
    };
    // Kept for the call back: the phone keeps her voice beside its own listening (Android 13+).
    if (native) await EchoNative.setOptions({ capturePhone: noteMode || (wantAudio() && getLab().phoneMicAudio) }).catch(() => undefined);
    if (g !== turnGen.current) return;
    tone("listen");
    vibrate(30);
    setPhase("listening");
    const lis = listen(l, {
      onInterim: (t) => { if (g === turnGen.current) setInterim(t); },
      onFinal: (t) => {
        if (g !== turnGen.current) { tape?.abort(); return; }
        listener.current = null;
        setInterim("");
        tone("stop");
        void Promise.resolve(recording()).then((audio) => handleRef.current(t, "voice", g, { engine, audio, listenMs: Date.now() - t0, offlineNote: noteMode })).then(() => rearm(g));
      },
      onError: (code) => {
        if (g !== turnGen.current) { tape?.abort(); return; }
        // No offline listening on this phone: from now on her voice is recorded and kept; she says it once more.
        if (noteMode && ["network", "offline", "server", "language-unavailable", "language-not-supported"].includes(code)) {
          recognizerDown.current = true;
          listener.current = null;
          setInterim("");
          setPhase("idle");
          void say(V.keepAgain(heardRef.current), "question").then((o) => { if (played(o) && g === turnGen.current) void startListening("command"); });
          return;
        }
        micProblem(code, engine, recording());
      },
    }, { silenceMs: lab.silenceMs, noSpeechMs });
    listener.current = lis ? { stop: lis.stop, abort: () => { tape?.abort(); lis.abort(); } } : null;
    if (!lis) tape?.abort();
    if (!listener.current && phaseRef.current === "listening") setPhase("idle");
  }, []);

  const stopListening = useCallback(() => {
    listener.current?.stop();
  }, []);

  /** Speak a question, then - in voice mode, and only if the phone reported it played - listen for the answer. */
  const ask = useCallback(async (fn: PhraseFn, next: Awaiting) => {
    // A record the checks passed is saved here instead of read back; one unsure part is asked alone (verify.ts).
    const hook = readBackHook.current;
    readBackHook.current = null;
    if (hook && next === "confirm" && (await hook(fn))) return;
    setAwait(next);
    lastQuestion.current = fn;
    const g = turnGen.current;
    const o = await say(fn, "question");
    if (g !== turnGen.current) return; // a newer action took over
    if (!played(o)) {
      if (o.result !== "interrupted" && o.result !== "muted") tone("question");
      voiceMode.current = false; // never open the mic for a question she may not have heard
      return;
    }
    if (voiceMode.current) void startListening(next);
  }, [say, startListening]);

  // ---------------------------------------------------------------- saving

  /** "save it", "haan haan", "ok ok": nothing but a yes. */
  const isPlainYes = (t: string): boolean => {
    const n = normalize(t);
    const words = n.split(" ").filter(Boolean);
    return LEX.confirm.includes(n) || (words.length > 0 && words.length <= 4 && words.every((w) => LEX.confirm.includes(w)));
  };

  const confirmPending = useCallback(async () => {
    // Saving never moves her to another page: a page change queued with this record is dropped (spoken or tapped).
    agentQueue.current = agentQueue.current.filter((s) => s.kind !== "open");
    await confirmPendingCore();
    // Saved: the next action from the same sentence, if any.
    if (!pendingRef.current && agentQueue.current.length) await agentNext.current?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const confirmPendingCore = useCallback(async () => {
    const p = pendingRef.current;
    if (!p || saving.current) return; // double tap / voice + tap overlap: the first one wins
    const l = lang();
    bump();
    listener.current?.abort();
    listener.current = null;
    stopSpeaking();
    voiceMode.current = false;
    if (p.kind === "ledger" && p.ledger) {
      const d = p.ledger;
      if (!(d.amount && d.amount > 0) || (!d.party_id && !d.party_name)) return;
      saving.current = true;
      setSaveState("saving");
      let row;
      try {
        row = await saveLedgerDraft({ id: d.id, kind: d.kind, party_id: d.party_id, new_party_name: d.party_id && !d.party_id.startsWith("spend-") ? null : d.party_name, note: d.note, amount: d.amount, date: d.date, label: d.label, label_en: d.label_en, no_person: d.no_person, settles: d.settles, raw_text: d.raw_text, language: d.language, source: sourceRef.current });
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error"); // the draft stays on screen
        return;
      }
      saving.current = false;
      void markDraft(d.id, "saved");
      justSaved.current = true;
      if (d.kind !== "payment_in") ctxRef.current = { partyId: row.party_id, partyName: d.party_name, measure: d.kind === "obligation" ? "to_pay" : "paid_out", period: "", lang: d.language, at: Date.now() };
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const left = toPayFor(await db.ledger.where("party_id").equals(row.party_id).toArray(), row.party_id);
      const who = { h: (await db.households.get(row.party_id)) ?? undefined, name: d.party_name ?? "?" };
      await afterSave({ table: "ledger", ids: [row.id], name: ((row.party_id.startsWith("spend-") || row.kind === "payment_in") && spendWhat(row)) || who.h?.display_name || d.party_name || "?", amount: d.amount, dir: d.kind === "obligation" ? "i_owe" : d.kind === "payment_in" ? "in" : "out", balance: left.recorded ? left.left : null, balanceDir: left.left > 0 ? "i_owe" : null });
      await savedSay(left.recorded ? S.ledger(who, left.left, d.language) : S.plain(d.language));
      return;
    }
    if (p.kind === "salary" && p.salary) {
      saving.current = true;
      setSaveState("saving");
      try {
        await saveSalaryOnce({ id: p.salary.id, household_id: p.salary.household_id, pay_month: p.salary.pay_month, date: p.salary.date, amount: p.salary.amount, note: "hisaab barabar", ...(p.salary.raw_text ? { raw_text: p.salary.raw_text } : {}) });
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error");
        return;
      }
      saving.current = false;
      void markDraft(p.salary.id, "saved");
      justSaved.current = true;
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      await afterSave({ table: "payments", ids: [p.salary.id], name: hhRef.current.find((h) => h.id === p.salary!.household_id)?.display_name ?? "?", amount: p.salary.amount, dir: "in", ...(await dueOf(p.salary.household_id)) });
      await savedSay(S.plain(replyLangOf("")));
      return;
    }
    if (p.kind === "services" && p.batch) {
      if (!p.batch.date || !p.batch.rows.every(completeRow)) return;
      saving.current=true;
      setSaveState("saving");
      try {
        await saveServiceBatch(p.batch);
      } catch {
        setSaveState("failed");
        await say(x=>P.saveFailed[x],"error");
        return;
      } finally { saving.current=false; }
      void markDraft(p.batch.id, "saved");
      justSaved.current = true;
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const one = p.batch.rows.length === 1 ? p.batch.rows[0] : null;
      const ids = p.batch.rows.map((_, i) => `${p.batch!.id}/${i}`);
      const got = p.batch.rows.reduce((a, r) => a + (r.received ?? 0), 0);
      const price = p.batch.rows.reduce((a, r) => a + (r.charged ?? 0), 0);
      // What this customer owes her now, from the whole credit book.
      const c = one ? creditByCustomer(await db.services.toArray()).find((x) => x.key === nameKey(one.name)) : undefined;
      await afterSave({ table: "services", ids, name: one ? one.name : `${p.batch.rows.length} ×`, amount: got || price, dir: got ? "in" : "they_owe", balance: c ? c.left : null, balanceDir: c && c.left > 0 ? "they_owe" : null });
      if (p.batch.credit && one) {
        ctxRef.current = { ...ctxRef.current, partyId: null, partyName: one.name, at: Date.now() };
        await savedSay(CR.saved(one.name, c?.left ?? 0, p.batch.language));
        return;
      }
      await savedSay(x=>P.saved[x]);
      return;
    }
    if (p.kind === "entry" && p.draft) {
      if (!draftComplete(p.draft)) { setNotice(p.draft.household_id ? "missingAmount" : "chooseHouse"); return; }
      saving.current = true;
      setSaveState("saving");
      const d = ensureDraftId(p.draft);
      try {
        await saveDraftOnce(d, { source: sourceRef.current, confirmed: true, language: l });
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error"); // the draft stays on screen
        return;
      }
      saving.current = false;
      void markDraft(d.id, "saved");
      justSaved.current = true;
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const rl = replyLangOf(d.raw_text);
      await afterSave({ table: "entries", ids: [d.id!], name: hhRef.current.find((h) => h.id === d.household_id)?.display_name ?? d.household_guess ?? "?", amount: d.type === "advance" || d.type === "extra" ? d.amount ?? 0 : 0, dir: d.type === "advance" ? "in" : "they_owe", ...(d.household_id ? await dueOf(d.household_id) : { balance: null, balanceDir: null }) });
      if (d.type === "advance" && d.household_id) {
        const month = d.date.slice(0, 7);
        const total = (await householdMonthEntries(d.household_id, month)).filter((e) => e.type === "advance" && e.confirmed && !e.deleted).reduce((a, e) => a + e.amount, 0);
        await savedSay(S.advance(total, rl));
      } else await savedSay(S.plain(rl));
    } else if (p.kind === "household" && p.hd) {
      saving.current = true;
      setSaveState("saving");
      const hd = p.hd;
      const before = hd.id ? hhRef.current.find((x) => x.id === hd.id) : undefined;
      if (before) {
        try {
          await db.households.update(before.id, { monthly_pay: hd.monthly_pay ?? before.monthly_pay, aliases: hd.aliases, agreed_tasks: hd.agreed_tasks, ...(hd.role ? { role: hd.role } : {}), ...(hd.collect ? { collect: true } : {}) });
          ctxRef.current = { partyId: before.id, partyName: before.display_name, lang: lang(), at: Date.now() };
        } catch {
          saving.current = false;
          setSaveState("failed");
          void say((x) => P.saveFailed[x], "error");
          return;
        }
        saving.current = false;
        void markDraft(hd.id, "saved");
        justSaved.current = true;
        setPend(null);
        setSaveState("saved");
        setAwait("command");
        await say(S.personUpdated(before.display_name, replyLangOf("")), "saved");
        return;
      }
      try {
        const h = newHousehold(hd.display_name, hd.monthly_pay ?? 0, {
          id: hd.id ?? uid("h"), ...(hd.aliases.length ? { aliases: hd.aliases } : {}), agreed_tasks: hd.agreed_tasks, allowed_leave_days: hd.allowed_leave_days,
          ...(hd.role === "person" ? { role: "person" as const, agreed_tasks: [] } : {}), ...(hd.collect ? { collect: true, agreed_tasks: [] } : {}),
        });
        await db.households.put(h);
        ctxRef.current = { partyId: h.id, partyName: h.display_name, lang: lang(), at: Date.now() };
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error");
        return;
      }
      saving.current = false;
      void markDraft(hd.id, "saved");
      justSaved.current = true;
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      await say(S.household(hd.display_name, replyLangOf("")), "saved");
    }
  }, [say]);

  const cancelPending = useCallback(async () => {
    agentQueue.current = []; // "nahi" cancels what is left of the sentence too
    const was = pendingSummary(pendingRef.current, hhRef.current);
    void markDraft(was?.draftId, "cancelled");
    bump();
    listener.current?.abort();
    listener.current = null;
    voiceMode.current = false;
    setPend(null);
    setAwait("command");
    await say((x) => P.cancelled[x], "info");
  }, [say]);

  /** No answer twice: leave it on screen, unconfirmed, with a tap-to-confirm button. */
  const leaveUnconfirmed = useCallback(async () => {
    const p = pendingRef.current;
    if (p?.kind === "entry" && p.draft && draftComplete(p.draft)) {
      try {
        await saveDraftOnce(ensureDraftId(p.draft), { source: sourceRef.current, confirmed: false, language: lang() });
        setPend(null);
      } catch { /* keep it pending on screen */ }
    }
    setAwait(p?.batch ? "confirm" : "command");
    voiceMode.current = false;
    await say((x) => P.leftUnsaved[x], "question");
  }, [say]);

  // ---------------------------------------------------------------- the dialogue

  const readBackDraft = useCallback(async (draft: Draft) => {
    const d = ensureDraftId(draft);
    if (d.type === "advance" && d.household_id) ctxRef.current = { ...ctxRef.current, partyId: d.household_id, partyName: hhRef.current.find((h) => h.id === d.household_id)?.display_name, measure: "advance_in", at: Date.now() };
    const fn: PhraseFn = entryReadBack(d, { h: hhRef.current.find((h) => h.id === d.household_id), name: d.household_guess ?? "?" }, new Date(), replyLangOf(d.raw_text));
    setPend({ kind: "entry", draft: d, readBack: fn });
    confirmRetries.current = 0;
    await ask(fn, "confirm");
  }, [ask]);

  /** All required fields found -> read back. A field missing -> ask for that field only. */
  const completeDraft = useCallback(async (draft: Draft) => {
    const d = ensureDraftId(draft);
    if (!d.household_id) {
      setPend({ kind: "entry", draft: d, readBack: null });
      return ask((x) => askHousehold(voiceHouseholds(), x, d.household_guess), "household");
    }
    if (!d.type) {
      setPend({ kind: "entry", draft: d, readBack: null });
      return ask((x) => P.askType[x], "type");
    }
    if ((d.type === "advance" || d.type === "extra") && d.amount == null) {
      setPend({ kind: "entry", draft: d, readBack: null });
      return ask((x) => P.askAmount[x], "amount");
    }
    askRetries.current = 0;
    return readBackDraft(d);
  }, [ask, readBackDraft]);

  const completeHousehold = useCallback(async (input: HouseholdDraft) => {
    const hd = input.id ? input : { ...input, id: uid("h") };
    if (!hd.display_name) { setPend({ kind: "household", hd, readBack: null }); return ask((x) => P.askName[x], "name"); }
    // The same person in any script ("Abhishek" = "अभिषेक" = "ಅಭಿಷೇಕ್") is never added twice.
    const same = hhRef.current.find((h) => h.id !== hd.id && [h.display_name, ...h.aliases].some((n) => sameName(n, hd.display_name)));
    if (same) {
      // New details for someone already there ("Abhishek tenant hai, 10000 mahina"): update them, after her yes.
      const rent = !!hd.collect || (!!same.collect && isEmployer(same));
      const newPay = hd.monthly_pay != null && hd.monthly_pay > 0 && hd.monthly_pay !== same.monthly_pay;
      if (newPay || (hd.collect && !same.collect)) {
        const pay = hd.monthly_pay != null && hd.monthly_pay > 0 ? hd.monthly_pay : same.monthly_pay;
        const upd: HouseholdDraft = {
          id: same.id, display_name: same.display_name, monthly_pay: pay, agreed_tasks: rent ? [] : same.agreed_tasks, allowed_leave_days: same.allowed_leave_days,
          aliases: [...new Set([...same.aliases, hd.display_name.toLowerCase(), ...hd.aliases])].filter((a) => a && a !== same.display_name.toLowerCase()),
          role: hd.collect || isEmployer(same) ? "employer" : "person", ...(rent ? { collect: true } : {}),
        };
        const fn = personUpdateReadBack(same.display_name, pay, rent ? "rent" : "pay", replyLangOf(""));
        setPend({ kind: "household", hd: upd, readBack: fn });
        confirmRetries.current = 0;
        return ask(fn, "confirm");
      }
      setPend(null);
      setAwait("command");
      return exists(same.id, same.display_name);
    }
    if (hd.monthly_pay == null) { setPend({ kind: "household", hd, readBack: null }); return ask((x) => P.askPay[x], "pay"); }
    const fn: PhraseFn = householdReadBack(hd.display_name, hd.monthly_pay, replyLangOf(""));
    setPend({ kind: "household", hd, readBack: fn });
    confirmRetries.current = 0;
    return ask(fn, "confirm");
  }, [ask]);

  const reviewBatch = async (batch:ServiceBatch, read=true) => {
    const fn=batchPhrase(batch);
    setPend({kind:"services",batch,readBack:fn});
    setAwait("confirm");
    lastSaid.current=fn;
    if(read) await ask(fn,"confirm");
  };
  /** "Mehta House is already in your diary." + an Open choice. Never creates a duplicate. */
  const exists = async (id: string, name: string) => {
    const h = hhRef.current.find((x) => x.id === id);
    const fn = localized((l) => ({ en: `${name} is already in your diary. Open it?`, hi: `${partyLabel(h, "hi", name)} पहले से आपकी डायरी में है। खोलूँ?`, mr: `${partyLabel(h, "mr", name)} आधीच तुमच्या वहीत आहे. उघडू?`, kn: `${name} ಈಗಾಗಲೇ ನಿಮ್ಮ ಡೈರಿಯಲ್ಲಿದೆ. ತೆರೆಯಲಾ?`, ta: `${name} ஏற்கனவே உங்கள் டைரியில் உள்ளது. திறக்கட்டுமா?`, te: `${name} ఇప్పటికే మీ డైరీలో ఉంది. తెరవనా?` }[l]), lang());
    offer([{ label: `↗ ${name}`, phrase: fn, run: async () => { window.location.hash = `#/people/${encodeURIComponent(id)}`; } }]);
    ctxRef.current = { ...ctxRef.current, partyId: id, partyName: name, at: Date.now() };
    setInsight(null);
    await say(fn, "answer");
  };

  const ledgerPending = (d: LedgerDraft, open: Pending["open"], readBackFn: PhraseFn | null) => {
    setPend({ kind: "ledger", ledger: d, open, readBack: readBackFn });
  };

  /** Asks for whatever one fact is missing, picks the obligation a payment settles, then reads back. */
  const completeLedger = async (input: LedgerDraft): Promise<void> => {
    const d = { ...input };
    // Income diary: money she paid is an expense under a head (Rent, Ration…), with who got it kept as a
    // note, never a person she owes ("gave 1000 rent to Ramesh" goes into Rent, and into today's spending).
    if (d.kind === "payment_out" && !d.party_id?.startsWith("spend-")) {
      const engines = enginesOf(await getWorker());
      if (engines.size === 1 && engines.has("spend")) {
        const said = (d.party_name ?? "").trim();
        const known = d.party_id ? hhRef.current.find((h) => h.id === d.party_id)?.display_name : undefined;
        const head = spendHeadFor(`${d.label} ${said} ${d.raw_text}`);
        d.note = known ?? (said && spendHeadFor(said) === "other" && !/^(kharcha|kharch|kharche|expense|expenses|spend|spent|other|aur kuch)$/i.test(said) ? said : "");
        d.party_id = spendPartyId(head);
        d.party_name = SPEND_HEADS.find((x) => x.id === head)?.name.en ?? head;
        // What it was for, in her words. The AI's wording is used when she really said it; else it is the English.
        const ai = spendWhat(d), own = spendWhatFrom(d.raw_text, paidTo(d.raw_text));
        const heard = !!ai && d.raw_text.toLowerCase().includes(ai.toLowerCase());
        const what = heard ? ai : own || ai;
        d.label_en = d.label_en ?? (ai && !heard && own ? ai : undefined);
        if (d.note.toLowerCase() === what.toLowerCase()) d.note = "";
        d.label = what || "spend";
        d.settles = null;
      }
    }
    if (d.kind === "payment_in") {
      // Money in is not owed to or by anybody: no person, nothing to settle.
      d.party_id = INCOME_PARTY;
      d.party_name = "Money in";
      d.label = spendWhat(d) || incomeNameFrom(d.raw_text);
    }
    if (!d.party_id && !d.party_name) { ledgerPending(d, [], null); return ask(ASK_PARTY, "party"); }
    if (d.amount == null) { ledgerPending(d, [], null); return ask((x) => P.askAmount[x], "amount"); }
    let open: Pending["open"] = [];
    if (d.kind === "payment_out" && d.party_id) {
      open = openObligations(await db.ledger.toArray(), d.party_id).map((s) => ({ id: s.o.id, left: s.left, amount: s.o.amount, date: s.o.date }));
      if (d.settles === undefined || (d.settles && !open.some((o) => o.id === d.settles))) {
        if (open.length === 1) d.settles = open[0].id;
        else if (open.length > 1) {
          ledgerPending({ ...d, settles: null }, open, null);
          offer([
            ...open.map((o, i) => ({ label: `${i + 1}. ₹${o.left} / ₹${o.amount} · ${o.date}`, phrase: ASK_SETTLE, run: async () => { await completeLedger({ ...d, settles: o.id }); } })),
            { label: { en: "Not against any", hi: "किसी में नहीं", mr: "कोणत्याही नाही", kn: "ಯಾವುದರಿಂದಲೂ ಅಲ್ಲ", ta: "எதிலிருந்தும் இல்லை", te: "దేని నుండీ కాదు" }[lang()], phrase: ASK_SETTLE, run: async () => { await completeLedger({ ...d, settles: null }); } },
          ]);
          setAwait("confirm");
          await say(ASK_SETTLE, "question");
          return;
        } else d.settles = null;
      }
    } else d.settles = null;
    const fn = ledgerReadBack(d, hhRef.current, open);
    ledgerPending(d, open, fn);
    if (d.kind !== "payment_in") ctxRef.current = { ...ctxRef.current, partyId: d.party_id, partyName: d.party_name, measure: d.kind === "obligation" ? "to_pay" : "paid_out", at: Date.now() };
    confirmRetries.current = 0;
    await ask(fn, "confirm");
  };

  /** Files money she paid herself in Fees & rent under her words; "school fees" is never the last person. */
  const ownExpenseDraft = (text: string, what: string, amount: number): Promise<void> => {
    const head = spendHeadFor(text);
    return completeLedger({ id: uid("l"), kind: "payment_out", party_id: spendPartyId(head), party_name: SPEND_HEADS.find((x) => x.id === head)?.name.en ?? head,
      amount, date: resolveDate(text, turnNow()).date, label: what, settles: null, raw_text: text, language: heardRef.current, no_person: true });
  };
  const collectsFees = async () => enginesOf(await getWorker()).has("fees");
  const ownPaymentTurn = async (text: string): Promise<boolean> => {
    if (isQuestion(text) || HOW_MUCH.test(text) || !paidByHer(text) || !(await collectsFees())) return false;
    const r = readAmount(text);
    const digits = text.match(/\d[\d,]*/g) ?? [];
    const amount = r.value ?? (r.all.length === 0 && digits.length === 1 ? Number(digits[0].replace(/,/g, "")) : null);
    const what = ownExpense(text, hhRef.current, paidTo(text));
    if (!what || !amount || !(amount > 0) || r.all.length > 1) return false;
    await ownExpenseDraft(text, what, amount);
    return true;
  };

  /** Says what a customer still owes and what for, with the time; false when no items were ever written. */
  const sayTab = async (customer: string, text: string): Promise<boolean> => {
    const jobs = await db.services.toArray();
    if (!jobs.some((j) => j.items?.length && nameKey(j.name) === nameKey(customer))) return false;
    const mine = jobs.filter((j) => nameKey(j.name) === nameKey(customer)).sort((a, b) => (a.date + (a.at ?? "")).localeCompare(b.date + (b.at ?? "")));
    const taken = mine.flatMap((j) => cleanItems(j.items).map((i) => ({ ...i, bill: j.charged ?? 0 })));
    const q = askedTab(text, taken, customer), tab = openTab(jobs, customer), today = iso(turnNow()), lng = heardRef.current;
    ctxRef.current = { ...ctxRef.current, partyId: null, partyName: customer, at: Date.now() };
    // Each question gets only what it asked: the things, the amount, or one thing's price.
    if (q.kind === "items") { await say(CR.tookItems(customer, itemsText(taken.slice(-12)), lng), "answer"); return true; }
    if (q.kind === "owes" || q.kind === "took") {
      await say(CR.total(customer, q.kind === "owes" ? tab.left : mine.reduce((a, j) => a + (j.charged ?? 0), 0), q.kind === "owes", lng), "answer");
      return true;
    }
    if (q.kind === "item") {
      const these = taken.filter((i) => i.name === q.item), priced = these.filter((i) => i.amount != null);
      await say(CR.itemPrice(customer, q.item!, priced.length ? priced.reduce((a, i) => a + i.amount!, 0) : null, these.at(-1)?.bill ?? 0, lng), "answer");
      return true;
    }
    if (q.kind === "missing") { await say(CR.notTaken(customer, q.item!, lng), "answer"); return true; }
    const withDate = /\b(when|date|which day)\b|कब|तारीख|कधी|ಯಾವಾಗ|ದಿನಾಂಕ|எப்போது|தேதி|ఎప్పుడు|తేదీ/i.test(text);
    await say(CR.tab(customer, tab.left, tab.lines.map((x) => ({ what: itemsWithPrices(x.items), amount: x.amount, left: x.left, when: whenText(x, today, withDate) })), heardRef.current), "answer");
    return true;
  };
  /** The shop's voice khata, read on the phone: items with the total she says, and questions about them. */
  const shopTurn = async (text: string): Promise<boolean> => {
    if (!enginesOf(await getWorker()).has("credit")) return false;
    const book = creditByCustomer(await db.services.toArray());
    if (isQuestion(text) || HOW_MUCH.test(text) || /\bwhen\b|कब|ಯಾವಾಗ/i.test(text)) {
      const who = book.find((c) => mentions(text, c.name));
      return who ? sayTab(who.name, text) : false;
    }
    const sale = readShopSale(text, hhRef.current, book);
    if (!sale) {
      const st = creditRule(text, hhRef.current, book, enginesOf(await getWorker()), turnNow()) ?? billRule(text, hhRef.current, book, turnNow());
      return st ? runStep(st, text, true) : false;
    }
    return runStep({ kind: "credit", name: sale.name, charged: sale.total, received: null, date: resolveDate(text, turnNow()).date, item: itemsWithPrices(sale.items), items: sale.items, credit: true }, text, true);
  };

  /**
   * Income diary, kept simple: a sentence with one amount is money she spent. The head (Rent, Ration…) comes
   * from its words, the person she paid ("Ramesh ko", "to Ramesh") is kept as a note. Questions, money that came
   * in and sentences with several amounts go the usual way (the model reads those).
   */
  const spendTurn = async (text: string): Promise<boolean> => {
    const engines = enginesOf(await getWorker());
    if (!(engines.size === 1 && engines.has("spend"))) return false;
    // "how much did I spend on travel?": today's, yesterday's, this or last month's, of only what she asked about.
    const aboutIncome = !SPENT_WORDS.test(text) && (CAME_IN.test(text) || INCOME_ASKED.test(text));
    if ((isQuestion(text) || HOW_MUCH.test(text)) && (aboutIncome || SPENT_WORDS.test(text) || purposesOf(text).length > 0)) {
      const now = turnNow();
      const when = /\b(aaj|today)\b|आज|ಇವತ್ತು|ಇಂದು|இன்று|ఈరోజు|ఈ రోజు/i.test(text) ? "today" : /\b(kal|yesterday)\b|कल|काल|ನಿನ್ನೆ|நேற்று|నిన్న/i.test(text) ? "yesterday"
        : /\b(last month|pichh?le mahine)\b|पिछले महीने|मागच्या महिन्यात|ಕಳೆದ ತಿಂಗಳ|கடந்த மாத|గత నెల/i.test(text) ? "lastMonth" : "month";
      const day = when === "today" ? iso(now) : when === "yesterday" ? iso(new Date(now.getTime() - 86_400_000)) : when === "lastMonth" ? iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)).slice(0, 7) : iso(now).slice(0, 7);
      const all = (await db.ledger.toArray()).filter((x) => (aboutIncome ? x.kind === "payment_in" : x.party_id.startsWith("spend-") && x.kind === "payment_out") && !x.deleted && x.date.startsWith(day));
      const asked = askedSpend(text);
      const rows = matchSpend(all, asked);
      if (aboutIncome) {
        await say(incomeTotalReply({ when, what: asked.thing || undefined, total: rows.reduce((a, x) => a + x.amount, 0) }, heardRef.current), "answer");
        return true;
      }
      // The headings are listed only when she asks where the money went.
      const heads = !asked.breakdown ? [] : SPEND_HEADS.map((h) => ({ head: h.id, name: h.name, amount: rows.filter((x) => x.party_id === spendPartyId(h.id)).reduce((a, x) => a + x.amount, 0) }))
        .filter((h) => h.amount > 0).sort((a, b) => b.amount - a.amount);
      await say(spendTotalReply({ when, what: asked.thing || undefined, total: rows.reduce((a, x) => a + x.amount, 0), heads }, heardRef.current), "answer");
      return true;
    }
    if (isQuestion(text) || HOW_MUCH.test(text)) return false;
    const cameIn = isMoneyIn(text);
    if (!cameIn && CAME_IN.test(text)) return false;
    const r = readAmount(text);
    const digits = text.match(/\d[\d,]*/g) ?? [];
    const amount = r.value ?? (r.all.length === 0 && digits.length === 1 ? Number(digits[0].replace(/,/g, "")) : null);
    if (!amount || !(amount > 0) || r.all.length > 1) return false;
    if (cameIn) {
      await completeLedger({ id: uid("l"), kind: "payment_in", party_id: INCOME_PARTY, party_name: "Money in", amount, date: resolveDate(text, turnNow()).date,
        label: incomeNameFrom(text), settles: undefined as unknown as null, raw_text: text, language: heardRef.current });
      return true;
    }
    await completeLedger({ id: uid("l"), kind: "payment_out", party_id: null, party_name: paidTo(text), amount, date: resolveDate(text, turnNow()).date,
      label: "", settles: undefined as unknown as null, raw_text: text, language: heardRef.current });
    return true;
  };

  // ---------------------------------------------------------------- the agent (Sarvam tool calling)

  /** What the agent is told: her people and customers with what they owe, her work, the entry on screen. */
  const loadDiary = async (): Promise<Diary> => {
    const [entries, payments, jobs, ledger] = await Promise.all([db.entries.toArray(), db.payments.toArray(), db.services.toArray(), db.ledger.toArray()]);
    return { households: hhRef.current, entries, payments, jobs, ledger };
  };
  /** The facts the agent was given this turn (its answer is checked against them). */
  const factsRef = useRef<Facts | null>(null);
  const diaryRef = useRef<Diary | null>(null);

  /** That amount is there already today: it is still a new entry, read back for her yes, never saved at once. */
  const warnIfWritten = async (who: { householdId?: string | null; name?: string | null }, amount: number | null, date: string) => {
    if (!amount) return;
    if (!savedToday(await loadDiary(), fromIso(date), who, amount).length) return;
    readBackHook.current = null;
    noteXRay(turnRef.current?.id, "same amount already there today: read back");
  };

  const agentState = async (text = ""): Promise<AgentState> => {
    const [worker, diary] = await Promise.all([getWorker(), loadDiary()]);
    const { jobs, ledger } = diary;
    const hh = hhRef.current;
    const owes = hh.filter((h) => !isEmployer(h)).map((h) => ({ partyId: h.id, left: toPayFor(ledger.filter((r) => r.party_id === h.id), h.id).left })).filter((o) => o.left > 0);
    const p = pendingRef.current;
    const pend = p?.batch ? p.batch.rows.map((r) => describeStep({ kind: "credit", name: r.name, charged: r.charged, received: r.received, date: p.batch!.date, item: "", credit: !!p.batch!.credit })).join("; ")
      : p?.ledger ? describeStep({ kind: "ledger", money: p.ledger.kind, partyId: p.ledger.party_id, partyName: p.ledger.party_name, amount: p.ledger.amount, date: p.ledger.date, label: p.ledger.label })
      : p?.draft ? describeStep({ kind: "entry", householdId: null, guess: hh.find((h) => h.id === p.draft!.household_id)?.display_name ?? p.draft.household_guess, type: p.draft.type ?? "work", amount: p.draft.amount, tasks: p.draft.tasks, date: p.draft.date })
      : p?.salary ? `money_received ${hh.find((h) => h.id === p.salary!.household_id)?.display_name ?? "?"} ₹${p.salary.amount}`
      : p?.hd ? describeStep({ kind: "add", name: p.hd.display_name, role: p.hd.role ?? "employer", collect: !!p.hd.collect, monthly: p.hd.monthly_pay }) : null;
    const fresh = ctxRef.current.at && Date.now() - ctxRef.current.at < 10 * 60 * 1000;
    const lastParty = fresh ? ctxRef.current.partyName ?? null : null;
    const pendingParty = p?.salary ? hh.find((h) => h.id === p.salary!.household_id)?.display_name ?? null
      : p?.ledger?.party_name ?? p?.batch?.rows[0]?.name ?? (p?.draft ? hh.find((h) => h.id === p.draft!.household_id)?.display_name ?? p.draft.household_guess : null) ?? p?.hd?.display_name ?? null;
    const today = turnNow();
    const facts = diaryFacts(diary, today, { text, lastParty, pendingParty });
    factsRef.current = facts;
    diaryRef.current = diary;
    return {
      today, households: hh, owes, engines: enginesOf(worker), pending: pend,
      customers: creditByCustomer(jobs).map((c) => ({ name: c.name, left: c.left })),
      history: historyRef.current.slice(0, -1), // her sentence itself goes as the user message
      lastParty, facts: facts.text, lang: heardRef.current,
      profiles: (() => { const cur = activeProfile(); const all = listProfiles(); return [cur, ...all.filter((x) => x.id !== cur.id)].map((x) => `${profileName(x)}${x.category ? ` (${x.category.replace(/_/g, " ")})` : ""}`); })(),
    };
  };

  /** A short answer to the question on screen stays with the fast rules ("haan", "500", "Sharma ji"). */
  const plainAnswer = (text: string): boolean => {
    const p = pendingRef.current;
    if (!p) return false;
    const mode = awaiting.current;
    const words = text.trim().split(/\s+/).length;
    const yn = answerYesNo(text);
    const amt = parseAmountAnswer(text);
    if (yn && words <= 3 && amt == null) return true; // "nahi, 450" is a correction: the agent reads it
    if (amt != null && words <= 4 && (mode === "amount" || mode === "pay" || !!p.batch?.ask)) return true;
    if (words <= 3 && (mode === "household" || mode === "party" || mode === "name" || mode === "type" || mode === "direction")) return true;
    if (words <= 3 && p.batch?.rows.some((r) => !r.name.trim())) return true;
    return false;
  };

  /** Reads her sentence with the agent and runs the first action. false = the rules take this turn. */
  const agentTurn = async (text: string, g: number, source: "voice" | "typed"): Promise<boolean> => {
    agentTried.current = false;
    if (plainAnswer(text)) return false;
    if (DETAIL_WORDS.test(text) && insightRef.current) return false;
    if (OFFLINE() || labControls().llm === "off") return false;
    const keys = await getKeys();
    if (!keys.sarvam || g !== turnGen.current) return g !== turnGen.current;
    const state = await agentState(text);
    const r = await agentDecide(text, state, keys, diaryRef.current);
    if (g !== turnGen.current) return true; // she moved on while we waited
    if (!r) return false; // no answer in time: the rules read it
    agentTried.current = true;
    const steps = [...r.steps];
    const turn = turnRef.current;
    // Propose -> verify: every record the model proposed is checked against her words and her diary (verify.ts).
    const fixed = fixDirection(r.actions, text);
    let tc: TurnCheck | null = null;
    if (fixed.length && fixed.length === steps.length && !(steps.length === 1 && steps[0].kind === "add" && fixed[0].tool !== "add_person")) {
      tc = verifyTurn(text, fixed, await verifyContext(state, source));
      if (g !== turnGen.current) return true;
      tc.steps.forEach((c, i) => {
        if (c.decision === "pass") return;
        // The record as the checks settled it: her person, the app's amount ("nahi nahi 300", "30 ka ek", "aadha").
        const better = c.tool === "add_person" ? null : planSteps([applyCheck(fixed[i], c)], text, state, { keepDirection: true })[0];
        if (better && better.kind !== "none" && better.kind !== "add") steps[i] = better;
        checks.current.set(steps[i], { ...c, action: fixed[i], turn });
      });
    }
    if (turn) { turn.actions = fixed; turn.check = tc ?? undefined; turn.agentMs = r.ms; }
    patchXRay(turn?.id, { actions: fixed, agentMs: r.ms, path: "model", check: tc ?? undefined });
    // "Aaj mausam kaisa hai?": not about her diary. A polite word on what the app is for.
    if (steps.length === 1 && steps[0].kind === "none" && steps[0].why === "other_talk" && !state.pending) {
      voiceMode.current = sessionRef.current;
      noteXRay(turn?.id, "not about her diary: said what the app is for");
      await say(offTopic(heardRef.current), "answer");
      return true;
    }
    // Side talk or unclear: the rules (and "not understood") as before. A greeting or "what can you do" is answered.
    if (!steps.length || (steps[0].kind === "none" && steps[0].why !== "greeting" && steps[0].why !== "help")) return false;
    // The app asked something ("how much a month?") and did not get it: the rules ask again. A "hello" is no answer.
    if (steps[0].kind === "none" && state.pending && awaiting.current !== "command") return false;
    // The entry on screen proposed again unchanged ("haan Ramesh ka 500 likh do"): that is her yes, or a plain
    // repeat. Never read the same sentence back again (it sounded like the app repeating itself).
    if (state.pending && steps.length === 1 && describeStep(steps[0]) === state.pending) {
      sourceRef.current = source;
      if (hasAny(normalize(text), LEX.confirm)) await confirmPending();
      else await ask((x) => P.repeatConfirm[x], "confirm");
      return true;
    }
    sourceRef.current = source;
    agentQueue.current = steps.slice(1);
    if (!(await runStep(steps[0], text, true))) { agentQueue.current = []; return false; }
    await drain(text);
    return true;
  };

  /** Without the model: the credit book's own rules ("Ramesh ne 500 udhaar liya", "Ramesh pe 500 baaki"). */
  const creditTurn = async (text: string, g: number, source: "voice" | "typed"): Promise<boolean> => {
    if (agentTried.current || plainAnswer(text)) return false; // the agent already decided, or it is an answer
    const [worker, jobs] = await Promise.all([getWorker(), db.services.toArray()]);
    if (g !== turnGen.current) return true;
    const st = creditRule(text, hhRef.current, creditByCustomer(jobs), enginesOf(worker), turnNow());
    if (!st) return false;
    sourceRef.current = source;
    agentQueue.current = [];
    return runStep(st, text, true);
  };

  /** Run queued actions until one needs her yes (that one waits on screen; confirmPending continues). */
  const drain = async (text: string) => {
    while (!pendingRef.current && agentQueue.current.length) {
      const st = agentQueue.current.shift()!;
      await runStep(st, text, false);
    }
  };
  agentNext.current = async () => { await drain(lastAgentText.current); };
  const lastAgentText = useRef("");

  /** One action -> the same dialogue the rules use (ask what is missing, read back, save on yes). */
  const runStep = async (st: Step, text: string, first: boolean): Promise<boolean> => {
    lastAgentText.current = text;
    const checked = checks.current.get(st);
    readBackHook.current = checked && checked.decision !== "pass" ? (fn) => onReadBack(checked, fn) : null;
    if (checked?.turn) recordTurn.current = checked.turn;
    const lng = heardRef.current;
    const p = first ? pendingRef.current : null; // a correction keeps the draft's id, so it saves once
    setInsight(null);
    switch (st.kind) {
      case "credit": {
        const heard = st.items ?? (st.item && st.credit ? [{ name: st.item, qty: null, amount: null }] : undefined);
        let items = heard ? cleanItems(heard) : p?.batch?.items;
        const charged = st.charged ?? (st.credit && items?.length && items.every((i) => i.amount != null) ? items.reduce((a, i) => a + i.amount!, 0) : null);
        // A corrected total ("nahi, 80") must not leave the old item prices behind.
        if (!heard && items && charged != null && items.reduce((a, i) => a + (i.amount ?? 0), 0) !== charged) items = items.map((i) => ({ ...i, amount: items!.length === 1 ? charged : null }));
        const batch: ServiceBatch = {
          id: p?.batch?.id ?? uid("job"), date: st.date, raw: text, language: lng, credit: st.credit || undefined, item: (items?.length ? itemsWithPrices(items) : st.item) || p?.batch?.item || undefined,
          items,
          rows: [{ name: st.name ?? "", charged, received: st.received, unspecified: null }],
          ask: charged == null && st.received == null ? (st.credit ? "charged" : "received") : undefined,
        };
        if (st.name) ctxRef.current = { ...ctxRef.current, partyId: null, partyName: st.name, at: Date.now() };
        if (!p?.batch) await warnIfWritten({ name: st.name }, st.charged ?? st.received, st.date);
        await reviewBatch(batch);
        return true;
      }
      case "entry": {
        const tasks = st.type === "work" ? findTasks([text, ...st.tasks].join(" ")) : [];
        if (!p?.draft && st.amount && st.householdId) await warnIfWritten({ householdId: st.householdId }, st.amount, st.date);
        await completeDraft({ ...(p?.draft?.id ? { id: p.draft.id } : {}), household_id: st.householdId, household_guess: st.guess, date: st.date, type: st.type, tasks, amount: st.amount, raw_text: text, confidence: 0.9 });
        return true;
      }
      case "salary": {
        const h = hhRef.current.find((x) => x.id === st.householdId);
        if (!h) return false;
        const month = st.date.slice(0, 7);
        // What was still due this month before this money (advances and earlier payments counted)
        const pd = computePayday(h, await householdMonthEntries(h.id, month), month, await householdMonthPayments(h.id, month));
        const amount = st.amount ?? (pd.pending || null); // "tankhwah mil gayi": what was due
        if (!amount) return false;
        const sd: SalaryDraft = { id: p?.salary?.id ?? uid("s"), household_id: h.id, pay_month: month, amount, date: st.date, raw_text: text };
        if (!p?.salary) await warnIfWritten({ householdId: h.id }, amount, st.date);
        // Set against what was due: "₹2,800 baaki tha, ₹200 zyada mile" / "₹800 abhi baaki rahega"
        const fn = pd.monthly_pay > 0 ? paymentReadBack({ h, name: h.display_name }, amount, pd.pending, !!h.collect, lng) : agentSay.moneyIn({ h, name: h.display_name }, amount, !!h.collect, lng);
        setPend({ kind: "salary", salary: sd, readBack: fn });
        ctxRef.current = { ...ctxRef.current, partyId: h.id, partyName: h.display_name, at: Date.now() };
        confirmRetries.current = 0;
        await ask(fn, "confirm");
        return true;
      }
      case "ledger": {
        if (!p?.ledger && st.money === "payment_out" && st.amount && (await collectsFees())) {
          const what = ownExpense(text, hhRef.current, paidTo(text));
          if (what && purposesOf(text).length) { await ownExpenseDraft(text, what, st.amount); return true; }
        }
        if (!p?.ledger) await warnIfWritten({ householdId: st.partyId, name: st.partyName }, st.amount, st.date);
        await completeLedger({ id: p?.ledger?.id ?? uid("l"), kind: st.money, party_id: st.partyId, party_name: st.partyName, amount: st.amount, date: st.date, label: st.label, label_en: st.labelEn, settles: undefined as unknown as null, raw_text: text, language: lng });
        return true;
      }
      case "add": {
        await completeHousehold({ ...(p?.hd?.id ? { id: p.hd.id } : {}), display_name: st.name ?? "", aliases: st.aliases ?? [], monthly_pay: st.role === "person" ? 0 : st.monthly, agreed_tasks: [], allowed_leave_days: 2, role: st.role, ...(st.collect ? { collect: true } : {}) });
        return true;
      }
      case "ask": return answerAsk(st);
      case "answer": {
        if (st.partyName) ctxRef.current = { ...ctxRef.current, partyId: st.partyId, partyName: st.partyName, at: Date.now() };
        // Every amount must come from her records (or be a simple difference of two): else the app's own answer.
        const check = factsRef.current ? checkAnswer(`${st.reply} ${st.english} ${st.hinglish ?? ""}`, factsRef.current, text) : { ok: false, unknown: [] };
        if (!check.ok) {
          console.info("[agent] answer not used: amounts not in her records", check.unknown);
          if (st.partyId || st.customer || st.partyName) return answerAsk({ kind: "ask", partyId: st.partyId, partyName: st.partyName, customer: st.customer, about: "summary", period: null });
          // "kisko kitna dena baaki hai?": the app's own list (the same one the facts sheet gives)
          if (DUE_WORDS.test(text)) return sayDueNow();
          return false;
        }
        voiceMode.current = false;
        await say(spokenAnswer(st, lng), "answer", "llm");
        // An entry still waiting for her yes: ask again after answering.
        const w = pendingRef.current;
        if (w?.readBack && awaiting.current === "confirm") await ask(w.readBack, "confirm");
        return true;
      }
      case "day": {
        const es = await entriesBetween(st.date, st.date);
        await say((x) => todayPhrase(es, hhRef.current, x, st.date, new Date()), "answer", "llm");
        voiceMode.current = false;
        return true;
      }
      case "whatsapp": {
        const h = st.partyId ? hhRef.current.find((x) => x.id === st.partyId) : undefined;
        if (!h) { await say(st.partyName ? R.notSaved(st.partyName, lng) : agentSay.whose(lng), "answer"); return true; }
        requestSend(h.id);
        voiceAction.current = "nav"; // opened by voice: the page change does not cut the reply
        controlsRef.current.navigate?.(`#/people/${encodeURIComponent(h.id)}`);
        await new Promise((z) => setTimeout(z, 60));
        await say(agentSay.whatsapp(h.display_name, lng), "info");
        return true;
      }
      case "open": {
        if (st.page === "person" && !st.partyId) return false;
        if (st.page === "profiles") return runTask({ kind: "task", task: "switch_profile", name: null, lang: null });
        const to = st.page === "person" ? "people" : st.page === "home" ? "assistant" : st.page === "more" ? "menu" : st.page;
        voiceAction.current = "nav";
        controlsRef.current.navigate?.(st.partyId && st.page === "person" ? `#/people/${encodeURIComponent(st.partyId)}` : PLACE[to]);
        await new Promise((z) => setTimeout(z, 60));
        await say(V.opened(to, lng, hhRef.current.find((h) => h.id === st.partyId)?.display_name), "info");
        return true;
      }
      case "task": return runTask(st);
      case "confirm": {
        if (!pendingRef.current) return false;
        await confirmPending();
        return true;
      }
      case "cancel": {
        if (!pendingRef.current) return false;
        await cancelPending();
        return true;
      }
      case "none": {
        if (st.why === "greeting") {
          voiceMode.current = sessionRef.current;
          await say(V.greeting(lng, /thank|shukriya|dhanya|धन्यवाद|शुक्रिया|ಧನ್ಯವಾದ|நன்றி|ధన్యవాదాలు|థాంక్స్/i.test(text)), "answer");
          return true;
        }
        if (st.why === "help") {
          await say(V.help(lng, { draft: !!pendingRef.current, name: hhRef.current.find((h) => isEmployer(h))?.display_name ?? "Sharma ji" }), "answer");
          return true;
        }
        return false;
      }
    }
  };

  /** The voice runs the app: undo, profiles, languages, voice, X-ray, the demo, the online copy, editing. */
  const runTask = async (st: Extract<Step, { kind: "task" }>): Promise<boolean> => {
    const l = heardRef.current;
    const c = controlsRef.current;
    const g = turnGen.current;
    patchXRay(turnRef.current?.id, { path: "command" });
    noteXRay(turnRef.current?.id, `app task: ${st.task}${st.name ? ` (${st.name})` : ""}${st.lang ? ` (${st.lang})` : ""}`);
    voiceMode.current = sessionRef.current;
    switch (st.task) {
      case "undo_last": await undoLast(); return true;
      case "switch_profile": {
        const list = listProfiles();
        if (list.length < 2) { await say(T.oneProfile(l), "answer"); return true; }
        if (pendingRef.current) { await say(T.finishFirst(l), "question"); return true; }
        const cur = activeProfile();
        const target = (st.name ? findProfile(st.name, list) : null) ?? (list.length === 2 && !st.name ? list.find((x) => x.id !== cur.id) ?? null : null);
        if (!target) {
          // The picker screen has no microphone, so by voice she stays here and answers which one.
          const others = list.filter((x) => x.id !== cur.id);
          const q = T.whichProfile(others, l);
          offer(others.map((x) => ({
            label: profileName(x, c.screen ?? l), phrase: q,
            match: (t: string) => findProfile(t, list)?.id === x.id,
            run: async () => { await say(T.profileOpening(x, l), "info"); await controlsRef.current.pickProfile?.(x.id); },
          })));
          await say(q, "question");
          return true;
        }
        if (target.id === cur.id) { await say(T.alreadyIn(target, l), "answer"); return true; }
        await say(T.profileOpening(target, l), "info");
        if (g === turnGen.current) await c.pickProfile?.(target.id);
        return true;
      }
      case "add_profile": {
        if (listProfiles().length >= MAX_PROFILES) { await say(T.tooMany(l), "answer"); return true; }
        if (pendingRef.current) { await say(T.finishFirst(l), "question"); return true; }
        await say(T.addingProfile(l), "info");
        if (g === turnGen.current) c.addProfile?.();
        return true;
      }
      case "screen_language": {
        if (!st.lang) return false;
        c.setScreen?.(st.lang);
        await say(T.screenLang(st.lang, l), "info");
        return true;
      }
      case "answer_language":
        if (!st.lang) return false;
        await runCommand({ kind: "language", lang: st.lang }, g);
        return true;
      case "mute": await runCommand({ kind: "mute" }, g); return true;
      case "unmute": await runCommand({ kind: "unmute" }, g); return true;
      case "xray_on": case "xray_off":
        setXRay(st.task === "xray_on");
        await say(T.xray(st.task === "xray_on", l), "info");
        return true;
      case "demo_on": case "demo_off": {
        const want = st.task === "demo_on" ? "demo" : "real";
        if (c.mode === want) { await say(T.demoAlready(want === "demo", l), "answer"); return true; }
        if (pendingRef.current) { await say(T.finishFirst(l), "question"); return true; }
        await say(T.demo(want === "demo", l), "info");
        if (g === turnGen.current) await c.switchMode?.(want);
        return true;
      }
      case "sync_now": {
        const r = await backupNow();
        if (g !== turnGen.current) return true;
        if (r.ok) await say(T.synced(l), "info");
        else if (r.reason === "signed_out" || r.reason === "other_owner") { voiceAction.current = "nav"; c.navigate?.("#/account"); await say(T.signIn(l), "info"); }
        // Another phone's backup is there: she decides on the screen, never by a heard word.
        else if (r.reason === "newer") { voiceAction.current = "nav"; c.navigate?.("#/account"); await say(T.backupNewer(l), "info"); }
        else if (r.reason === "empty") await say(T.backupEmpty(l), "info");
        else if (r.reason === "demo") await say(T.noSyncInDemo(l), "info");
        else await say(T.syncFailed(l), "error");
        return true;
      }
      case "edit_entry":
        voiceAction.current = "nav";
        if (pendingRef.current) { c.navigate?.("#/draft"); await say(T.editing(l), "info"); }
        else { c.navigate?.("#/records"); await say(T.pickRecord(l), "info"); }
        return true;
    }
  };

  /** Everyone's dues right now and the total, from the one due-now list (rent / salary left + udhaar). */
  const sayDueNow = async (): Promise<boolean> => {
    const due = dueNow(await loadDiary(), new Date());
    voiceMode.current = false;
    await say(dueNowAnswer(due.items, due.total, heardRef.current), "answer", "llm");
    return true;
  };

  /**
   * No internet (no model): "kitna hua?", "kisne kitna udhaar liya?", "total kitna baaki?" - a general question with
   * no name - gets what the model would answer: who owes her how much now (spending, in an expenses profile).
   * Questions about someone, money received or spent, or what she owes are left to the rules.
   */
  const offlineTotals = async (text: string): Promise<boolean> => {
    const t = text.trim();
    if (!(isQuestion(t) || HOW_MUCH.test(t)) || parseCommand(t)) return false;
    const engines = enginesOf(await getWorker());
    if (engines.size === 1 && engines.has("spend")) return SPENT_WORDS.test(t) ? false : spendTurn(`${t} kharcha`);
    if (SPENT_WORDS.test(t) || /mujhe (kitna )?dena|dene (hain|hai)|\bi owe\b|mera dena|मुझे देना|देने हैं/i.test(t)) return false;
    const diary = await loadDiary();
    const names = [...hhRef.current.filter((h) => !h.demo).flatMap((h) => [h.display_name, ...(h.aliases ?? [])]), ...creditByCustomer(diary.jobs).map((c) => c.name)].filter(Boolean);
    if (names.some((n) => mentions(t, n))) return false;
    if (CAME_IN.test(t)) {
      // "Aaj kitna mila?", "is mahine kitna aaya?": the same figures as the Today screen.
      const now = new Date();
      const tot = moneyTotals(await loadAll(), [...engines], monthKey(now), iso(now));
      voiceMode.current = false;
      await say(V.cameIn(tot.receivedOn, tot.received, heardRef.current), "answer");
      return true;
    }
    return sayDueNow();
  };

  /** "Ramesh ka kitna baaki?", "kisne kitna udhaar liya?", "Sharma ji ka hisaab": the app's own sums, as before. */
  const answerAsk = async (st: Extract<Step, { kind: "ask" }>): Promise<boolean> => {
    const lng = heardRef.current;
    const today = new Date();
    const jobs = await db.services.toArray();
    const book = creditByCustomer(jobs);
    const customer = st.customer ?? (!st.partyId && st.partyName ? book.find((c) => c.key === nameKey(st.partyName!))?.name ?? null : null);
    if (customer) {
      if (await sayTab(customer, lastAgentText.current)) return true;
      const c = book.find((x) => x.key === nameKey(customer));
      ctxRef.current = { ...ctxRef.current, partyId: null, partyName: customer, at: Date.now() };
      voiceMode.current = false;
      await say(CR.owes(customer, c?.given ?? 0, c?.paid ?? 0, lng), "answer", "llm");
      return true;
    }
    if (!st.partyId) {
      if (st.partyName) { await say(R.notSaved(st.partyName, lng), "answer", "llm"); return true; }
      if (st.about === "they_owe_me") return sayDueNow();
      if (st.about !== "i_owe" && st.about !== "spent") return false; // the rules answer the rest (totals, salary)
    }
    const h = st.partyId ? hhRef.current.find((x) => x.id === st.partyId) : undefined;
    const emp = !!h && isEmployer(h);
    // Udhaar in the credit book under this person's name (any script): that is what they owe her, unless she
    // asked about something else (what she owes, spent, received).
    const credit = h ? book.find((c) => [h.display_name, ...h.aliases].some((n) => sameName(n, c.name))) : undefined;
    if (h && credit && credit.given > 0 && !emp && st.about !== "i_owe" && st.about !== "spent" && st.about !== "received" && st.about !== "advance") {
      ctxRef.current = { ...ctxRef.current, partyId: h.id, partyName: h.display_name, at: Date.now() };
      voiceMode.current = false;
      await say(CR.owes(h.display_name, credit.given, credit.paid, lng), "answer", "llm");
      return true;
    }
    const measure: Measure = st.about === "i_owe" ? "to_pay" : st.about === "spent" ? "paid_out" : st.about === "advance" ? "advance_in"
      : st.about === "received" ? (emp ? "salary_received" : "paid_out") : emp ? "balance_due" : "to_pay";
    const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
    const period = st.period === "this_month" ? monthKey(today) : st.period === "last_month" ? monthKey(prev) : "";
    const a = await answerMoney({ measure, partyId: h?.id ?? null, partyName: h?.display_name ?? null, period, periodGiven: !!st.period }, hhRef.current, today, lng);
    // "Abhishek ka kitna hua?" about someone with nothing either way: say so, not "nothing to give Abhishek".
    if (h && !emp && measure === "to_pay" && st.about !== "i_owe" && !a.ctx.figure) {
      ctxRef.current = { ...ctxRef.current, partyId: h.id, partyName: h.display_name, at: Date.now() };
      voiceMode.current = false;
      await say(CR.owes(h.display_name, credit?.given ?? 0, credit?.paid ?? 0, lng), "answer", "llm");
      return true;
    }
    ctxRef.current = a.ctx;
    setInsight(a.insight);
    voiceMode.current = false;
    await say(a.phrase, "answer", "llm");
    // A tenant / workplace with udhaar as well: that is part of "how much", so it is said too.
    const general = st.about !== "i_owe" && st.about !== "spent" && st.about !== "received" && st.about !== "advance";
    if (h && emp && general && credit && credit.given > credit.paid) await say(CR.owes(h.display_name, credit.given, credit.paid, lng), "answer", "llm");
    return true;
  };

  // ---------------------------------------------------------------- propose -> verify -> commit (verify.ts)

  /** Everyone she can name (houses, people, credit customers) and their money, for the checks. */
  const verifyContext = async (state: AgentState, source: "voice" | "typed"): Promise<VerifyContext> => {
    const diary = diaryRef.current ?? (await loadDiary());
    const hh = voiceHouseholds();
    const people: Person[] = hh.map((h) => ({ id: h.id, name: h.display_name, aliases: h.aliases ?? [], kind: h.collect ? "tenant" : isEmployer(h) ? "house" : "person" }));
    for (const c of creditByCustomer(diary.jobs)) {
      if (!hh.some((h) => [h.display_name, ...h.aliases].some((n) => sameName(n, c.name)))) people.push({ id: `credit:${c.key}`, name: c.name, aliases: [], kind: "customer" });
    }
    const idOf = (name: string | null | undefined) => (name ? people.find((x) => [x.name, ...x.aliases].some((n) => sameName(n, name)))?.id ?? null : null);
    const p = pendingRef.current;
    const fresh = !!ctxRef.current.at && Date.now() - ctxRef.current.at < 10 * 60 * 1000;
    const recent = [p?.ledger?.party_id ?? idOf(p?.ledger?.party_name), p?.salary?.household_id, p?.draft?.household_id, idOf(p?.batch?.rows[0]?.name),
      fresh ? ctxRef.current.partyId ?? idOf(ctxRef.current.partyName) : null].filter((x): x is string => !!x);
    const due = dueNow(diary, state.today);
    const houseOf = (c: Candidate | null) => (c ? hh.find((h) => h.id === c.id) : undefined);
    let memory;
    try { memory = await getNameMemory(); } catch { memory = undefined; }
    return {
      people, memory: memory ?? { aliases: {}, notSame: [] }, recent: [...new Set(recent)], engines: state.engines, lang: heardRef.current, source, correcting: !!state.pending,
      balanceOf: (c, which) => {
        if (!c) return 0;
        if (which === "i_owe") return houseOf(c) ? toPayFor(diary.ledger.filter((r) => r.party_id === c.id), c.id).left : 0;
        return due.items.find((x) => x.id === c.id)?.together ?? 0;
      },
      historyMax: (c) => {
        if (!c) return 0;
        const h = houseOf(c);
        const names = h ? [h.display_name, ...h.aliases] : [c.name];
        return Math.max(0,
          ...diary.entries.filter((e) => h && e.household_id === h.id && !e.deleted).map((e) => e.amount ?? 0),
          ...diary.payments.filter((x) => h && x.household_id === h.id && !x.deleted).map((x) => x.amount),
          ...diary.ledger.filter((r) => h && r.party_id === h.id && !r.deleted).map((r) => r.amount),
          ...diary.jobs.filter((j) => names.some((n) => sameName(n, j.name))).flatMap((j) => [j.charged ?? 0, j.received ?? 0]),
          ...(h && isEmployer(h) ? [h.monthly_pay] : []));
      },
    };
  };

  /** Everything the record on screen needs is there (so a save cannot silently do nothing). */
  const readyToSave = (p: Pending): boolean =>
    p.kind === "ledger" ? !!(p.ledger && p.ledger.amount && p.ledger.amount > 0 && (p.ledger.party_id || p.ledger.party_name))
      : p.kind === "salary" ? !!p.salary
        : p.kind === "services" ? !!(p.batch && p.batch.date && !p.batch.ask && p.batch.rows.length && p.batch.rows.every(completeRow) && p.batch.rows.every((r) => r.name.trim()))
          : p.kind === "entry" ? !!(p.draft && draftComplete(p.draft))
            : false;
  const askable = (a: Ask): boolean => (a.part === "amount" ? a.options.length > 0 : a.part === "new_person" ? !!a.heard.trim() : true);

  /** The person on the record on screen. */
  const pendingName = (): string => {
    const p = pendingRef.current;
    const hh = hhRef.current;
    return (p?.ledger ? p.ledger.party_name ?? hh.find((h) => h.id === p.ledger!.party_id)?.display_name
      : p?.salary ? hh.find((h) => h.id === p.salary!.household_id)?.display_name
        : p?.batch ? p.batch.rows[0]?.name
          : p?.draft ? hh.find((h) => h.id === p.draft!.household_id)?.display_name ?? p.draft.household_guess : null) ?? "";
  };

  /** At a checked record's read-back: every check passed -> save now; one part unsure -> ask only that. */
  const onReadBack = async (c: Checked, readBack: PhraseFn): Promise<boolean> => {
    const p = pendingRef.current;
    if (!p || !readyToSave(p)) return false;
    if (c.decision === "commit") {
      undoHint.current = true;
      await confirmPending();
      return true;
    }
    if (c.ask && askable(c.ask)) { await askOnePart(c, readBack); return true; }
    noteXRay(c.turn?.id, "read back in full: more than one part unsure");
    return false;
  };

  /** What she confirmed about a name ("Abhi bhai" = Abhishek), and what she said is someone else. */
  const remember = async (heard: string, id: string) => { try { if (heard.trim()) await setNameMemory(learnAlias(await getNameMemory(), heard, id)); } catch { /* only a hint for next time */ } };
  const forget = async (heard: string, id: string) => { try { if (heard.trim()) await setNameMemory(learnNotSame(await getNameMemory(), heard, id)); } catch { /* only a hint for next time */ } };

  const isYes = (t: string) => answerYesNo(t) === "yes";
  const isNo = (t: string) => { const y = answerYesNo(t); return y === "no" || y === "cancel"; };
  const amountIn = (t: string): number | null => parseAmountAnswer(t) ?? readAmount(t).value;

  /** Asks only the part the checks were unsure of. Her answer (a tap, "haan", "paanch sau", "Ramesh wala") settles it and saves. */
  const askOnePart = async (c: Checked, readBack: PhraseFn) => {
    const a = c.ask!;
    const l = heardRef.current;
    const name = pendingName();
    const saveNow = async () => { undoHint.current = true; await confirmPending(); };
    let q = askPhrase(a, l, name);
    let options: Choice[] = [];
    switch (a.part) {
      case "amount": case "soundalike": {
        const opts: number[] = [...a.options];
        options = opts.map((n) => ({ label: `₹${n.toLocaleString("en-IN")}`, phrase: q, match: (t: string) => amountIn(t) === n, run: () => redo(c, { amount: n }) }));
        if (opts.length === 1) options.push({ label: W6.no[l], phrase: q, match: isNo, run: async () => { await ask(readBack, "confirm"); } });
        // any other amount she says ("nahi, 400")
        options.push({ label: "₹…", hidden: true, phrase: q, match: (t: string) => amountIn(t) != null, run: async (t?: string) => { const n = t ? amountIn(t) : null; if (n) await redo(c, { amount: n }); else await ask(q, "confirm"); } });
        break;
      }
      case "person":
        options = [
          { label: `${W6.yes[l]}, ${a.candidate.name}`, phrase: q, match: isYes, run: async () => { await remember(a.heard, a.candidate.id); await redo(c, { party: a.candidate.name }); } },
          { label: W6.noOther[l], phrase: q, match: isNo, run: async () => { await forget(a.heard, a.candidate.id); await askNewAccount(c, a.heard || name); } },
        ];
        break;
      case "person2":
        options = [a.a, a.b].map((x) => ({ label: x.descriptor ? `${x.name} (${x.descriptor})` : x.name, phrase: q, match: (t: string) => mentions(t, x.name), run: async () => { await remember(a.heard, x.id); await redo(c, { party: x.name }); } }));
        break;
      case "new_person":
        options = [
          { label: W6.newAccount[l], phrase: q, match: isYes, run: () => redo(c, { party: a.heard }, { newParty: true }) },
          { label: W6.no[l], phrase: q, match: isNo, run: () => cancelPending() },
        ];
        break;
      case "direction": {
        const tools = directionOptions(a.tool, a.heard);
        q = askDirection(name, [DIR_OF[tools[0]], DIR_OF[tools[1]]], l);
        options = tools.map((tool) => ({ label: dirLabel(DIR_OF[tool], l), phrase: q, match: (t: string) => answerDirection(t) === DIR_OF[tool], run: () => redo(c, { tool }) }));
        break;
      }
      case "risk":
        options = [
          { label: W6.right[l], phrase: q, match: isYes, run: saveNow },
          { label: W6.no[l], phrase: q, match: isNo, run: async () => { await ask(readBack, "confirm"); } },
        ];
        break;
    }
    noteXRay(c.turn?.id, `asked only one part: ${a.part === "soundalike" ? "the amount (it sounds like another number)" : a.part === "person2" ? "who (two close names)" : a.part === "new_person" ? "a new khaata?" : a.part}`);
    offer(options);
    await ask(q, "confirm");
  };

  /** "Not Abhishek": a new account under the name she said, after her yes. */
  const askNewAccount = async (c: Checked, heard: string) => {
    const l = heardRef.current;
    const q = askPhrase({ part: "new_person", heard, closest: null }, l, heard);
    offer([
      { label: W6.newAccount[l], phrase: q, match: isYes, run: () => redo(c, { party: heard }, { newParty: true }) },
      { label: W6.no[l], phrase: q, match: isNo, run: () => cancelPending() },
    ]);
    await ask(q, "confirm");
  };

  /** Her answer settled the unsure part: the record is planned again with it and saved (undo stays open). */
  const redo = async (c: Checked, fix: Parameters<typeof applyFix>[1], opts: { newParty?: boolean } = {}) => {
    const text = lastAgentText.current;
    const a = applyFix(c.action, fix);
    const state = await agentState(text);
    const [st] = planSteps([a], text, state, { keepDirection: true, newParty: opts.newParty });
    if (!st || st.kind === "none" || st.kind === "add") { await cancelPending(); return; }
    checks.current.set(st, { ...c, action: a, decision: "commit", ask: null, why: `${c.why} · settled by her answer` });
    noteXRay(c.turn?.id, `her answer: ${fix.amount != null ? `₹${fix.amount}` : fix.party ?? fix.tool ?? ""}`);
    setPend(null); // the entry on screen was never saved: the settled one replaces it
    await runStep(st, text, false);
  };

  /** What is still due with this house / person after a save (for the saved card). */
  const dueOf = async (id: string): Promise<{ balance: number | null; balanceDir: "they_owe" | "i_owe" | null }> => {
    try {
      const it = dueNow(await loadDiary(), new Date()).items.find((x) => x.id === id);
      return { balance: it ? it.together : 0, balanceDir: it && it.together > 0 ? "they_owe" : null };
    } catch { return { balance: null, balanceDir: null }; }
  };

  /** The saved line; "galat ho to undo boliye" after it when it was saved without asking. */
  const savedSay = (fn: PhraseFn) => {
    const f = undoHint.current ? withUndoHint(fn, heardRef.current) : fn;
    undoHint.current = false;
    return say(f, "saved");
  };

  /** After a save: her receipt (words and voice), the audit event, the saved card, and what "undo" takes back. */
  const afterSave = async (r: { table: DiaryEvent["table"]; ids: string[]; name: string; amount: number; dir: Dir; balance: number | null; balanceDir: "they_owe" | "i_owe" | null }) => {
    const t = recordTurn.current;
    let utt: string | null = null;
    try {
      if (t) {
        if (!t.stored) {
          t.stored = true;
          await saveUtterance({ id: t.id, lang: t.lang, text: t.text, engine: t.engine, audio: t.audio, parse: t.actions ?? null, checks: t.check ?? null, decision: t.check?.decision ?? "rules", latency_ms: t.agentMs ?? null });
        }
        utt = t.id;
      }
      // Signs: from her to them (she gave, they took on credit) = +; from them to her (she got, she owes) = -.
      const sign = r.dir === "out" || r.dir === "they_owe" ? 1 : -1;
      for (const id of r.ids) await logEvent({ kind: "save", table: r.table, record_id: id, amount: sign * r.amount, party: r.name, utterance_id: utt });
    } catch { /* the record is saved; the receipt is extra */ }
    const auto = undoHint.current;
    const at = Date.now();
    committed.current = [...committed.current.slice(-19), { table: r.table, ids: r.ids, label: r.amount ? `${r.name} ₹${r.amount.toLocaleString("en-IN")}` : r.name, at, card: r.ids[0] }];
    if (r.amount > 0) setSavedCard({ id: r.ids[0], name: r.name, amount: r.amount, dir: r.dir, balance: r.balance, balanceDir: r.balanceDir, auto, utteranceId: utt, undone: false, at });
    noteXRay(t?.id, `saved ${r.name}${r.amount ? ` ₹${r.amount}` : ""} ${auto ? "at once (every check passed)" : "after her yes"}`);
  };

  /** "Undo" / "galat hai" / the UNDO button: the newest save is taken back (the history keeps an undo event). */
  const undoLast = async () => {
    const l = heardRef.current;
    if (pendingRef.current) { await cancelPending(); return; }
    const last = committed.current[committed.current.length - 1];
    if (!last || Date.now() - last.at > 60 * 60 * 1000) { await say(nothingToUndo(l), "info"); return; }
    committed.current = committed.current.slice(0, -1);
    const why = turnRef.current?.id ?? null;
    try {
      for (const id of last.ids) {
        if (last.table === "ledger") { const was = await db.ledger.get(id); await deleteLedger(id); await logUndo(id, "ledger", was, why); }
        else if (last.table === "entries") { const was = await db.entries.get(id); await deleteEntry(id); await logUndo(id, "entries", was, why); }
        else if (last.table === "payments") { const was = await db.payments.get(id); await deletePayment(id); await logUndo(id, "payments", was, why); }
        else if (last.table === "services") { const was = await db.services.get(id); await db.services.delete(id); await logUndo(id, "services", was, why); }
      }
    } catch {
      await say((x) => P.saveFailed[x], "error");
      return;
    }
    setSavedCard((c) => (c && c.id === last.card ? { ...c, undone: true } : c));
    noteXRay(why, `undone: ${last.label}`);
    voiceMode.current = sessionRef.current;
    await say(undone(last.label, l), "info");
  };

  /** The understanding layer. Returns true when it handled the turn. */
  const understand = async (text: string, g: number, source: "voice" | "typed"): Promise<boolean> => {
    const today = turnNow();
    const p = pendingRef.current;
    const mode = awaiting.current;
    const replyLang = () => heardRef.current;

    // "Aaj kahan kaam kiya?" / "Where did I work today?" is the daily recap (FR-18),
    // never a follow-up about the last household that was discussed.
    if (!p && parseUtterance(text, { households: hhRef.current, today }).intent === "today") return false;

    // ---- "aur batao": read the rows behind the last answer (only after an answer, never mid-draft)
    if (DETAIL_WORDS.test(text) && insightRef.current && !(p && mode !== "confirm" && mode !== "command")) {
      await say(detail(insightRef.current.rows, ctxRef.current.lang ?? replyLang()), "answer");
      return true;
    }

    // ---- a service list under review: "ek aur add karo, Splendor ke baarah sau mile", "total kitna hua?"
    if (p?.batch) {
      const batch = p.batch;
      if (EK_AUR.test(text)) {
        const rest = text.replace(EK_AUR, "").trim();
        const rows = rest ? parseServices(rest) : null;
        await reviewBatch({ ...batch, rows: [...batch.rows, ...(rows ?? [{ name: "", charged: null, received: null, unspecified: null }])] });
        return true;
      }
      if (BATCH_TOTAL.test(text) && amountOf(text) == null && !batch.rows.some((r) => mentions(text, r.name))) {
        const rec = batch.rows.reduce((a, r) => a + (r.received ?? 0), 0);
        const price = batch.rows.reduce((a, r) => a + (r.charged ?? 0), 0);
        const lng = replyLang();
        await say(localized((l, sp) => ({
          en: `This list is not saved yet: ${batch.rows.length} jobs${rec ? `, received ${moneyText(rec, l, sp)}` : ""}${price ? `, price ${moneyText(price, l, sp)}` : ""}. Confirm to save it.`,
          hi: `यह सूची अभी सेव नहीं हुई: ${batch.rows.length} काम${rec ? `, कुल मिले ${moneyText(rec, l, sp)}` : ""}${price ? `, कुल कीमत ${moneyText(price, l, sp)}` : ""}। सेव करने के लिए पक्का कीजिए।`,
          mr: `ही यादी अजून जतन झाली नाही: ${batch.rows.length} कामे${rec ? `, एकूण मिळाले ${moneyText(rec, l, sp)}` : ""}${price ? `, एकूण किंमत ${moneyText(price, l, sp)}` : ""}. जतन करण्यासाठी पक्के करा.`,
          kn: `ಈ ಪಟ್ಟಿ ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ: ${batch.rows.length} ಕೆಲಸ${rec ? `, ಒಟ್ಟು ಸಿಕ್ಕಿದ್ದು ${moneyText(rec, l, sp)}` : ""}${price ? `, ಒಟ್ಟು ಬೆಲೆ ${moneyText(price, l, sp)}` : ""}. ಉಳಿಸಲು ಖಚಿತಪಡಿಸಿ.`,
          ta: `இந்தப் பட்டியல் இன்னும் சேமிக்கப்படவில்லை: ${batch.rows.length} வேலைகள்${rec ? `, மொத்தம் கிடைத்தது ${moneyText(rec, l, sp)}` : ""}${price ? `, மொத்த விலை ${moneyText(price, l, sp)}` : ""}. சேமிக்க உறுதி செய்யுங்கள்.`,
          te: `ఈ జాబితా ఇంకా సేవ్ కాలేదు: ${batch.rows.length} పనులు${rec ? `, మొత్తం వచ్చింది ${moneyText(rec, l, sp)}` : ""}${price ? `, మొత్తం ధర ${moneyText(price, l, sp)}` : ""}. సేవ్ చేయడానికి నిర్ధారించండి.`,
        }[l]), lng), "answer");
        return true;
      }
    }

    // ---- a money-going-out draft waiting for one fact or a yes
    if (p?.kind === "ledger" && p.ledger) {
      const d = p.ledger;
      if (mode === "amount") {
        const amt = parseAmountAnswer(text);
        if (amt != null) { await completeLedger({ ...d, amount: amt }); return true; }
        if (answerYesNo(text) === "cancel" || answerYesNo(text) === "no") { await cancelPending(); return true; }
      }
      if (mode === "party") {
        const hit = findParty(text, hhRef.current);
        const name = hit ? hit.name : guessName(text) ?? text.replace(/[?.!।]/g, "").trim();
        if (answerYesNo(text) === "cancel") { await cancelPending(); return true; }
        if (name) { await completeLedger({ ...d, party_id: hit?.id ?? null, party_name: name }); return true; }
      }
      if (mode === "confirm") {
        const yn = answerYesNo(text);
        const words = text.trim().split(/\s+/).length;
        if (yn === "yes" && words <= 3) { await confirmPending(); return true; }
        if (yn === "cancel") { await cancelPending(); return true; }
        const r = resolve(text, voiceHouseholds(), ctxRef.current, { today });
        if (r.kind === "pass") {
          const amt = amountOf(text, today);
          if (amt != null) { await completeLedger({ ...d, amount: amt }); return true; }
          if (yn === "no") { await say(ledgerReadBack(d, hhRef.current, p.open ?? []), "question"); return true; }
        }
      }
    }
    if (p?.kind === "salary" && p.salary) {
      const yn = answerYesNo(text);
      if (yn === "yes") { await confirmPending(); return true; }
      if (yn === "cancel" || yn === "no") { await cancelPending(); return true; }
    }

    // ---- an answer to "आपको देना है या आपको मिला था?"
    let said = text;
    if (clarifyRef.current && (mode === "direction" || mode === "command")) {
      said = withClarification(clarifyRef.current, text);
      clarifyRef.current = null;
      setAwait(p ? "confirm" : "command");
    }
    const jobNames = (await db.services.orderBy("name").uniqueKeys()).filter((x): x is string => typeof x === "string");
    if (g !== turnGen.current) return true;
    const ctx = { ...ctxRef.current };
    if (p?.ledger && !ctx.measure) { ctx.partyId = p.ledger.party_id; ctx.measure = "paid_out"; ctx.at = Date.now(); }
    // Who is owed money / who gave an advance decides the direction of "X ka advance?" (direction by role).
    const owedParties = new Set((await db.ledger.where("kind").equals("obligation").toArray()).filter((o) => !o.deleted).map((o) => o.party_id));
    const advanceParties = new Set((await db.entries.where("type").equals("advance").toArray()).filter((e) => e.confirmed && !e.deleted).map((e) => e.household_id));
    if (g !== turnGen.current) return true;
    const r = resolve(said, voiceHouseholds(), ctx, { today, jobNames, owedParties, advanceParties });
    const lng = r.kind === "lookup" && r.followup && ctx.lang ? ctx.lang : replyLang();
    switch (r.kind) {
      case "lookup": {
        // A draft on screen stays on screen and is left out of the answer.
        const draftAmount = p?.ledger?.amount ?? p?.draft?.amount ?? null;
        const note = p && draftAmount ? R.draftNote(draftAmount) : undefined;
        const a = await answerMoney(r, hhRef.current, today, lng, note);
        if (g !== turnGen.current) return true;
        ctxRef.current = a.ctx;
        if (a.candidates) {
          // "Sharma" matched two people: offer both; she answers by name, "pehla"/"doosra", or a tap.
          offer(a.candidates.map((c) => ({
            label: c.name, phrase: a.phrase,
            run: async () => {
              const pick = await answerMoney({ ...r, partyId: c.id, partyName: c.name, candidates: undefined }, hhRef.current, new Date(), lng);
              ctxRef.current = pick.ctx;
              setInsight(pick.insight);
              await say(pick.phrase, "answer");
            },
          })));
        }
        setInsight(a.insight);
        voiceMode.current = false;
        // Same as the agent's answer: someone's udhaar in the credit book (any script) is part of "how much".
        const who = r.partyId && !a.candidates ? hhRef.current.find((x) => x.id === r.partyId) : undefined;
        const cr = who ? creditByCustomer(await db.services.toArray()).find((c) => [who.display_name, ...who.aliases].some((n) => sameName(n, c.name))) : undefined;
        if (who && cr && cr.given > 0 && !isEmployer(who) && r.measure === "to_pay" && !a.ctx.figure) {
          await say(CR.owes(who.display_name, cr.given, cr.paid, lng), "answer");
          return true;
        }
        const withNote: PhraseFn = note ? (x) => { const ph = a.phrase(x); return { ...ph, display: `${ph.display} ${note[x]}`, en: `${ph.en ?? ph.display} ${note.en}` }; } : a.phrase;
        await say(withNote, "answer");
        if (who && cr && cr.given > cr.paid && isEmployer(who) && r.measure === "balance_due") await say(CR.owes(who.display_name, cr.given, cr.paid, lng), "answer");
        return true;
      }
      case "check_party": {
        if (r.partyId) { await exists(r.partyId, r.name ?? ""); return true; }
        const name = r.name;
        if (!name) { await say(localized((l) => ({ en: "Which name should I check?", hi: "कौन सा नाम देखूँ?", mr: "कोणते नाव पाहू?", kn: "ಯಾವ ಹೆಸರು ನೋಡಲಿ?", ta: "எந்தப் பெயரைப் பார்க்கட்டும்?", te: "ఏ పేరు చూడాలి?" }[l]), lng), "question"); return true; }
        const fn = localized((l) => ({ en: `${name} is not in your diary yet. Add it?`, hi: `${name} अभी आपकी डायरी में नहीं है। जोड़ दूँ?`, mr: `${name} अजून तुमच्या वहीत नाही. जोडू?`, kn: `${name} ಇನ್ನೂ ನಿಮ್ಮ ಡೈರಿಯಲ್ಲಿ ಇಲ್ಲ. ಸೇರಿಸಲಾ?`, ta: `${name} இன்னும் உங்கள் டைரியில் இல்லை. சேர்க்கட்டுமா?`, te: `${name} ఇంకా మీ డైరీలో లేరు. చేర్చనా?` }[l]), lng);
        offer([{ label: `＋ ${name}`, phrase: fn, run: async () => { await completeHousehold({ display_name: name, aliases: [], monthly_pay: null, agreed_tasks: [], allowed_leave_days: 2 }); } }]);
        setInsight(null);
        await say(fn, "answer");
        return true;
      }
      case "add_party": {
        let hd: HouseholdDraft = { display_name: r.name ?? "", aliases: [], monthly_pay: r.pay, agreed_tasks: [], allowed_leave_days: 2 };
        // The detailed form ("Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti") keeps its tasks and leave.
        const old = parseUtterance(said, { households: voiceHouseholds(), today });
        if (old.intent === "add_household" && old.householdDraft && r.name && normalize(old.householdDraft.display_name).startsWith(normalize(r.name.split(" ")[0]))) {
          // Keep a multi-word name ("Mehta House"), but never one that swallowed the tasks or leave words.
          const swallowed = findTasks(r.name).length > 0 || /(^|\s)(chutti|chhutti|leave|sutti)(\s|$)|छुट्टी|सुट्टी|[0-9]/i.test(r.name);
          hd = { ...old.householdDraft, display_name: r.name.includes(" ") && !swallowed ? r.name : old.householdDraft.display_name, monthly_pay: old.householdDraft.monthly_pay ?? r.pay };
        }
        sourceRef.current = source;
        setInsight(null);
        await completeHousehold(hd);
        return true;
      }
      case "record": {
        sourceRef.current = source;
        const d: LedgerDraft = {
          id: uid("l"), kind: r.money, party_id: r.partyId, party_name: r.partyName, amount: r.amount,
          date: resolveDate(said, today).date, label: r.label, settles: undefined as unknown as null, raw_text: said, language: lng,
        };
        setInsight(null);
        await completeLedger(d);
        return true;
      }
      case "clarify": {
        clarifyRef.current = said;
        ctxRef.current = { ...ctxRef.current, partyId: r.partyId, partyName: r.partyName, at: Date.now() };
        await ask(localized((l) => ({ en: "Do you have to pay it, or did you receive it?", hi: "आपको देना है या आपको मिला था?", mr: "तुम्हाला द्यायचे आहे की तुम्हाला मिळाले?", kn: "ನೀವು ಕೊಡಬೇಕೋ, ಅಥವಾ ನಿಮಗೆ ಸಿಕ್ಕಿದೆಯೋ?", ta: "நீங்கள் கொடுக்க வேண்டுமா, அல்லது உங்களுக்குக் கிடைத்ததா?", te: "మీరు ఇవ్వాలా, లేక మీకు వచ్చిందా?" }[l]), lng), "direction");
        return true;
      }
      case "settle": {
        const h = hhRef.current.find((x) => x.id === r.partyId);
        if (!h) return false;
        const open = openObligations(await db.ledger.toArray(), h.id);
        const month = monthKey(today);
        const pending = isEmployer(h) ? computePayday(h, await householdMonthEntries(h.id, month), month, await householdMonthPayments(h.id, month)).pending : 0;
        if (open.length && (r.self || !pending)) {
          const left = open.reduce((a, s) => a + s.left, 0);
          await completeLedger({ id: uid("l"), kind: "payment_out", party_id: h.id, party_name: h.display_name, amount: open.length === 1 ? open[0].left : left, date: iso(today), label: "", settles: open.length === 1 ? open[0].o.id : (undefined as unknown as null), raw_text: said, language: lng });
          return true;
        }
        if (pending > 0) {
          const sd: SalaryDraft = { id: uid("s"), household_id: h.id, pay_month: month, amount: pending, date: iso(today) };
          const fn = salaryReadBack({ h, name: h.display_name }, pending, lng);
          setPend({ kind: "salary", salary: sd, readBack: fn });
          await ask(fn, "confirm");
          return true;
        }
        await say(localized((l) => ({ en: `Nothing is pending with ${partyLabel(h, l)} — already settled.`, hi: `${partyLabel(h, l)} के साथ कुछ बाकी नहीं — हिसाब पहले से बराबर है।`, mr: `${partyLabel(h, l)} सोबत काही बाकी नाही — हिशोब आधीच पूर्ण आहे.`, kn: `${partyLabel(h, l)} ಜೊತೆ ಏನೂ ಬಾಕಿ ಇಲ್ಲ — ಈಗಾಗಲೇ ತೀರಿದೆ.`, ta: `${partyLabel(h, l)} உடன் எதுவும் நிலுவையில் இல்லை — ஏற்கனவே தீர்ந்தது.`, te: `${partyLabel(h, l)} తో ఏమీ బాకీ లేదు — ఇప్పటికే తీరింది.` }[l]), lng), "answer");
        return true;
      }
      default:
        return false;
    }
  };

  const handleCore = useCallback(async (raw: string, source: "voice" | "typed", g: number) => {
    if (g !== turnGen.current) return;
    const text = raw.trim();
    const today = turnNow();
    const ctx = { households: voiceHouseholds(), today };
    const mode = awaiting.current;
    if (source === "typed") voiceMode.current = false;

    if (!text) {
      setPhase("idle");
      if (mode === "confirm" && pendingRef.current) {
        confirmRetries.current += 1;
        if (confirmRetries.current >= 2) return leaveUnconfirmed();
        return ask((x) => P.repeatConfirm[x], "confirm"); // no answer within 5 s -> ask once more
      }
      if (mode !== "command" && pendingRef.current && askRetries.current < 1) {
        askRetries.current += 1;
        return ask(lastQuestion.current, mode);
      }
      voiceMode.current = false;
      if (sessionRef.current) { setSession(false); tone("stop"); } // 8 s of silence ends the hands-free session
      return;
    }
    addTurn({ who: "me", text });
    const prevFails = fails.current;
    fails.current = 0;
    const failed = async () => {
      // Not understood: first a relevant example, then a way out ("madad") - never a dead end.
      fails.current = prevFails + 1;
      voiceMode.current = sessionRef.current;
      const l = heardRef.current;
      const topic = /advance|udhaar|uchal|diya|diye|mila|mile|dena|paid|owe|₹|\d|एडवांस|उचल|दिए|मिला|देना|रुपये|पैसे/i.test(text) ? "money" : /add|jod|naya ghar|new house|जोड|नया घर|नवीन घर/i.test(text) ? "add" : "general";
      const name = hhRef.current.find((h) => isEmployer(h))?.display_name ?? "Sharma ji";
      await say(fails.current >= 2 ? V.stillNotUnderstood(l) : V.notUnderstood(l, topic, name), "error");
    };
    setPhase("thinking");
    sourceRef.current = source;

    const p = pendingRef.current;

    if (saving.current) {setPhase("idle");return;}
    const plainConfirm = isPlainYes(text);
    if (plainConfirm && p && mode === "confirm") {
      // A yes belongs to the draft. What else she asked for in that sentence still happens after it is saved.
      if (p.readBack && !choicesRef.current.length) {
        if (p.kind === "household" || readyToSave(p)) await confirmPending();
        else await ask(p.readBack, "confirm");
        return;
      }
    }
    if (plainConfirm && !p && justSaved.current && !choicesRef.current.length && mode === "command") {
      setPhase("idle");
      return;
    }
    justSaved.current = false;
    const cmd = parseCommand(text, voiceHouseholds());
    // "thank you" while an entry waits for her yes is about that entry: the conversation reads it.
    // "baad mein" (later) when the app asked for an amount is that answer, not "pause".
    // "galat hai" while an entry waits is "no, that is wrong" about that entry (the conversation asks what to change).
    const answersQuestion = !!pendingRef.current && ((cmd?.kind === "greeting") || cmd?.kind === "undo" || (cmd?.kind === "pause" && (awaiting.current === "pay" || awaiting.current === "amount")));
    if (cmd && !answersQuestion) { await runCommand(cmd, g); return; }
    if (choicesRef.current.length) {
      const options=choicesRef.current;
      const spokenOrdinal: Record<string, number> = { "ಮೊದಲನೆಯದು": 0, "ಮೊದಲ": 0, "ಎರಡನೆಯದು": 1, "ಮೂರನೆಯದು": 2, "முதல்": 0, "முதலாவது": 0, "இரண்டாவது": 1, "மூன்றாவது": 2, "మొదటిది": 0, "మొదటి": 0, "రెండవది": 1, "మూడవది": 2, pehla: 0, pahla: 0, pehle: 0, first: 0, "पहला": 0, "पहिला": 0, ek: 0, doosra: 1, dusra: 1, second: 1, "दूसरा": 1, "दुसरा": 1, teesra: 2, tisra: 2, third: 2, "तीसरा": 2, "तिसरा": 2 };
      const word = text.trim().toLowerCase().replace(/[.?!।]/g, "").split(/\s+/)[0] ?? "";
      const ordinal=/^\d+$/.test(text)?Number(text)-1:spokenOrdinal[word] ?? -1;
      const period=periodOf(text,today);
      const matching=options.filter(c=>!c.hidden && (text===c.label || c.label.includes(text) || (!!period && c.label.includes(period))));
      const exact = options.find((c) => !c.hidden && text === c.label);
      const spoken = options.find((c) => c.match?.(text));
      const choice=exact ?? (options[ordinal] && !options[ordinal].hidden ? options[ordinal] : null) ?? spoken ?? (matching.length===1?matching[0]:null);
      if(choice) { offer([]); if (choice.run) { await choice.run(text); return; } await say(choice.phrase,"answer"); return; }
      if(answerYesNo(text)==="cancel") {offer([]);await say(x=>P.cancelled[x],"info");return;}
      const only = options.length === 1 ? options[0] : null;
      if (only && (answerYesNo(text) === "yes" || OPEN_IT.test(text.trim()))) { offer([]); if (only.run) { await only.run(); return; } await say(only.phrase, "answer"); return; }
      if (text.trim().split(/\s+/).length <= 2 && !isQuestion(text)) { await failed(); return; }
    }
    offer([]);
    if (!pendingRef.current && (await spendTurn(text))) return;
    if (g !== turnGen.current) return;
    if (!pendingRef.current && (await ownPaymentTurn(text))) return;
    if (g !== turnGen.current) return;
    if (!pendingRef.current && (await shopTurn(text))) return;
    if (g !== turnGen.current) return;
    if (!pendingRef.current && OFFLINE() && (await offlineTotals(text))) return;
    if (g !== turnGen.current) return;
    if (await agentTurn(text, g, source)) return;
    // Without the model (offline, or no answer in time), the rules do the same things it would:
    // "Abhishek tenant hai, 10000 mahina": the monthly amount of someone already in her diary (read back first).
    const monthly = !pendingRef.current || !plainAnswer(text) ? monthlyRequest(text, hhRef.current, creditByCustomer(await db.services.toArray()).map((c) => ({ name: c.name }))) : null;
    if (g !== turnGen.current) return;
    if (monthly) {
      const engines = enginesOf(await getWorker());
      if (g !== turnGen.current) return;
      sourceRef.current = source;
      agentQueue.current = [];
      await runStep({ ...addStep(monthly.partyName, monthly.rent ? "tenant_or_student" : null, monthly.monthly, engines), aliases: monthly.aliases ?? [] }, text, true);
      return;
    }
    // "Naveen ka kitna hua?", "ನವೀನ್ದು ಎಷ್ಟಾಯ್ತು?" about a customer or a person: everything with them (udhaar
    // included), not a guess from today's jobs. Workplaces and tenants keep their own detailed answers below.
    if (!pendingRef.current && HOW_MUCH.test(text)) {
      const jobs = await db.services.toArray();
      if (g !== turnGen.current) return;
      const who = personIn(text, hhRef.current, creditByCustomer(jobs).map((c) => ({ name: c.name })));
      const h = who && "partyId" in who ? hhRef.current.find((x) => x.id === who.partyId) : undefined;
      if (who && (!h || !isEmployer(h))) {
        sourceRef.current = source;
        await answerAsk({ kind: "ask", partyId: h?.id ?? null, partyName: h?.display_name ?? null, customer: "customer" in who ? who.customer : null,
          about: oweDirection(text) === "i_owe" ? "i_owe" : "summary", period: null });
        return;
      }
    }
    if (await creditTurn(text, g, source)) return;
    // "Sharma ji ka record banao" with no model (offline, no answer in time): add them, asking what is missing.
    // Not while an entry waits for her answer: that entry comes first (and the rules read the rest).
    const asked = !pendingRef.current || !plainAnswer(text) ? addRequest(text) : null;
    if (asked) {
      const engines = enginesOf(await getWorker());
      if (g !== turnGen.current) return;
      sourceRef.current = source;
      agentQueue.current = [];
      await runStep({ ...addStep(asked.name, null, null, engines), aliases: asked.aliases }, text, true);
      return;
    }
    // A plain yes / no to the entry on screen ("save it", "likh do") is never a new command ("save" = add a house).
    const plainYes = !!pendingRef.current && text.trim().split(/\s+/).length <= 4 && answerYesNo(text) != null;
    if (!plainYes && (await understand(text, g, source))) return;
    const question=isQuestion(text);
    if (question || /\b(total|hisaab|kul)\b|एकूण|कुल|हिसाब|हिशोब|ಲೆಕ್ಕ|ಒಟ್ಟು|கணக்கு|மொத்தம்|లెక్క|మొత్తం/i.test(text)) {
      const answer=await lookup(text,ctx.households,today,heardRef.current);
      if(g!==turnGen.current) return;
      if(answer) {
        offer(answer.choices??[]);
        // Service-job answers show the jobs behind them; any other answer clears an older breakdown.
        const jobRows = (await db.services.toArray()).filter((j) => mentions(text, j.name));
        setInsight(jobRows.length ? {
          title: { en: `Service jobs · ${jobRows[0].name}`, hi: `सेवा काम · ${jobRows[0].name}`, mr: `सेवेची कामे · ${jobRows[0].name}`, kn: `ಸೇವಾ ಕೆಲಸಗಳು · ${jobRows[0].name}`, ta: `சேவை வேலைகள் · ${jobRows[0].name}`, te: `సేవా పనులు · ${jobRows[0].name}` },
          amount: jobRows.some((j) => j.received !== null) ? jobRows.reduce((a, j) => a + (j.received ?? 0), 0) : null, direction: "in", partyName: jobRows[0].name,
          period: { en: "all dates", hi: "सभी तारीखें", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" },
          rows: jobRows.map((j) => ({ id: j.id, date: j.date, partyName: j.name, amount: j.received ?? 0, direction: "in" as const, raw: j.raw,
            label: { en: j.charged != null ? `Received (price ₹${j.charged})` : "Received", hi: j.charged != null ? `मिले (कीमत ₹${j.charged})` : "मिले", mr: j.charged != null ? `मिळाले (किंमत ₹${j.charged})` : "मिळाले", kn: j.charged != null ? `ಸಿಕ್ಕಿದ್ದು (ಬೆಲೆ ₹${j.charged})` : "ಸಿಕ್ಕಿದ್ದು", ta: j.charged != null ? `கிடைத்தது (விலை ₹${j.charged})` : "கிடைத்தது", te: j.charged != null ? `వచ్చింది (ధర ₹${j.charged})` : "వచ్చింది" } })),
        } : null);
        voiceMode.current=false;
        await say(answer.phrase,"answer");
        return;
      }
    }
    if(question && p) { await failed(); return; }
    if (p?.batch) {
      const batch=p.batch;
      if(answerYesNo(text)==="cancel") return cancelPending();
      // "Kitne?" -> "paanch sau": the amount goes in the column that was asked for.
      const said=parseAmountAnswer(text);
      if(batch.ask && said!==null && batch.rows.some(r=>r.charged===null&&r.received===null)) {
        return reviewBatch({...batch,ask:undefined,rows:batch.rows.map(r=>r.charged===null&&r.received===null?{...r,[batch.ask!]:said}:r)});
      }
      // "Kisne liya?" -> "Ramesh": the name, without "ne/ko/se".
      if(batch.credit && batch.rows.some(r=>!r.name.trim()) && said===null && !parseYesNo(text)) {
        const name=text.replace(/[?.!।,]/g," ").split(/\s+/).filter(w=>w && !/^(ne|ko|se|ka|ki|ke|ji|ने|को|से|का|की|के)$/i.test(w)).slice(0,3).join(" ");
        if(name) return reviewBatch({...batch,rows:batch.rows.map(r=>r.name.trim()?r:{...r,name:name.replace(/^\p{Ll}/u,c=>c.toUpperCase())})});
      }
      if(text.trim().split(/\s+/).length<=3 && answerYesNo(text)==="yes" && batch.rows.every(completeRow)) return confirmPending();
      const unnamed=batch.rows.findIndex(r=>!r.name.trim());
      if(unnamed>=0 && !parseYesNo(text) && parseAmountAnswer(text)===null) {
        return reviewBatch({...batch,rows:batch.rows.map((r,i)=>i===unnamed?{...r,name:text}:r)});
      }
      const kind=moneyKind(text);
      if(kind!=="unspecified" && batch.rows.some(r=>r.unspecified!==null) && parseAmountAnswer(text)===null) {
        return reviewBatch({...batch,rows:batch.rows.map(r=>r.unspecified===null?r:{...r,[kind]:r.unspecified,unspecified:null})});
      }
      const candidates=batch.rows.filter(r=>mentions(text,r.name));
      const n=parseAmountAnswer(text);
      if(candidates.length===1 && n!==null) {
        const row=candidates[0];
        if(kind==="unspecified" && row.received!==null && row.charged!==null) return ask(batchPhrase(batch),"confirm");
        const field=kind!=="unspecified"?kind:row.charged===null&&row.received!==null?"received":row.received===null&&row.charged!==null?"charged":"unspecified";
        return reviewBatch({...batch,rows:batch.rows.map(r=>r!==row?r:{...r,unspecified:null,[field]:n})});
      }
      return ask(batchPhrase(batch),"confirm");
    }
    // ---- answering the read-back
    if (mode === "confirm" && p) {
      const yn = answerYesNo(text);
      // "likh do" / "save it" save; "Ramesh 700 likh do" with another amount is a change, not a yes.
      const said = parseAmountAnswer(text);
      const shown = p.draft?.amount ?? p.ledger?.amount ?? p.salary?.amount ?? null;
      if (yn === "yes" && (said == null || shown == null || said === shown)) return confirmPending();
      if (yn === "cancel") return cancelPending();
      // Someone else talking (a long stretch, or yes/no buried in other talk): never save, delete or
      // change her entry on that; ask for a plain yes. A second time, leave it on screen for the buttons.
      const sideTalk = !yn && text.trim().split(/\s+/).length > 12;
      if (sideTalk) {
        confirmRetries.current += 1;
        if (confirmRetries.current >= 2) return leaveUnconfirmed();
        return ask(V.sideTalk(heardRef.current), "confirm");
      }
      if (p.kind === "household") {
        if (yn === "no") return cancelPending();
        return ask((x) => P.repeatConfirm[x], "confirm");
      }
      const corr = applyCorrection(text, p.draft!, ctx);
      if (corr) return completeDraft(corr.draft); // re-read with the corrected field (same draft id)
      if (yn === "no") { correctionAsks.current = 0; return ask((x) => P.askWhat[x], "correction"); }
      return ask((x) => P.repeatConfirm[x], "confirm");
    }
    if (mode === "correction" && p?.draft) {
      if (answerYesNo(text) === "cancel") return cancelPending();
      const corr = applyCorrection(text, p.draft, ctx);
      if (corr) return completeDraft(corr.draft);
      correctionAsks.current += 1;
      if (correctionAsks.current >= 2) { setAwait("confirm"); voiceMode.current = false; setPhase("idle"); return; } // keep the draft; use the buttons
      return ask((x) => P.askWhat[x], "correction");
    }
    // ---- answering a single missing field
    if (mode === "household" && p?.draft) {
      const id = parseHouseholdAnswer(text, ctx);
      if (id) return completeDraft({ ...p.draft, household_id: id, household_guess: null });
      if (answerYesNo(text) === "cancel" || answerYesNo(text) === "no") return cancelPending();
      // she may have re-said the whole sentence
      const re = parseUtterance(text, ctx);
      if (re.intent === "log" && re.draft?.household_id) return completeDraft({ ...p.draft, ...stripNulls(re.draft) });
      return ask((x) => askHousehold(voiceHouseholds(), x, null), "household");
    }
    if (mode === "amount" && p?.draft) {
      const amt = parseAmountAnswer(text);
      if (amt != null) return completeDraft({ ...p.draft, amount: amt });
      if (answerYesNo(text) === "cancel" || answerYesNo(text) === "no") return cancelPending();
      return ask((x) => P.askAmount[x], "amount");
    }
    if (mode === "type" && p?.draft) {
      const ty = parseTypeAnswer(text);
      if (ty) return completeDraft({ ...p.draft, type: ty, amount: ty === "work" || ty === "leave" ? null : p.draft.amount });
      if (answerYesNo(text) === "cancel" || answerYesNo(text) === "no") return cancelPending();
      return ask((x) => P.askType[x], "type");
    }
    if (mode === "name" && p?.hd) {
      if (answerYesNo(text) === "cancel") return cancelPending();
      // Keep the whole name ("Mehta House"); a single word gets "ji" as before ("Mehta" -> "Mehta ji").
      const words = text.replace(/[^\p{L}\p{M}\s]/gu, " ").trim().split(/\s+/).filter((w) => !/^(naam|name|hai|है|ghar|घर|ka|का|nav|नाव|aahe|आहे|is|it's|its)$/i.test(w));
      if (!words.length) return ask((x) => P.askName[x], "name");
      const title = words.map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join(" ");
      const display = words.length === 1 && !/(ji|जी)$/i.test(title) ? `${title} ji` : title;
      return completeHousehold({ ...p.hd, display_name: display, aliases: [] });
    }
    if (mode === "pay" && p?.hd) {
      const amt = parseAmountAnswer(text);
      if (amt != null) return completeHousehold({ ...p.hd, monthly_pay: amt });
      if (/\b(skip|later|baad mein|baad me|pata nahi|nahi pata|abhi nahi|not sure)\b|बाद में|पता नहीं|नंतर/i.test(text) || answerYesNo(text) === "no") return completeHousehold({ ...p.hd, monthly_pay: 0 });
      if (answerYesNo(text) === "cancel") return cancelPending();
      return ask((x) => P.askPay[x], "pay");
    }

    // ---- a new command
    setAwait("command");
    if (p) setPend(null);
    let r = parseUtterance(text, ctx);
    if (question && r.intent !== "total" && r.intent !== "today") {
      await failed();
      return;
    }
    if (!question && r.intent !== "add_household" && !ctx.households.some(h=>[h.display_name,...h.aliases].some(n=>mentions(text,n))) &&
      !/ji\b|जी|chutti|छुट्टी|सुट्टी|bartan|jhaadu/i.test(text)) {
      const rows=parseServices(text);
      if(rows) return reviewBatch({id:uid("job"),date:serviceDate(text,today),raw:text,rows,language:heardRef.current});
    }
    // The language model: always when the rules are unsure; in Best mode also to check any sentence that
    // is not crystal clear (long, several names or amounts: often someone else talking in between).
    const best = plan().llm === "check";
    const checkIt = best && r.intent !== "add_household" && needsCheck(text, r.confidence,
      hhRef.current.filter((h) => mentions(text, h.display_name) || h.aliases.some((a) => mentions(text, a))).length,
      (text.match(/\d+|सौ|हज़ार|हजार|sau|hazaar|hazar/gi) ?? []).length);
    if (r.intent === "unknown" || r.confidence < 0.6 || checkIt) {
      const keys = await getKeys();
      if (g !== turnGen.current) return;
      if ((keys.sarvam || keys.anthropic) && !OFFLINE() && labControls().llm !== "off" && !agentTried.current) {
        const llm = await llmParse(text, ctx.households, today, keys); // bounded (12 s, no retries)
        if (g !== turnGen.current) return; // she moved on while we waited
        if (llm && llm.intent !== "unknown" && llm.confidence > r.confidence) r = llm;
      }
    }
    switch (r.intent) {
      case "log":
        return completeDraft(r.draft!);
      case "add_household":
        return completeHousehold(r.householdDraft!);
      case "total": {
        const month = r.month ?? monthKey(today);
        setLastAnswer({ household_id: r.household_id ?? null, month });
        const [es, ps] = await Promise.all([entriesForMonth(month), paymentsForMonth(month)]);
        if (g !== turnGen.current) return;
        if (r.household_id) {
          const h = hhRef.current.find((x) => x.id === r.household_id)!;
          const pd = computePayday(h, es, month, ps);
          setInsight(null);
        await say((x) => paydayPhrase(h, pd, x), "answer", r.via);
        } else {
          const real = hhRef.current.filter((h) => !h.demo && isEmployer(h)); // salary totals: employers only, never people she pays
          const list = real.length ? real : hhRef.current.filter(isEmployer); // demo balances never mix with real ones
          const items = list.map((h) => ({ h, p: computePayday(h, es, month, ps) }));
          setInsight(null);
        await say((x) => allTotalsPhrase(items, x), "answer", r.via);
        }
        voiceMode.current = false;
        return;
      }
      case "today": {
        const es = await entriesBetween(r.date!, r.date!);
        if (g !== turnGen.current) return;
        setInsight(null);
        await say((x) => todayPhrase(es, hhRef.current, x, r.date!, today), "answer", r.via);
        voiceMode.current = false;
        return;
      }
      default:
        await failed();
    }
  }, [ask, say, completeDraft, completeHousehold, confirmPending, cancelPending, leaveUnconfirmed]);

  /** One turn: handled as before; while test mode is on it is also logged (words, replies, the draft). */
  const handle = useCallback(async (raw: string, source: "voice" | "typed", g: number, meta: TurnMeta = {}) => {
    if (g !== turnGen.current) return;
    clockRef.current = meta.at ?? null;
    // Replies stay in the language she chose. With "always answer in this language" turned off (Settings), they
    // follow the language of these words (Sarvam's detection helps; a bare "haan" keeps the last one).
    heardRef.current = readReplyLock() ? spokenRef.current : spokenLanguage(raw, meta.heard, heardRef.current);
    // In a call about her notes: "I forgot", "play it" are the call's to answer.
    const icpt = interceptRef.current;
    if (icpt && meta.engine !== "note" && raw.trim() && (await icpt(raw))) { if (g === turnGen.current && phaseRef.current === "thinking") setPhase("idle"); return; }
    // No internet: a question is answered now from the records; a new entry is kept for the call back.
    if (meta.offlineNote && raw.trim() && OFFLINE() && !pendingRef.current && !wantsAnswer(raw)
      && !(justSaved.current && isPlainYes(raw))) { justSaved.current = false; await keepNote(meta.audio ?? null, "mic", raw.trim()); return; }
    const engine = meta.engine ?? (source === "typed" ? "typed" : "voice");
    readBackHook.current = null; // a new sentence: nothing stays armed from an older one
    const turn: TurnInfo = { id: uid("u"), text: raw.trim(), lang: heardRef.current, engine, audio: meta.audio ?? null, at: Date.now(), stored: false };
    turnRef.current = turn;
    if (!pendingRef.current) recordTurn.current = turn;
    if (turn.text) logXRay({ id: turn.id, at: turn.at, text: turn.text, lang: turn.lang, engine, sttMs: meta.sttMs, hasAudio: !!meta.audio, audio: xrayOn() ? meta.audio ?? null : null });
    const tid = beginTrial({
      text: raw, source: source === "typed" ? "typed" : engine.startsWith("pod") ? "pod" : "mic", engine, lang: micLangRef.current,
      awaiting: awaiting.current, audio: meta.audio, listenMs: meta.listenMs, sttMs: meta.sttMs, households: hhRef.current,
    });
    if (!tid) return handleCore(raw, source, g);
    trialRef.current = tid;
    try {
      await handleCore(raw, source, g);
    } finally {
      if (trialRef.current === tid) trialRef.current = null;
      void finishTrial(tid, { result: pendingSummary(pendingRef.current, hhRef.current) });
    }
  }, [handleCore]);

  handleRef.current = handle;

  /** After a voice turn: in a session, re-open the mic - but only if the reply played and nothing newer happened. */
  // Saving or cancelling advances the turn counter internally, so the session flag (not the counter) decides:
  // a tap, typing, navigation by tap or a mic problem all end the session explicitly.
  const rearm = (_g: number, force = false) => {
    if (!sessionRef.current || listener.current || saving.current) return;
    if (!force && !lastPlayed.current) { setSession(false); return; } // never listen after a reply she may not have heard
    if (++sessionTurns.current > SESSION_MAX_TURNS) { setSession(false); return; }
    void startListening(pendingRef.current ? awaiting.current : "command");
  };

  const endSession = useCallback(() => {
    setSession(false);
    listener.current?.abort();
    listener.current = null;
    voiceMode.current = false;
    if (phaseRef.current === "listening") setPhase("idle");
  }, []);

  const PLACE: Record<string, string> = { assistant: "#/", records: "#/records", people: "#/people", overview: "#/overview", settings: "#/settings", profiles: "#/profiles", work: "#/work", language: "#/language", account: "#/account", pod: "#/pod", menu: "#/menu" };
  /** Voice commands: replay, detail, mute, end, help, language, navigation. A draft on screen is always kept. */
  const runCommand = async (c: Command, g: number) => {
    const l = heardRef.current;
    voiceMode.current = sessionRef.current;
    switch (c.kind) {
      case "replay": {
        const fn = pendingRef.current?.readBack ?? lastSaid.current;
        if (fn) await say(fn, "question", undefined, { log: false });
        return;
      }
      case "detail":
        await say(detail(insightRef.current?.rows ?? [], l), "answer");
        return;
      case "undo":
        patchXRay(turnRef.current?.id, { path: "command" });
        await undoLast();
        return;
      case "add_profile":
        await runTask({ kind: "task", task: "add_profile", name: null, lang: null });
        return;
      case "xray":
        patchXRay(turnRef.current?.id, { path: "command" });
        setXRay(c.on);
        await say(T.xray(c.on, l), "info");
        return;
      case "delete_all":
        patchXRay(turnRef.current?.id, { path: "command" });
        noteXRay(turnRef.current?.id, "refused: the whole diary is never deleted by voice");
        await say(noDeleteAll(l), "answer");
        return;
      case "mute":
        voiceAction.current = "mute";
        addTurn({ who: "app", text: V.muted(l)(lang()).display, byLang: inEveryLang(V.muted(l), lang()), kind: "info" });
        setSpeechMuted(true); // immediately, not after the next render
        controlsRef.current.setMuted?.(true);
        setPhase("idle");
        // She muted on purpose and may say "awaaz chalu": the mic re-opens once more. After that, replies she
        // cannot hear end the session (the rule: never listen after a reply she may not have heard).
        lastPlayed.current = true;
        return;
      case "unmute":
        voiceAction.current = "mute";
        setSpeechMuted(false);
        controlsRef.current.setMuted?.(false);
        await say(V.unmuted(l), "info");
        return;
      case "pause":
        endSession();
        await say(V.paused(l, !!pendingRef.current), "info");
        lastPlayed.current = false; // so nothing re-arms
        return;
      case "end":
        endSession();
        await say(V.ended(l), "info");
        lastPlayed.current = false; // so nothing re-arms
        return;
      case "continue":
        if (!sessionRef.current) setSession(true);
        await say(V.goOn(l), "question");
        return;
      case "help":
        await say(V.help(l, { draft: !!pendingRef.current, name: hhRef.current.find((h) => isEmployer(h))?.display_name ?? "Sharma ji" }), "answer");
        return;
      case "greeting":
        voiceMode.current = sessionRef.current;
        await say(V.greeting(l, c.thanks), "answer");
        return;
      case "language":
        chooseLanguage(c.lang);
        ctxRef.current = { ...ctxRef.current, lang: c.lang };
        await say(V.language(c.lang), "info");
        return;
      case "navigate": {
        // "profile badlo": the picker screen has no microphone, so switch (or ask which one) right here
        if (c.to === "profiles") { await runTask({ kind: "task", task: "switch_profile", name: null, lang: null }); return; }
        voiceAction.current = "nav";
        const hash = c.partyId ? `#/people/${encodeURIComponent(c.partyId)}` : PLACE[c.to];
        controlsRef.current.navigate?.(hash);
        await new Promise((r) => setTimeout(r, 60)); // let the page render before announcing it
        if (g !== turnGen.current) return;
        await say(V.opened(c.to, l, c.partyName), "info");
        return;
      }
    }
  };

  /** Speak button: one tap starts a hands-free session; a second tap stops listening. Tapping while it speaks stops the voice and listens. */
  const toggleMic = useCallback(() => {
    if (phaseRef.current === "listening") return stopListening();
    podTurn.current = false; // she tapped the phone: listen with the phone
    if (!sessionRef.current) setSession(true);
    void startListening(pendingRef.current ? awaiting.current : "command");
  }, [startListening, stopListening]);

  const submitText = useCallback((text: string) => {
    const g = bump();
    podTurn.current = false;
    setSession(false); // typing means hands-free is off
    listener.current?.abort();
    listener.current = null;
    stopSpeaking();
    setNotice(null);
    void handle(text, "typed", g).catch(()=>{ if(g===turnGen.current) void say(x=>P.notUnderstood[x],"error"); });
  }, [handle]);

  /**
   * Speech that was recognised outside the phone microphone (the Echo Pod over Bluetooth): handled exactly
   * like words spoken to the phone. `showPhase` lets the pod show "listening" / "thinking" on screen.
   */
  const submitVoice = useCallback((text: string, meta: TurnMeta = {}) => {
    // The pod heard nothing, but the app has moved on (it is answering an earlier sentence): that answer is newer
    // than this empty listen, so it is not cut off. (A press just after a listen ended used to do that.)
    // ("thinking" with a listener still open is her own "done speaking" tap on an empty listen: that one is handled.)
    if (!text.trim() && meta.engine?.startsWith("pod") && (phaseRef.current === "speaking" || (phaseRef.current === "thinking" && !listener.current))) return;
    const g = bump();
    listener.current?.abort();
    listener.current = null;
    // Spoken into the Echo Pod: a question that follows is answered through the pod (see startListening).
    if (meta.engine?.startsWith("pod")) { podTurn.current = true; voiceMode.current = true; }
    stopSpeaking();
    setNotice(null);
    setPhase("thinking");
    void handle(text, "voice", g, meta).catch(() => { if (g === turnGen.current) void say((x) => P.notUnderstood[x], "error"); });
  }, [handle]);
  const showPhase = useCallback((p: Phase) => {
    if (p === "listening") { bump(); listener.current?.abort(); listener.current = null; stopSpeaking(); }
    // The pod stopped listening (heard her, or gave up): its slot is free for the next listen.
    else if (listener.current && listener.current === podListener.current) { listener.current = null; podListener.current = null; }
    setPhase(p);
  }, []);

  /** Stop everything the app is saying or listening to. Keeps the draft. (Mute, navigation.) */
  const interrupt = useCallback(() => {
    bump();
    setSession(false);
    listener.current?.abort();
    listener.current = null;
    voiceMode.current = false;
    stopSpeaking();
    setInterim("");
    if (phaseRef.current !== "idle") setPhase("idle");
  }, []);

  /** "Hear again": replays the current read-back (or the last reply) through the same playback path. */
  const replay = useCallback(async () => {
    bump();
    listener.current?.abort();
    listener.current = null;
    voiceMode.current = false;
    const fn = lastSaid.current ?? pendingRef.current?.readBack;
    if (!fn) return;
    await say(fn, "question", undefined, { log: false });
  }, [say]);

  /** Quick buttons (Worked / Leave / Advance / Extra): a draft built by hand goes to the same confirmation. */
  const startDraft = useCallback((d: Omit<Draft, "id" | "confidence" | "raw_text" | "household_guess"> & Partial<Draft>) => {
    bump();
    listener.current?.abort();
    listener.current = null;
    voiceMode.current = false;
    setNotice(null);
    sourceRef.current = "manual";
    const draft: Draft = { household_guess: null, raw_text: "(added by hand)", confidence: 1, ...d, id: undefined };
    void completeDraft(ensureDraftId(draft));
  }, [completeDraft]);

  /** The correction form changes the pending draft directly (kept when the screen language changes). */
  const patchDraft = useCallback((patch: Partial<Draft>) => {
    const p = pendingRef.current;
    if (!p?.draft) return;
    const d = { ...p.draft, ...patch, id: p.draft.id };
    if (patch.type === "work" || patch.type === "leave") d.amount = null;
    const ok = draftComplete(d);
    const fn:PhraseFn|null=ok ? entryReadBack(d, { h: hhRef.current.find((h) => h.id === d.household_id), name: d.household_guess ?? "?" }, new Date(), replyLangOf(d.raw_text)) : null;
    lastSaid.current=fn;
    setPend({kind:"entry",draft:d,readBack:fn});
    if (ok) setAwait("confirm");
  }, []);

  /** Correction finished in the form: read the corrected entry back. */
  const rereadDraft = useCallback(() => {
    const p = pendingRef.current;
    if (!p?.draft) return;
    bump();
    voiceMode.current = false;
    void completeDraft(p.draft);
  }, [completeDraft]);

  /** "Say the correction": ask what to change, then listen (only if the question played). */
  const sayCorrection = useCallback(() => {
    bump();
    voiceMode.current = true;
    correctionAsks.current = 0;
    void ask((x) => P.askWhat[x], "correction");
  }, [ask]);

  // Speak the welcome line once per first run.
  const welcomed = useRef(false);
  const welcome = useCallback(() => {
    if (welcomed.current) return;
    welcomed.current = true;
    void say((x) => P.welcome[x], "info");
  }, [say]);

  // Test lab: the laptop check (tools/app_check.py, over USB) types sentences and reads what the app understood.
  // Only while test mode is on. It never saves by itself: the check cancels every entry it opens.
  useEffect(() => {
    const w = window as unknown as { __mhTest?: unknown };
    const set = () => {
      if (!getLab().enabled) { delete w.__mhTest; return; }
      w.__mhTest = {
        say: (text: string) => submitText(text),
        cancel: () => { if (pendingRef.current) void cancelPending(); },
        mute: (m: boolean) => setSpeechMuted(m),
        // the laptop check can run without the model (the offline rules only; no Sarvam calls)
        model: (on: boolean) => setLab({ llm: on ? "auto" : "off" }),
        // the agent's evaluation sets against the real model (spends a few Sarvam calls: ask first)
        agentEval: async (opts?: { only?: string; sets?: ("think" | "actions")[] }) => (await import("./lib/agentEvalRun")).runAgentEval(await getKeys(), opts),
        snapshot: () => ({
          phase: phaseRef.current, awaiting: awaiting.current, history: historyRef.current,
          pending: pendingRef.current ? JSON.parse(JSON.stringify(pendingRef.current)) : null,
        }),
      };
    };
    set();
    const off = onLabChange(set);
    return () => { off(); delete w.__mhTest; };
  }, [submitText, cancelPending]);

  return {
    choices, micLang, micAuto, chooseMicLang, listenLang, answerIn,
    editBatch:(batch:ServiceBatch,read=false)=>{if(saving.current)return;interrupt();offer([]);void reviewBatch(batch,read);},
    phase, interim, turns, pending, lastAnswer, awaiting: awaitingState, voice, saveState, notice, setNotice,
    /** The last save by voice (who, how much, which way, new balance) with its UNDO. */
    savedCard, closeSavedCard: () => setSavedCard(null),
    undoLast: () => { interrupt(); void undoLast(); },
    toggleMic, submitText, submitVoice, showPhase, confirmPending, cancelPending, welcome, say, interrupt, replay, startDraft, patchDraft,
    /** Pod audio with no internet: kept as a voice note (the app calls her back). */
    keepNoteAudio: (audio: Blob, text?: string) => { const g = bump(); podTurn.current = true; void keepNote(audio, "pod", text).then(() => { if (g === turnGen.current) setPhase("idle"); }); },
    /** "Add now" on a kept note: the phone's own listening, right away, with no internet. */
    addNowLive: async (noteId: string) => {
      await updateNote(noteId, { state: "done" });
      interrupt();
      await say(buildReply((x, sp) => ({
        en: "Say it once more. I will write it now, without internet.",
        hi: sp ? "एक बार फिर बोलिए। मैं अभी बिना इंटरनेट के लिख लूँगा।" : "Ek baar phir boliye. Main abhi bina internet ke likh lunga.",
        mr: "पुन्हा एकदा सांगा. मी आत्ताच इंटरनेटशिवाय लिहून घेतो.",
        kn: "ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ. ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆಯೇ ಈಗ ಬರೆದುಕೊಳ್ಳುತ್ತೇನೆ.",
        ta: "இன்னொரு முறை சொல்லுங்கள். இணையம் இல்லாமலே இப்போது எழுதுகிறேன்.",
        te: "మళ్ళీ ఒకసారి చెప్పండి. ఇంటర్నెట్ లేకుండానే ఇప్పుడు రాస్తాను.",
      })[x], heardRef.current), "question");
      liveOnce.current = true;
      void startListening("command");
    },
    setIntercept: (fn: ((text: string) => Promise<boolean>) | null) => { interceptRef.current = fn; },
    /** The call back: answered on the phone (phone mic and speaker only), on the pod, or over (null). */
    callRoute: (r: "phone" | "pod" | null) => {
      setCallRoute(r);
      if (r) podTurn.current = r === "pod";
      if (isNative()) void EchoNative.audioRoute({ phoneOnly: r === "phone" }).catch(() => undefined);
    },
    /** Open the mic for her answer (the call back is hands-free). live: the phone's own listening, even offline. */
    listenNow: (live = false) => {
      if (listener.current) return;
      if (live) liveOnce.current = true;
      void startListening(pendingRef.current ? awaiting.current : "command");
    },
    /** Ask the waiting question again (the read-back of the entry on screen). */
    sayPending: async () => { const fn = pendingRef.current?.readBack; if (fn) await say(fn, "question"); },
    rereadDraft, sayCorrection, insight, session, endSession,
    /** True once if the last route / mute change came from a voice command (so the shell does not interrupt it). */
    consumeVoiceAction: (kind: "nav" | "mute") => { if (voiceAction.current === kind) { voiceAction.current = null; return true; } return false; },
    /** Correction form for money going out: edits the pending draft in place. */
    patchLedger: (patch: Partial<LedgerDraft>) => {
      const p = pendingRef.current;
      if (!p?.ledger) return;
      const d = { ...p.ledger, ...patch, id: p.ledger.id };
      const ok = !!(d.amount && d.amount > 0) && !!(d.party_id || d.party_name);
      setPend({ kind: "ledger", ledger: d, open: p.open, readBack: ok ? ledgerReadBack(d, hhRef.current, p.open ?? []) : null });
      if (ok) setAwait("confirm");
    },
  };
}

function stripNulls(d: Draft): Partial<Draft> {
  const out: Partial<Draft> = {};
  for (const [k, v] of Object.entries(d)) if (v != null && !(Array.isArray(v) && !v.length)) (out as Record<string, unknown>)[k] = v;
  delete out.id;
  return out;
}

export type { Phrase };

/** A reply's screen text in every screen language (the one just built is reused). */
function inEveryLang(fn: PhraseFn, l: Lang, ph: Phrase = fn(l)): Record<ScreenLang, string> {
  const out = { en: ph.en ?? ph.display } as Record<ScreenLang, string>;
  for (const x of SPOKEN_LANGS) out[x] = x === l ? ph.display : fn(x).display;
  return out;
}
