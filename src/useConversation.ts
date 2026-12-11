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
import { amendOneRow, batchPhrase, completeRow, isQuestion, mentions, moneyKind, nameKey, parseServices, sameName, serviceDate, type ServiceBatch } from "./lib/services";
import { liveServices, saveServiceBatch, saveLedgerDraft, saveSalaryOnce, householdMonthEntries, householdMonthPayments } from "./lib/db";
import { resolve, withClarification, findParty, guessName, amountOf, type ConvContext, type Measure } from "./lib/assistant";
import { answerMoney, creditInsight, ledgerReadBack, partyLabel, type Insight, type LedgerDraft } from "./lib/answers";
import { openObligations, toPay as toPayFor } from "./lib/ledger";
import { alreadyWritten, answers as R, dueNowAnswer, detail, DETAIL_WORDS, entryReadBack, householdReadBack, paymentReadBack, personUpdateReadBack, saved as S, spokenAnswer, voice as V } from "./lib/replies";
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
  listen, played, setMuted as setSpeechMuted, speak, speechSupported, stopSpeaking, tone, type Listener, type PlayOutcome,
} from "./lib/speech";
import { recordWithSarvamRealtime } from "./lib/realtime";
import { needsCheck, plan } from "./lib/quality";
import { getKeys, llmParse, recordWithSarvam, sarvamKeyterms } from "./lib/upgrades";
import { agentDecide } from "./lib/decide";
import { addRequest, addStep, describeStep, monthlyRequest, oweDirection, personIn, type AgentState, type Step } from "./lib/agent";
import { creditRule } from "./lib/creditRules";
import { readReplyLock } from "./lib/replyLang";
import { creditByCustomer, enginesOf, spendPartyId } from "./lib/categories";
import { jobItems, spendItems } from "./lib/itemRules";
import { getWorker } from "./lib/db";
import { credit as CR, agentSay } from "./lib/replies/credit";
import { matchCustomer, openEntries, pickEntry, planPayback, type OpenEntry } from "./lib/payback";
import { itemsLine } from "./lib/items";
import { podLink } from "./lib/podLink";
import { spokenLanguage } from "./lib/spokenLang";
import { SPOKEN_LANGS } from "./lib/langs";
import { beginTrial, finishTrial, getLab, setLab, LAB_DEFAULTS, labControls, logSpeechError, markDraft, onLabChange, pendingSummary, trialReply, wantAudio } from "./lib/lab";
import { b64ToBlob, canTapeBesideRecognizer, startTape } from "./lib/audio";
import { isNative } from "./native/echo";
import { takeNativeAudio } from "./native/speechShims";
import { haptic } from "./lib/haptics";
import { monthKey } from "./lib/dates";
import { takeTime, whenLabel, whenSpeech } from "./lib/when";
import { draftComplete, ensureDraftId, saveDraftOnce } from "./lib/drafts";
import type { StrKey } from "./lib/i18n";
import { cloudLimited } from "./lib/cloud";

/** Her words as she said them, time included, when the time was read separately. */
function saidOf(p: Pending, raw: string): string {
  return p.said && raw.trim() === p.said.rest.trim() ? p.said.raw : raw;
}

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
}

/**
 * Her answer to a read-back that is not a plain yes: only a work entry (a draft) can be corrected word by word.
 * A new house, salary, money to pay or a credit-book entry: "no" drops it, anything else asks again.
 */
export function readBackNext(p: Pick<Pending, "kind" | "draft">, yn: string | null): "cancel" | "ask_again" | "correct" {
  if (p.draft) return "correct";
  return yn === "no" ? "cancel" : "ask_again";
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
  /** A clock time she said ("shaam 5 baje"), saved as the entry's time instead of the moment she confirms. */
  time?: string;
  /** Her whole sentence, when the time was taken out of it before reading the amount. */
  said?: { raw: string; rest: string };
}

/** The day a pending entry is for. */
export function pendingDate(p: Pending): string | null {
  return p.ledger?.date ?? p.salary?.date ?? p.batch?.date ?? p.draft?.date ?? null;
}

export type VoiceStatus = "idle" | "loading" | "playing" | "done" | "unsure" | "failed" | "muted" | "interrupted";
export interface VoiceState {
  status: VoiceStatus;
  reason?: string;
}
export type SaveState = "idle" | "saving" | "saved" | "failed";
/** How the words of a turn were heard (Test lab). */
export interface TurnMeta { engine?: string; audio?: Blob | null; listenMs?: number; sttMs?: number; heard?: ScreenLang }

let turnId = 0;
const MIC_AUTO = "mh-mic-auto";
function readMicAuto(): boolean { try { return localStorage.getItem(MIC_AUTO) !== "0"; } catch { return true; } }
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
const HOW_MUCH = /kitna|kitne|kitni|how much|baaki|baki|hisaab|hisab|कितना|कितने|कितनी|बाकी|हिसाब|किती|हिशोब|ಎಷ್ಟ|ಬಾಕಿ|ಲೆಕ್ಕ|எவ்வளவு|பாக்கி|கணக்கு|ఎంత|బాకీ|లెక్క/iu;
// "Open it?" answered with "kholo" / "open" / "ತೆರೆ" (also as heard: "ತೇರಿ")
const OPEN_IT = /^(?:haan |ha |ok |han )?(?:kholo|khol do|kholiye|kholna|open|open it|show|dikhao|खोलो|खोल दो|खोलिए|दिखाओ|उघडा|उघड|दाखवा|ತೆರೆ|ತೆರೆಯಿರಿ|ತೆರೆಯಿ|ತೆರಿ|ತೇರಿ|ತೆಗಿ|ತೋರಿಸು|திற|திறங்க|திறக்கவும்|காட்டு|తెరువు|తెరవండి|తెరు|చూపించు)[.!।]?$/iu;
const BATCH_TOTAL = /\b(total|kul|sum|sab jod|sab jodo|jod do|jodo|kitna hua|kitne hue|kitna hai)\b|कुल|जोड़|एकूण|किती झाले/i;

/** What a voice command may do outside the conversation (provided by the app shell). */
export interface VoiceControls {
  navigate?: (hash: string) => void;
  setMuted?: (muted: boolean) => void;
  /** Screen language. English on screen = the app also listens in Indian English and answers in English. */
  screen?: ScreenLang;
}

const SESSION_MAX_TURNS = 40; // a hands-free session never runs forever

/** A question about what is due ("kisko kitna dena baaki hai?", "who owes me?"), in any of her languages. */
const DUE_WORDS = /baa?ki|बाकी|बकाया|\bdue\b|\bowe|lena|लेना|dena|देना|शिल्लक|येणे|घेणे|ಬಾಕಿ|ಬರಬೇಕು|ಕೊಡಬೇಕು|பாக்கி|வர வேண்டும்|தர வேண்டும்|బాకీ|రావాలి|ఇవ్వాలి/i;

export function useConversation(spoken: Lang, households: Household[], scope = "real", controls: VoiceControls = {}) {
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
  const offer = (options:Choice[]) => { choicesRef.current=options; setChoices(options); pickRef.current=null; };
  /** While she is asked which udhaar a payment is for: the open entries, and what to do with her pick. */
  const pickRef = useRef<{ open: OpenEntry[]; run: (i: number | "all") => Promise<void> } | null>(null);
  /** The bigger amount she was told he did not owe; saying it again keeps it. */
  const overRef = useRef<{ key: string; amount: number } | null>(null);
  const [micLang,setMicLang] = useState<ScreenLang>(spoken);
  const micLangRef = useRef<ScreenLang>(spoken);
  // The mic listens for HER language, never the screen's: an English screen does not make her speak English.
  // With a Sarvam key the language is detected for every sentence ("auto"); the phone's own recogniser
  // needs one language, her spoken language (or the one she chose in Menu).
  useEffect(()=>{micLangRef.current=spoken;setMicLang(spoken);},[spoken]);
  const [micAuto, setMicAutoState] = useState<boolean>(() => readMicAuto());
  const micAutoRef = useRef(micAuto);
  const chooseMicLang=(l:ScreenLang|"auto")=>{
    interrupt();
    const auto = l === "auto";
    micAutoRef.current = auto; setMicAutoState(auto); writeMicAuto(auto);
    if (!auto) { micLangRef.current=l; setMicLang(l); heardRef.current = l; }
  };
  /** The language of her last sentence: every reply is spoken (and read back) in it. */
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
  const langRef = useRef<Lang>(spoken);
  const listener = useRef<Listener | null>(null);
  const voiceMode = useRef(false); // true when the last input was spoken -> keep the loop hands-free
  const podTurn = useRef(false); // the last thing she said came through the Echo Pod
  const podListener = useRef<Listener | null>(null); // the current listen is the pod's (see startListening)
  const turnGen = useRef(0); // bumped by every user action; late results from older turns are ignored
  const sayGen = useRef(0);
  const confirmRetries = useRef(0);
  const lastQuestion = useRef<PhraseFn>(() => ({ display: "", speech: "" }));
  const lastSaid = useRef<PhraseFn | null>(null);
  const handleRef = useRef<(t: string, s: "voice" | "typed", g: number, meta?: TurnMeta) => Promise<void>>(async () => undefined);
  const trialRef = useRef<string | null>(null); // Test lab: the turn being logged
  const correctionAsks = useRef(0);
  const askRetries = useRef(0);
  const saving = useRef(false);
  const lastSaved = useRef<{ id: string; at: number } | null>(null);
  const sourceRef = useRef<"voice" | "typed" | "manual">("voice");
  useEffect(() => { hhRef.current = households; }, [households]);
  useEffect(() => { langRef.current = spoken; heardRef.current = spoken; }, [spoken]);
  // Keep this scope's memory so leaving the demo (or a page) and coming back restores the draft and context.
  useEffect(() => {
    SNAPSHOTS.set(scope, { turns, pending, awaiting: awaitingState, ctx: ctxRef.current, insight, clarify: clarifyRef.current });
  }, [scope, turns, pending, awaitingState, insight]);

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const setAwait = (a: Awaiting) => { awaiting.current = a; setAwaitingState(a); };
  /** The time said in this turn, waiting for the entry it belongs to. */
  const turnTime = useRef<{ time: string; raw: string; rest: string } | null>(null);
  const setPend = (next: Pending | null) => {
    let p = next;
    if (p) {
      const prev = pendingRef.current;
      const t = turnTime.current;
      if (t && p.time === undefined) { p = { ...p, time: t.time, said: { raw: t.raw, rest: t.rest } }; turnTime.current = null; }
      else if (p.time === undefined && prev?.time && prev.kind === p.kind) p = { ...p, time: prev.time, said: prev.said }; // a correction keeps it
    }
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
  const bump = () => ++turnGen.current;
  /** Hindi or Marathi for phrases that exist only in those two: her last language (English -> her own). */
  const lang = (): Lang => (heardRef.current === "en" ? langRef.current : heardRef.current);
  /** Language for a read-back: the language she is speaking now (set once per turn by spokenLanguage, and kept
   *  until she clearly speaks another one). Never re-guessed from loanwords: "advance" in Kannada is Kannada. */
  const replyLangOf = (_raw?: string): ScreenLang => heardRef.current;
  /** Households the voice can match: real ones first, so a demo "Sharma ji" never wins over hers. */
  const voiceHouseholds = () => [...hhRef.current].sort((a, b) => Number(!!a.demo) - Number(!!b.demo));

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
    if (kind === "saved") { tone("saved"); haptic("success"); }
    if (kind === "error") { tone("error"); haptic("error"); }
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
    if (offline && !isNative()) return micProblem("offline"); // buttons still work
    const keys = await getKeys();
    if (g !== turnGen.current) return;
    const noSpeechMs = purpose === "confirm" ? 5000 : 8000;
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
      const b = native && wantAudio() ? takeNativeAudio() : null;
      return b ? b64ToBlob(b, "audio/wav") : null;
    };
    tone("listen");
    haptic("start");
    setPhase("listening");
    const lis = listen(l, {
      onInterim: (t) => { if (g === turnGen.current) setInterim(t); },
      onFinal: (t) => {
        if (g !== turnGen.current) { tape?.abort(); return; }
        listener.current = null;
        setInterim("");
        tone("stop");
        void Promise.resolve(recording()).then((audio) => handleRef.current(t, "voice", g, { engine, audio, listenMs: Date.now() - t0 })).then(() => rearm(g));
      },
      onError: (code) => { if (g === turnGen.current) micProblem(code, engine, recording()); else tape?.abort(); },
    }, { silenceMs: lab.silenceMs, noSpeechMs });
    listener.current = lis ? { stop: lis.stop, abort: () => { tape?.abort(); lis.abort(); } } : null;
    if (!lis) tape?.abort();
    if (!listener.current && phaseRef.current === "listening") setPhase("idle");
  }, []);

  const stopListening = useCallback(() => {
    listener.current?.stop();
  }, []);

  /** Speak a question, then - in voice mode, and only if the phone reported it played - listen for the answer. */
  const ask = useCallback(async (fnIn: PhraseFn, next: Awaiting) => {
    const pt = pendingRef.current;
    const day = pt?.time ? pendingDate(pt) : null;
    // She said a time: it is read back first ("कल शाम 5 बजे: …"), so a wrong hour is heard before saving.
    const fn: PhraseFn = next === "confirm" && pt?.time && day ? (l) => {
      const ph = fnIn(l);
      return { ...ph, display: whenLabel(day, pt.time, l) + ": " + ph.display, speech: whenSpeech(day, pt.time!, l) + ", " + ph.speech, ...(ph.en ? { en: whenLabel(day, pt.time, "en") + ": " + ph.en } : {}) };
    } : fnIn;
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

  const confirmPending = useCallback(async () => {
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
        row = await saveLedgerDraft({ id: d.id, kind: d.kind, party_id: d.party_id, new_party_name: d.party_id && !d.party_id.startsWith("spend-") ? null : d.party_name, amount: d.amount, date: d.date, label: d.label, settles: d.settles, raw_text: saidOf(p, d.raw_text), language: d.language, source: sourceRef.current, items: d.items, time: p.time });
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error"); // the draft stays on screen
        return;
      }
      saving.current = false;
      void markDraft(d.id, "saved");
      lastSaved.current = { id: d.id, at: Date.now() };
      ctxRef.current = { partyId: row.party_id, partyName: d.party_name, measure: d.kind === "obligation" ? "to_pay" : "paid_out", period: "", lang: d.language, at: Date.now() };
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const left = toPayFor(await db.ledger.where("party_id").equals(row.party_id).toArray(), row.party_id);
      const who = { h: (await db.households.get(row.party_id)) ?? undefined, name: d.party_name ?? "?" };
      await say(left.recorded ? S.ledger(who, left.left, d.language) : S.plain(d.language), "saved");
      return;
    }
    if (p.kind === "salary" && p.salary) {
      saving.current = true;
      setSaveState("saving");
      try {
        await saveSalaryOnce({ id: p.salary.id, household_id: p.salary.household_id, pay_month: p.salary.pay_month, date: p.salary.date, amount: p.salary.amount, note: "hisaab barabar", ...(p.time ? { time: p.time } : {}) });
      } catch {
        saving.current = false;
        setSaveState("failed");
        void say((x) => P.saveFailed[x], "error");
        return;
      }
      saving.current = false;
      void markDraft(p.salary.id, "saved");
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      await say(S.plain(replyLangOf("")), "saved");
      return;
    }
    if (p.kind === "services" && p.batch) {
      // Still asking which customer or which udhaar this payment is for: ask again, save nothing yet.
      if (p.batch.payback?.choose || (!p.readBack && choicesRef.current.length)) { if (lastSaid.current) await say(lastSaid.current, "question"); return; }
      if (!p.batch.date || !p.batch.rows.every(completeRow)) return;
      saving.current=true;
      setSaveState("saving");
      try {
        await saveServiceBatch({ ...p.batch, raw: saidOf(p, p.batch.raw), ...(p.time ? { time: p.time } : {}) });
      } catch {
        setSaveState("failed");
        await say(x=>P.saveFailed[x],"error");
        return;
      } finally { saving.current=false; }
      void markDraft(p.batch.id, "saved");
      lastSaved.current={id:p.batch.id,at:Date.now()};
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const one = p.batch.rows.length === 1 ? p.batch.rows[0] : null;
      if (p.batch.credit && one) {
        // What this customer owes her now, from the whole credit book.
        const c = creditByCustomer(await liveServices()).find((x) => x.key === nameKey(one.name));
        ctxRef.current = { ...ctxRef.current, partyId: null, partyName: one.name, at: Date.now() };
        await say(CR.saved(one.name, c?.left ?? 0, p.batch.language), "saved");
        return;
      }
      await say(x=>P.saved[x],"saved");
      return;
    }
    if (p.kind === "entry" && p.draft) {
      if (!draftComplete(p.draft)) { setNotice(p.draft.household_id ? "missingAmount" : "chooseHouse"); return; }
      saving.current = true;
      setSaveState("saving");
      const d = { ...ensureDraftId(p.draft), raw_text: saidOf(p, p.draft.raw_text), ...(p.time ? { time: p.time } : {}) };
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
      lastSaved.current = { id: d.id!, at: Date.now() };
      setPend(null);
      setSaveState("saved");
      setAwait("command");
      const rl = replyLangOf(d.raw_text);
      if (d.type === "advance" && d.household_id) {
        const month = d.date.slice(0, 7);
        const total = (await householdMonthEntries(d.household_id, month)).filter((e) => e.type === "advance" && e.confirmed && !e.deleted).reduce((a, e) => a + e.amount, 0);
        await say(S.advance(total, rl), "saved");
      } else await say(S.plain(rl), "saved");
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
        lastSaved.current = { id: before.id, at: Date.now() };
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
      lastSaved.current = { id: hd.id ?? "household", at: Date.now() };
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
    const one = batch.rows.length === 1 ? batch.rows[0] : null;
    if (batch.credit && !batch.sale && one && one.name.trim() && one.charged == null && (one.received != null || batch.payAll)) return reviewPayback(batch, read);
    const fn=batchPhrase(batch);
    setPend({kind:"services",batch,readBack:fn});
    setAwait("confirm");
    lastSaid.current=fn;
    if(read) await ask(fn,"confirm");
  };
  /**
   * A payment back in the credit book. Looks up what he owes first: which customer it is (asks if two are
   * close), his open udhaar entries, what this money clears and what is left. More than he owes: brought
   * down to what he owes (saying the bigger amount again keeps it). Part of it, with several entries open:
   * asks which one it is for. Then reads it all back before saving.
   */
  const reviewPayback = async (batch: ServiceBatch, read = true): Promise<void> => {
    const lng = batch.language;
    const row = batch.rows[0];
    const jobs = await liveServices();
    const book = creditByCustomer(jobs);
    const hits = matchCustomer(row.name.trim(), book);
    if (hits.length > 1) {
      const people = hits.map((c) => ({ name: c.name, left: c.left }));
      const fn = CR.whichPerson(people, lng);
      setPend({ kind: "services", batch: { ...batch, payback: undefined }, readBack: null });
      offer(people.map((c) => ({ label: `${c.name} · ₹${c.left}`, phrase: fn, run: async () => { await reviewPayback({ ...batch, rows: [{ ...row, name: c.name }] }, true); } })));
      setAwait("confirm");
      lastSaid.current = fn;
      await say(fn, "question");
      return;
    }
    const name = hits[0]?.name ?? row.name.trim();
    ctxRef.current = { ...ctxRef.current, partyId: null, partyName: name, at: Date.now() };
    const open = openEntries(jobs, name);
    const before = open.reduce((a, e) => a + e.left, 0);
    const show = async (b: ServiceBatch, fn: PhraseFn) => {
      setPend({ kind: "services", batch: b, readBack: fn });
      setAwait("confirm");
      lastSaid.current = fn;
      confirmRetries.current = 0;
      if (read) await ask(fn, "confirm");
    };
    if (before <= 0) {
      if (row.received == null) { setPend(null); setAwait("command"); await say(CR.nothingDue(name, lng), "answer"); return; }
      const v = { before: 0, after: 0, cleared: [], none: true };
      return show({ ...batch, payAll: undefined, rows: [{ ...row, name, settles: undefined }], payback: v }, CR.payback(name, row.received, v, 0, lng));
    }
    let amount = row.received ?? before;
    let said: number | undefined;
    const key = nameKey(name);
    if (amount > before && !(overRef.current?.key === key && overRef.current.amount === amount)) {
      said = amount;
      overRef.current = { key, amount };
      amount = before;
    }
    const chosen = (row.settles ?? []).filter((id) => open.some((e) => e.id === id));
    const picked = !!batch.payback?.picked || chosen.length > 0;
    const base: ServiceBatch = { ...batch, payAll: undefined, rows: [{ ...row, name, received: amount, settles: undefined }] };
    if (open.length > 1 && amount < before && !picked) {
      const fn = CR.whichEntry(name, amount, open, lng);
      const run = async (i: number | "all") => {
        await reviewPayback({ ...base, rows: [{ ...base.rows[0], ...(i === "all" ? {} : { settles: [open[i].id] }) }], payback: { before, after: before - amount, cleared: [], picked: true } }, true);
      };
      setPend({ kind: "services", batch: { ...base, payback: { before, after: before - amount, cleared: [], choose: open } }, readBack: null });
      offer([
        ...open.map((e, i) => ({ label: `${i + 1}. ${whenLabel(e.date, e.time ?? null, lng)} · ₹${e.left}${e.items?.length ? " · " + itemsLine(e.items) : ""}`, phrase: fn, run: async () => { await run(i); } })),
        { label: { en: "All, oldest first", hi: "Sab, purane pehle", mr: "सगळे, जुने आधी", kn: "ಎಲ್ಲಾ, ಹಳೆಯದು ಮೊದಲು", ta: "எல்லாம், பழையது முதலில்", te: "అన్నీ, పాతవి ముందు" }[lang()], phrase: fn, run: async () => { await run("all"); } },
      ]);
      pickRef.current = { open, run };
      setAwait("confirm");
      lastSaid.current = fn;
      await say(fn, "question");
      return;
    }
    const plan = planPayback(amount, open, chosen);
    const v = { before, after: plan.after, cleared: plan.cleared, ...(said != null ? { said } : {}), ...(picked ? { picked: true } : {}) };
    const settled: ServiceBatch = { ...base, rows: [{ ...base.rows[0], settles: plan.cleared.map((c) => c.id) }], payback: v };
    return show(settled, CR.payback(name, amount, v, open.length, lng));
  };

  /**
   * Salary or fees from a house she works for, checked against what was due this month: says what was due,
   * what came and what is left. More than due: brought down to what was due (saying it again keeps it).
   * No amount ("tankhwah de di"): what was due.
   */
  const reviewSalary = async (h: Household, said: number | null, date: string, id?: string): Promise<boolean> => {
    const lng = heardRef.current;
    const month = date.slice(0, 7);
    // What was still due this month before this money (advances and earlier payments counted).
    const pd = computePayday(h, await householdMonthEntries(h.id, month), month, await householdMonthPayments(h.id, month));
    const due = Math.max(0, pd.pending);
    let amount = said ?? due; // "tankhwah mil gayi": what was due
    ctxRef.current = { ...ctxRef.current, partyId: h.id, partyName: h.display_name, at: Date.now() };
    if (!amount) { await say(CR.nothingDue(h.display_name, lng), "answer"); return true; }
    // The same money already written today: she hears it before anything is written again.
    if (!id) await warnIfWritten({ householdId: h.id }, amount, date, h.display_name);
    let over: number | null = null;
    const key = "house:" + h.id;
    if (pd.monthly_pay > 0 && due > 0 && amount > due && !(overRef.current?.key === key && overRef.current.amount === amount)) {
      over = amount;
      overRef.current = { key, amount };
      amount = due;
    }
    const sd: SalaryDraft = { id: id ?? uid("s"), household_id: h.id, pay_month: month, amount, date };
    const who = { h, name: h.display_name };
    // No fixed monthly amount: nothing to set it against. More than due, the first time: "sirf ₹2,700 banta tha,
    // ₹3,000 nahi"; said again (or all paid already): kept, "₹300 zyada mile". Otherwise what was due and what is left.
    const fn = pd.monthly_pay <= 0 ? agentSay.moneyIn(who, amount, !!h.collect, lng)
      : over == null && amount > due ? paymentReadBack(who, amount, due, !!h.collect, lng)
      : agentSay.moneyDue(who, due, amount, !!h.collect, over, lng);
    setPend({ kind: "salary", salary: sd, readBack: fn });
    lastSaid.current = fn;
    confirmRetries.current = 0;
    await ask(fn, "confirm");
    return true;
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
    ctxRef.current = { ...ctxRef.current, partyId: d.party_id, partyName: d.party_name, measure: d.kind === "obligation" ? "to_pay" : "paid_out", at: Date.now() };
    confirmRetries.current = 0;
    await ask(fn, "confirm");
  };

  // ---------------------------------------------------------------- the agent (Sarvam tool calling)

  /** What the agent is told: her people and customers with what they owe, her work, the entry on screen. */
  const loadDiary = async (): Promise<Diary> => {
    const [entries, payments, jobs, ledger] = await Promise.all([db.entries.toArray(), db.payments.toArray(), liveServices(), db.ledger.toArray()]);
    return { households: hhRef.current, entries, payments, jobs, ledger };
  };
  /** The facts the agent was given this turn (its answer is checked against them). */
  const factsRef = useRef<Facts | null>(null);
  const diaryRef = useRef<Diary | null>(null);

  /** The same money for the same person already written that day: say so before the read-back. */
  const warnIfWritten = async (who: { householdId?: string | null; name?: string | null }, amount: number | null, date: string, shown: string | null) => {
    if (!amount || !shown) return;
    const dup = savedToday(await loadDiary(), fromIso(date), who, amount);
    if (dup.length) await say(alreadyWritten(shown, amount, heardRef.current), "info");
  };

  const agentState = async (text = ""): Promise<AgentState> => {
    const [worker, diary] = await Promise.all([getWorker(), loadDiary()]);
    const { jobs, ledger } = diary;
    const hh = hhRef.current;
    const owes = hh.filter((h) => !isEmployer(h)).map((h) => ({ partyId: h.id, left: toPayFor(ledger.filter((r) => r.party_id === h.id), h.id).left })).filter((o) => o.left > 0);
    const p = pendingRef.current;
    const pend = p?.batch ? p.batch.rows.map((r) => describeStep({ kind: "credit", name: r.name, charged: r.charged, received: r.received, date: p.batch!.date, items: r.items ?? [], credit: !!p.batch!.credit })).join("; ")
      : p?.ledger ? describeStep({ kind: "ledger", money: p.ledger.kind, partyId: p.ledger.party_id, partyName: p.ledger.party_name, amount: p.ledger.amount, date: p.ledger.date, label: p.ledger.label, items: p.ledger.items })
      : p?.draft ? describeStep({ kind: "entry", householdId: null, guess: hh.find((h) => h.id === p.draft!.household_id)?.display_name ?? p.draft.household_guess, type: p.draft.type ?? "work", amount: p.draft.amount, tasks: p.draft.tasks, date: p.draft.date })
      : p?.salary ? `money_received ${hh.find((h) => h.id === p.salary!.household_id)?.display_name ?? "?"} ₹${p.salary.amount}`
      : p?.hd ? describeStep({ kind: "add", name: p.hd.display_name, role: p.hd.role ?? "employer", collect: !!p.hd.collect, monthly: p.hd.monthly_pay }) : null;
    const fresh = ctxRef.current.at && Date.now() - ctxRef.current.at < 10 * 60 * 1000;
    const lastParty = fresh ? ctxRef.current.partyName ?? null : null;
    const pendingParty = p?.salary ? hh.find((h) => h.id === p.salary!.household_id)?.display_name ?? null
      : p?.ledger?.party_name ?? p?.batch?.rows[0]?.name ?? (p?.draft ? hh.find((h) => h.id === p.draft!.household_id)?.display_name ?? p.draft.household_guess : null) ?? p?.hd?.display_name ?? null;
    const today = new Date();
    const facts = diaryFacts(diary, today, { text, lastParty, pendingParty });
    factsRef.current = facts;
    diaryRef.current = diary;
    return {
      today, households: hh, owes, engines: enginesOf(worker), pending: pend,
      customers: creditByCustomer(jobs).map((c) => ({ name: c.name, left: c.left })),
      history: historyRef.current.slice(0, -1), // her sentence itself goes as the user message
      lastParty, facts: facts.text, lang: heardRef.current,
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
    const steps = r.steps;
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
    const [worker, jobs] = await Promise.all([getWorker(), liveServices()]);
    if (g !== turnGen.current) return true;
    const st = creditRule(text, hhRef.current, creditByCustomer(jobs), enginesOf(worker), new Date());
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
    const lng = heardRef.current;
    const p = first ? pendingRef.current : null; // a correction keeps the draft's id, so it saves once
    setInsight(null);
    switch (st.kind) {
      case "credit": {
        const batch: ServiceBatch = {
          id: p?.batch?.id ?? uid("job"), date: st.date, raw: text, language: lng, credit: st.credit || undefined, ...(st.sale ? { sale: true } : {}), mismatch: st.mismatch,
          rows: [{ name: st.name ?? "", charged: st.charged, received: st.received, unspecified: null, ...(st.items.length ? { items: st.items } : {}) }],
          ask: st.charged == null && st.received == null && !st.payAll ? (st.credit ? "charged" : "received") : undefined,
          ...(st.payAll ? { payAll: true } : {}),
        };
        if (st.name) ctxRef.current = { ...ctxRef.current, partyId: null, partyName: st.name, at: Date.now() };
        if (!p?.batch) await warnIfWritten({ name: st.name }, st.charged ?? st.received, st.date, st.name);
        await reviewBatch(batch);
        return true;
      }
      case "entry": {
        const tasks = st.type === "work" ? findTasks([text, ...st.tasks].join(" ")) : [];
        if (!p?.draft && st.amount && st.householdId) await warnIfWritten({ householdId: st.householdId }, st.amount, st.date, hhRef.current.find((h) => h.id === st.householdId)?.display_name ?? null);
        await completeDraft({ ...(p?.draft?.id ? { id: p.draft.id } : {}), household_id: st.householdId, household_guess: st.guess, date: st.date, type: st.type, tasks, amount: st.amount, raw_text: text, confidence: 0.9 });
        return true;
      }
      case "salary": {
        const h = hhRef.current.find((x) => x.id === st.householdId);
        if (!h) return false;
        return reviewSalary(h, st.amount, st.date, p?.salary?.id);
      }
      case "ledger": {
        if (!p?.ledger) await warnIfWritten({ householdId: st.partyId, name: st.partyName }, st.amount, st.date, st.partyName);
        await completeLedger({ id: p?.ledger?.id ?? uid("l"), kind: st.money, party_id: st.partyId, party_name: st.partyName, amount: st.amount, date: st.date, label: st.label, settles: undefined as unknown as null, raw_text: text, language: lng, ...(st.items?.length ? { items: st.items } : {}), ...(st.mismatch ? { mismatch: st.mismatch } : {}) });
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
        // The message is shown first (blueprint Screen 21); her own taps open WhatsApp and send it.
        voiceAction.current = "nav"; // opened by voice: the page change does not cut the reply
        controlsRef.current.navigate?.(`#/send/${encodeURIComponent(h.id)}`);
        await new Promise((z) => setTimeout(z, 60));
        await say(agentSay.whatsapp(h.display_name, lng), "info");
        return true;
      }
      case "open": {
        if (st.page === "person" && !st.partyId) return false;
        const to = st.page === "person" ? "people" : st.page === "home" ? "assistant" : st.page;
        voiceAction.current = "nav";
        controlsRef.current.navigate?.(st.partyId && st.page === "person" ? `#/people/${encodeURIComponent(st.partyId)}` : PLACE[to]);
        await new Promise((z) => setTimeout(z, 60));
        await say(V.opened(to, lng, hhRef.current.find((h) => h.id === st.partyId)?.display_name), "info");
        return true;
      }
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

  /** Everyone's dues right now and the total, from the one due-now list (rent / salary left + udhaar). */
  const sayDueNow = async (): Promise<boolean> => {
    const due = dueNow(await loadDiary(), new Date());
    voiceMode.current = false;
    await say(dueNowAnswer(due.items, due.total, heardRef.current), "answer", "llm");
    return true;
  };

  /** "Ramesh ka kitna baaki?", "kisne kitna udhaar liya?", "Sharma ji ka hisaab": the app's own sums, as before. */
  const answerAsk = async (st: Extract<Step, { kind: "ask" }>): Promise<boolean> => {
    const lng = heardRef.current;
    const today = new Date();
    const jobs = await liveServices();
    const book = creditByCustomer(jobs);
    const customer = st.customer ?? (!st.partyId && st.partyName ? book.find((c) => c.key === nameKey(st.partyName!))?.name ?? null : null);
    if (customer) {
      const c = book.find((x) => x.key === nameKey(customer));
      ctxRef.current = { ...ctxRef.current, partyId: null, partyName: customer, at: Date.now() };
      voiceMode.current = false;
      setInsight(creditInsight(customer, c?.given ?? 0, c?.paid ?? 0));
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
      setInsight(creditInsight(h.display_name, credit.given, credit.paid));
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
      setInsight(creditInsight(h.display_name, credit?.given ?? 0, credit?.paid ?? 0));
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

  /** The understanding layer. Returns true when it handled the turn. */
  const understand = async (text: string, g: number, source: "voice" | "typed"): Promise<boolean> => {
    const today = new Date();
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
    const jobNames = [...new Set((await liveServices()).map((j) => j.name))];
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
        const cr = who ? creditByCustomer(await liveServices()).find((c) => [who.display_name, ...who.aliases].some((n) => sameName(n, c.name))) : undefined;
        if (who && cr && cr.given > 0 && !isEmployer(who) && r.measure === "to_pay" && !a.ctx.figure) {
          setInsight(creditInsight(who.display_name, cr.given, cr.paid));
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
      case "salary_in": {
        const h = hhRef.current.find((x) => x.id === r.partyId);
        if (!h) return false;
        return reviewSalary(h, r.amount, r.date);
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
        if (pending > 0) return reviewSalary(h, null, iso(today));
        await say(localized((l) => ({ en: `Nothing is pending with ${partyLabel(h, l)} — already settled.`, hi: `${partyLabel(h, l)} के साथ कुछ बाकी नहीं — हिसाब पहले से बराबर है।`, mr: `${partyLabel(h, l)} सोबत काही बाकी नाही — हिशोब आधीच पूर्ण आहे.`, kn: `${partyLabel(h, l)} ಜೊತೆ ಏನೂ ಬಾಕಿ ಇಲ್ಲ — ಈಗಾಗಲೇ ತೀರಿದೆ.`, ta: `${partyLabel(h, l)} உடன் எதுவும் நிலுவையில் இல்லை — ஏற்கனவே தீர்ந்தது.`, te: `${partyLabel(h, l)} తో ఏమీ బాకీ లేదు — ఇప్పటికే తీరింది.` }[l]), lng), "answer");
        return true;
      }
      default:
        return false;
    }
  };

  const handleCore = useCallback(async (raw: string, source: "voice" | "typed", g: number) => {
    if (g !== turnGen.current) return;
    let text = raw.trim();
    const today = new Date();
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
    // A clock time ("shaam 5 baje") is taken out before anything reads the amount: 5 baje is never ₹5.
    const spoken = takeTime(text, serviceDate(text, today), today);
    turnTime.current = null;
    if (spoken && !spoken.rest.trim() && pendingRef.current) {
      // Only a time, with an entry on screen: it is the time of that entry ("nahi, shaam 6 baje").
      const cur = { ...pendingRef.current, time: spoken.time };
      setPend(cur);
      setPhase("thinking");
      if (cur.readBack) return ask(cur.readBack, "confirm");
      return ask(lastQuestion.current, awaiting.current);
    }
    if (spoken && spoken.rest.trim()) {
      turnTime.current = { time: spoken.time, raw: text, rest: spoken.rest };
      text = spoken.rest;
    }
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
    const cmd = parseCommand(text, voiceHouseholds());
    // "thank you" while an entry waits for her yes is about that entry: the conversation reads it.
    // "baad mein" (later) when the app asked for an amount is that answer, not "pause".
    const answersQuestion = !!pendingRef.current && ((cmd?.kind === "greeting") || (cmd?.kind === "pause" && (awaiting.current === "pay" || awaiting.current === "amount")));
    if (cmd && !answersQuestion) { await runCommand(cmd, g); return; }
    if (choicesRef.current.length && pickRef.current) {
      const pick = pickRef.current;
      const r = pickEntry(text, pick.open, today);
      if (r != null) { offer([]); await pick.run(r); return; }
      if (answerYesNo(text) === "yes" && lastSaid.current) { await say(lastSaid.current, "question"); return; }
      // "thank you" while she is choosing which udhaar: thanked back, then the same question again.
      if (cmd?.kind === "greeting" && lastSaid.current) { await say(V.greeting(heardRef.current, cmd.thanks), "answer"); await say(lastSaid.current, "question"); return; }
    }
    // Salary on screen and a new amount ("nahi, 3000"): checked again against what was due.
    if (p?.salary && !choicesRef.current.length) {
      const n = parseAmountAnswer(text);
      const h = hhRef.current.find((x) => x.id === p.salary!.household_id);
      if (h && n != null && n !== p.salary.amount && text.trim().split(/\s+/).length <= 5) { await reviewSalary(h, n, p.salary.date, p.salary.id); return; }
    }
    // A payment on screen and a new amount ("nahi, 100 likho"): look it up again with that amount.
    if (p?.batch?.payback && !p.batch.payback.choose && !choicesRef.current.length) {
      const n = parseAmountAnswer(text);
      const shown = p.batch.rows[0]?.received;
      if (n != null && n !== shown && text.trim().split(/\s+/).length <= 5) {
        await reviewPayback({ ...p.batch, rows: [{ ...p.batch.rows[0], received: n, settles: undefined }], payback: undefined });
        return;
      }
    }
    if (choicesRef.current.length) {
      const options=choicesRef.current;
      const spokenOrdinal: Record<string, number> = { "ಮೊದಲನೆಯದು": 0, "ಮೊದಲ": 0, "ಎರಡನೆಯದು": 1, "ಮೂರನೆಯದು": 2, "முதல்": 0, "முதலாவது": 0, "இரண்டாவது": 1, "மூன்றாவது": 2, "మొదటిది": 0, "మొదటి": 0, "రెండవది": 1, "మూడవది": 2, pehla: 0, pahla: 0, pehle: 0, first: 0, "पहला": 0, "पहिला": 0, ek: 0, doosra: 1, dusra: 1, second: 1, "दूसरा": 1, "दुसरा": 1, teesra: 2, tisra: 2, third: 2, "तीसरा": 2, "तिसरा": 2 };
      const word = text.trim().toLowerCase().replace(/[.?!।]/g, "").split(/\s+/)[0] ?? "";
      const ordinal=/^\d+$/.test(text)?Number(text)-1:spokenOrdinal[word] ?? -1;
      const period=periodOf(text,today);
      const matching=options.filter(c=>text===c.label || c.label.includes(text) || (!!period && c.label.includes(period)));
      const choice=options[ordinal] ?? (matching.length===1?matching[0]:null);
      if(choice) { offer([]); if (choice.run) { await choice.run(); return; } await say(choice.phrase,"answer"); return; }
      if(answerYesNo(text)==="cancel") {offer([]);await say(x=>P.cancelled[x],"info");return;}
      const only = options.length === 1 ? options[0] : null;
      if (only && (answerYesNo(text) === "yes" || OPEN_IT.test(text.trim()))) { offer([]); if (only.run) { await only.run(); return; } await say(only.phrase, "answer"); return; }
      if (text.trim().split(/\s+/).length <= 2 && !isQuestion(text)) { await failed(); return; }
    }
    offer([]);
    if (await agentTurn(text, g, source)) return;
    // Without the model (offline, or no answer in time), the rules do the same things it would:
    // "Abhishek tenant hai, 10000 mahina": the monthly amount of someone already in her diary (read back first).
    const monthly = !pendingRef.current || !plainAnswer(text) ? monthlyRequest(text, hhRef.current, creditByCustomer(await liveServices()).map((c) => ({ name: c.name }))) : null;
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
      const jobs = await liveServices();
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
        const jobRows = (await liveServices()).filter((j) => mentions(text, j.name));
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
      // "nahi, 50" with one entry on screen: change its amount and read it back again (Screen 09).
      const amended=amendOneRow(batch,n,kind,text.trim().split(/\s+/).length);
      if(amended) return reviewBatch(amended);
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
      const next = readBackNext(p, yn);
      if (next === "cancel") return cancelPending();
      if (next === "ask_again") return ask(p.kind === "household" || !p.readBack ? (x) => P.repeatConfirm[x] : p.readBack, "confirm");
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

    // ---- a late "haan" right after a tap already saved: nothing to do
    if (!p && text.trim().split(/\s+/).length<=2 && answerYesNo(text) === "yes" && lastSaved.current && Date.now() - lastSaved.current.at < 20000) {
      setPhase("idle");
      voiceMode.current = false;
      return;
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
      // Her own spending, item by item: "doodh 40, sabzi 60 aur aata 200 ka kharcha".
      const sp = spendItems(text, today);
      if (sp) {
        return completeLedger({ id: uid("l"), kind: "payment_out", party_id: spendPartyId(sp.head), party_name: sp.headName, amount: sp.total, date: serviceDate(text, today), label: "spend", settles: null, raw_text: text, language: heardRef.current, items: sp.items, ...(sp.mismatch ? { mismatch: sp.mismatch } : {}) });
      }
      // A job with its parts: "Splendor mein puncture aur oil change, 400".
      const jb = enginesOf(await getWorker()).has("jobs") ? jobItems(text, today) : null;
      if (g !== turnGen.current) return;
      if (jb) {
        return reviewBatch({ id: uid("job"), date: serviceDate(text, today), raw: text, language: heardRef.current,
          rows: [{ name: jb.name, charged: jb.kind === "charged" ? jb.amount : null, received: jb.kind === "received" ? jb.amount : null, unspecified: jb.kind === "unspecified" ? jb.amount : null, items: jb.items }] });
      }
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
          // A name that is not in her diary ("Sharma ji ne 5000 tankhwah di"): ask about that person, never a total of nobody.
          const named = guessName(text);
          if (named && !hhRef.current.some((h) => [h.display_name, ...h.aliases].some((n) => sameName(n, named)))) {
            const fn = R.notSavedWork(named, heardRef.current);
            offer([{ label: `＋ ${named}`, phrase: fn, run: async () => { await completeHousehold({ display_name: named, aliases: [], monthly_pay: null, agreed_tasks: [], allowed_leave_days: 2 }); } }]);
            setInsight(null);
            await say(fn, "answer", r.via);
            voiceMode.current = false;
            return;
          }
          const real = hhRef.current.filter((h) => !h.demo && isEmployer(h)); // salary totals: employers only, never people she pays
          const list = real.length ? real : hhRef.current.filter(isEmployer); // demo balances never mix with real ones
          const items = list.map((h) => ({ h, p: computePayday(h, es, month, ps) }));
          setInsight(null);
          if (!items.length) { await say(R.noEmployers(heardRef.current), "answer", r.via); voiceMode.current = false; return; }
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
    // Answer in the language of these words (Sarvam's detection helps; a bare "haan" keeps the last one).
    // With "always answer in my language" on (Settings), replies stay in the language she chose.
    heardRef.current = readReplyLock() ? langRef.current : spokenLanguage(raw, meta.heard, heardRef.current);
    const engine = meta.engine ?? (source === "typed" ? "typed" : "voice");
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

  const PLACE: Record<string, string> = { assistant: "#/", records: "#/records", people: "#/people", overview: "#/overview", settings: "#/settings" };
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
        micLangRef.current = c.lang;
        setMicLang(c.lang);
        heardRef.current = c.lang;
        ctxRef.current = { ...ctxRef.current, lang: c.lang };
        await say(V.language(c.lang), "info");
        return;
      case "navigate": {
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
    choices, micLang, micAuto, chooseMicLang, listenLang,
    editBatch:(batch:ServiceBatch,read=false)=>{if(saving.current)return;interrupt();offer([]);void reviewBatch(batch,read);},
    phase, interim, turns, pending, lastAnswer, awaiting: awaitingState, voice, saveState, notice, setNotice,
    toggleMic, submitText, submitVoice, showPhase, confirmPending, cancelPending, welcome, say, interrupt, replay, startDraft, patchDraft,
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
