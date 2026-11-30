// The voice loop (PRD "Core user journey"):
//   tap mic -> speak -> read-back -> "haan" saves / "nahi, teen sau" corrects -> read-back again
//   a missing field is asked for alone ("Kaunse ghar? Sharma, Verma ya Gupta?")
//   "Sharma ji ka kitna hua?" -> spoken payday answer
// Only confirmed entries reach the payday total. Money is never saved without a confirm.
import { useCallback, useEffect, useRef, useState } from "react";
import type { Draft, Entry, Household, HouseholdDraft, Lang, Worker } from "./lib/types";
import {
  applyCorrection, EXTRA_TASKS, parseAmountAnswer, parseHouseholdAnswer, parseTypeAnswer, parseUtterance, parseYesNo,
} from "./lib/parser";
import { addEntries, db, uid } from "./lib/db";
import {
  allTotalsPhrase, askHousehold, P, paydayPhrase, readBack, readBackHousehold, todayPhrase, type Phrase,
} from "./lib/phrases";
import { computePayday } from "./lib/payday";
import { listen, speak, speechSupported, stopSpeaking, tone, vibrate, type Listener } from "./lib/speech";
import { getKeys, llmParse, recordWithSarvam } from "./lib/upgrades";
import { monthKey } from "./lib/dates";
import { getUi } from "./lib/i18n";
import type { VoiceLang } from "./lib/speech";

export type Phase = "idle" | "listening" | "thinking" | "speaking";
type Awaiting = "command" | "confirm" | "correction" | "household" | "amount" | "type" | "name" | "pay";

export interface Turn {
  id: number;
  who: "me" | "app";
  text: string;
  en?: string; // English translation for the English interface
  kind?: "question" | "saved" | "error" | "answer" | "info";
  via?: "rules" | "llm";
}

export interface Pending {
  kind: "entry" | "household";
  draft?: Draft;
  hd?: HouseholdDraft;
  readBack: Phrase;
}

let turnId = 0;

/** English interface = listen and speak in (Indian) English; otherwise the worker's own language. */
function voiceLangFor(worker: Worker | null): VoiceLang {
  return getUi() === "en" ? "en" : worker?.language ?? "hi";
}

export function useConversation(worker: Worker | null, households: Household[], entries: Entry[]) {
  const lang: Lang = worker?.language ?? "hi";
  const [phase, setPhase] = useState<Phase>("idle");
  const [interim, setInterim] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [lastAnswer, setLastAnswer] = useState<{ household_id: string | null; month: string } | null>(null);

  // Refs avoid stale closures inside async speech callbacks.
  const awaiting = useRef<Awaiting>("command");
  const pendingRef = useRef<Pending | null>(null);
  const hhRef = useRef(households);
  const entriesRef = useRef(entries);
  const workerRef = useRef(worker);
  const listener = useRef<Listener | null>(null);
  const voiceMode = useRef(false); // true when the last input was spoken -> keep the loop hands-free
  const confirmRetries = useRef(0);
  const lastQuestion = useRef<Phrase>({ display: "", speech: "" });
  const handleRef = useRef<(t: string, s: "voice" | "typed") => Promise<void>>(async () => undefined);
  const correctionAsks = useRef(0);
  const askRetries = useRef(0);
  useEffect(() => { hhRef.current = households; }, [households]);
  useEffect(() => { entriesRef.current = entries; }, [entries]);
  useEffect(() => { workerRef.current = worker; }, [worker]);
  const voiceLang = () => voiceLangFor(workerRef.current);

  const setPend = (p: Pending | null) => { pendingRef.current = p; setPending(p); };
  const addTurn = (t: Omit<Turn, "id">) => setTurns((ts) => [...ts.slice(-30), { ...t, id: ++turnId }]);

  const say = useCallback(async (p: Phrase, kind: Turn["kind"] = "info", via?: Turn["via"]) => {
    addTurn({ who: "app", text: p.display, en: p.en, kind, via });
    if (kind === "saved") { tone("saved"); vibrate([40, 40, 80]); }
    if (kind === "error") tone("error");
    setPhase("speaking");
    const v = voiceLang();
    const ok = await speak(v === "en" ? p.en ?? p.display : p.speech, v);
    if (!ok && kind === "question") tone("question");
    setPhase("idle");
  }, []);

  // ---------------------------------------------------------------- listening

  const startListening = useCallback(async (purpose: Awaiting = awaiting.current) => {
    if (listener.current) return;
    stopSpeaking();
    awaiting.current = purpose;
    voiceMode.current = true;
    setInterim("");
    const l = workerRef.current?.language ?? "hi";
    const keys = await getKeys();
    const noSpeechMs = purpose === "confirm" ? 5000 : 8000;

    if (keys.sarvam) {
      try {
        tone("listen");
        setPhase("listening");
        const rec = await recordWithSarvam(voiceLang(), keys, {
          onFinal: (text) => { listener.current = null; void handleRef.current(text, "voice"); },
          onError: () => { listener.current = null; setPhase("idle"); void say(P.noSpeech[l], "error"); },
        });
        if (rec) { listener.current = { stop: rec.stop, abort: rec.abort }; return; }
      } catch { /* fall through to the browser recogniser */ }
    }
    if (!speechSupported()) {
      voiceMode.current = false;
      await say(P.noSpeech[l], "error");
      return;
    }
    tone("listen");
    vibrate(30);
    setPhase("listening");
    listener.current = listen(voiceLang(), {
      onInterim: (t) => setInterim(t),
      onFinal: (t) => {
        listener.current = null;
        setInterim("");
        tone("stop");
        void handleRef.current(t, "voice");
      },
      onError: (code) => {
        listener.current = null;
        setPhase("idle");
        if (code === "not-allowed" || code === "service-not-allowed") {
          voiceMode.current = false;
          addTurn({ who: "app", text: "🎤 Mic permission blocked. Allow the microphone, or type below.", en: "🎤 Mic permission blocked. Allow the microphone, or type below.", kind: "error" });
          tone("error");
        }
      },
    }, { silenceMs: 2000, noSpeechMs });
    if (!listener.current) setPhase("idle");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const stopListening = useCallback(() => {
    listener.current?.stop();
  }, []);

  /** Speak a question, then (in voice mode) listen for the answer. */
  const ask = useCallback(async (p: Phrase, next: Awaiting) => {
    awaiting.current = next;
    lastQuestion.current = p;
    await say(p, "question");
    if (voiceMode.current) void startListening(next);
  }, [say, startListening]);

  // ---------------------------------------------------------------- saving

  const buildEntries = (d: Draft, rawSource: Entry["source"], confirmed: boolean): Entry[] => {
    const base = {
      household_id: d.household_id!, date: d.date, raw_text: d.raw_text, language: workerRef.current?.language ?? "hi",
      confidence: d.confidence, confirmed, created_at: new Date().toISOString(), source: rawSource,
    } as const;
    const out: Entry[] = [];
    if (d.type === "advance" && d.tasks.length) {
      // "jhaadu-bartan ho gaya, paanch sau advance mila" = a work entry + an advance entry
      out.push({ ...base, id: uid(), type: "work", tasks: d.tasks, amount: 0 });
      out.push({ ...base, id: uid(), type: "advance", tasks: [], amount: d.amount ?? 0 });
    } else if (d.type === "extra") {
      const regular = d.tasks.filter((t) => !EXTRA_TASKS.has(t));
      const extraTasks = d.tasks.filter((t) => EXTRA_TASKS.has(t));
      if (regular.length && extraTasks.length) out.push({ ...base, id: uid(), type: "work", tasks: regular, amount: 0 });
      out.push({ ...base, id: uid(), type: "extra", tasks: extraTasks.length ? extraTasks : regular, amount: d.amount ?? 0 });
    } else {
      out.push({ ...base, id: uid(), type: d.type!, tasks: d.type === "leave" ? [] : d.tasks, amount: d.type === "work" || d.type === "leave" ? 0 : d.amount ?? 0 });
    }
    return out;
  };

  const sourceRef = useRef<Entry["source"]>("voice");

  const confirmPending = useCallback(async () => {
    const p = pendingRef.current;
    if (!p) return;
    const l = workerRef.current?.language ?? "hi";
    listener.current?.abort();
    listener.current = null;
    if (p.kind === "entry" && p.draft) {
      await addEntries(buildEntries(p.draft, sourceRef.current, true)); // written the moment it is confirmed
      setPend(null);
      awaiting.current = "command";
      await say(P.saved[l], "saved");
    } else if (p.kind === "household" && p.hd) {
      const hd = p.hd;
      await db.households.put({
        id: uid("h"), display_name: hd.display_name, aliases: hd.aliases, monthly_pay: hd.monthly_pay ?? 0,
        agreed_tasks: hd.agreed_tasks, allowed_leave_days: hd.allowed_leave_days, working_days_per_month: 30,
        deduct_leave: false, employer_language: "hi", created_at: new Date().toISOString(),
      });
      setPend(null);
      awaiting.current = "command";
      await say(P.householdSaved[l], "saved");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  const cancelPending = useCallback(async () => {
    listener.current?.abort();
    listener.current = null;
    setPend(null);
    awaiting.current = "command";
    await say(P.cancelled[workerRef.current?.language ?? "hi"], "info");
  }, [say]);

  /** No answer twice: leave it on screen, unconfirmed, with a tap-to-confirm button. */
  const leaveUnconfirmed = useCallback(async () => {
    const p = pendingRef.current;
    const l = workerRef.current?.language ?? "hi";
    if (p?.kind === "entry" && p.draft?.household_id && p.draft.type) {
      await addEntries(buildEntries(p.draft, sourceRef.current, false));
      setPend(null);
    }
    awaiting.current = "command";
    voiceMode.current = false;
    await say(P.leftUnsaved[l], "question");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [say]);

  // ---------------------------------------------------------------- the dialogue

  const readBackDraft = useCallback(async (d: Draft) => {
    const l = workerRef.current?.language ?? "hi";
    const rb = readBack(d, hhRef.current, l, new Date());
    setPend({ kind: "entry", draft: d, readBack: rb });
    confirmRetries.current = 0;
    await ask(rb, "confirm");
  }, [ask]);

  /** All required fields found -> read back. A field missing -> ask for that field only. */
  const completeDraft = useCallback(async (d: Draft) => {
    const l = workerRef.current?.language ?? "hi";
    if (!d.household_id) {
      setPend({ kind: "entry", draft: d, readBack: { display: "", speech: "" } });
      return ask(askHousehold(hhRef.current, l, d.household_guess), "household");
    }
    if (!d.type) {
      setPend({ kind: "entry", draft: d, readBack: { display: "", speech: "" } });
      return ask(P.askType[l], "type");
    }
    if ((d.type === "advance" || d.type === "extra") && d.amount == null) {
      setPend({ kind: "entry", draft: d, readBack: { display: "", speech: "" } });
      return ask(P.askAmount[l], "amount");
    }
    askRetries.current = 0;
    return readBackDraft(d);
  }, [ask, readBackDraft]);

  const completeHousehold = useCallback(async (hd: HouseholdDraft) => {
    const l = workerRef.current?.language ?? "hi";
    if (!hd.display_name) { setPend({ kind: "household", hd, readBack: { display: "", speech: "" } }); return ask(P.askName[l], "name"); }
    if (hd.monthly_pay == null) { setPend({ kind: "household", hd, readBack: { display: "", speech: "" } }); return ask(P.askPay[l], "pay"); }
    const rb = readBackHousehold(hd, l);
    setPend({ kind: "household", hd, readBack: rb });
    confirmRetries.current = 0;
    return ask(rb, "confirm");
  }, [ask]);

  const handle = useCallback(async (raw: string, source: "voice" | "typed") => {
    const text = raw.trim();
    const l = workerRef.current?.language ?? "hi";
    const today = new Date();
    const ctx = { households: hhRef.current, today };
    const mode = awaiting.current;
    if (source === "typed") voiceMode.current = false;

    if (!text) {
      setPhase("idle");
      if (mode === "confirm" && pendingRef.current) {
        confirmRetries.current += 1;
        if (confirmRetries.current >= 2) return leaveUnconfirmed();
        return ask(P.repeatConfirm[l], "confirm"); // no answer within 5 s -> ask once more
      }
      if (mode !== "command" && pendingRef.current && askRetries.current < 1) {
        askRetries.current += 1;
        return ask(lastQuestion.current, mode);
      }
      voiceMode.current = false;
      return;
    }
    addTurn({ who: "me", text });
    setPhase("thinking");
    if (source === "voice") sourceRef.current = "voice";
    else sourceRef.current = "typed";

    const p = pendingRef.current;

    // ---- answering the read-back
    if (mode === "confirm" && p) {
      const yn = parseYesNo(text);
      if (yn === "yes") return confirmPending();
      if (yn === "cancel") return cancelPending();
      if (p.kind === "household") {
        if (yn === "no") return cancelPending();
        return ask(P.repeatConfirm[l], "confirm");
      }
      const corr = applyCorrection(text, p.draft!, ctx);
      if (corr) return completeDraft(corr.draft); // re-read with the corrected field
      if (yn === "no") { correctionAsks.current = 0; return ask(P.askWhat[l], "correction"); }
      return ask(P.repeatConfirm[l], "confirm");
    }
    if (mode === "correction" && p?.draft) {
      if (parseYesNo(text) === "cancel") return cancelPending();
      const corr = applyCorrection(text, p.draft, ctx);
      if (corr) return completeDraft(corr.draft);
      correctionAsks.current += 1;
      if (correctionAsks.current >= 2) return cancelPending();
      return ask(P.askWhat[l], "correction");
    }
    // ---- answering a single missing field
    if (mode === "household" && p?.draft) {
      const id = parseHouseholdAnswer(text, ctx);
      if (id) return completeDraft({ ...p.draft, household_id: id, household_guess: null });
      if (parseYesNo(text) === "cancel" || parseYesNo(text) === "no") return cancelPending();
      // she may have re-said the whole sentence
      const re = parseUtterance(text, ctx);
      if (re.intent === "log" && re.draft?.household_id) return completeDraft({ ...p.draft, ...stripNulls(re.draft) });
      return ask(askHousehold(hhRef.current, l, null), "household");
    }
    if (mode === "amount" && p?.draft) {
      const amt = parseAmountAnswer(text);
      if (amt != null) return completeDraft({ ...p.draft, amount: amt });
      if (parseYesNo(text) === "cancel" || parseYesNo(text) === "no") return cancelPending();
      return ask(P.askAmount[l], "amount");
    }
    if (mode === "type" && p?.draft) {
      const ty = parseTypeAnswer(text);
      if (ty) return completeDraft({ ...p.draft, type: ty, amount: ty === "work" || ty === "leave" ? null : p.draft.amount });
      if (parseYesNo(text) === "cancel" || parseYesNo(text) === "no") return cancelPending();
      return ask(P.askType[l], "type");
    }
    if (mode === "name" && p?.hd) {
      const name = text.replace(/[^\p{L}\s]/gu, "").trim().split(/\s+/)[0] ?? "";
      if (!name) return ask(P.askName[l], "name");
      return completeHousehold({ ...p.hd, display_name: `${name.charAt(0).toUpperCase()}${name.slice(1)} ji`, aliases: [name.toLowerCase()] });
    }
    if (mode === "pay" && p?.hd) {
      const amt = parseAmountAnswer(text);
      if (amt != null) return completeHousehold({ ...p.hd, monthly_pay: amt });
      return ask(P.askPay[l], "pay");
    }

    // ---- a new command
    awaiting.current = "command";
    if (p) setPend(null);
    let r = parseUtterance(text, ctx);
    if (r.intent === "unknown" || r.confidence < 0.6) {
      const keys = await getKeys();
      if (keys.anthropic) {
        const llm = await llmParse(text, hhRef.current, today, keys);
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
        if (r.household_id) {
          const h = hhRef.current.find((x) => x.id === r.household_id)!;
          const pd = computePayday(h, entriesRef.current, month);
          await say(paydayPhrase(h, pd, l), "answer", r.via);
        } else {
          const items = hhRef.current.map((h) => ({ h, p: computePayday(h, entriesRef.current, month) }));
          await say(allTotalsPhrase(items, l), "answer", r.via);
        }
        voiceMode.current = false;
        return;
      }
      case "today":
        await say(todayPhrase(entriesRef.current, hhRef.current, l, r.date!, today), "answer", r.via);
        voiceMode.current = false;
        return;
      default:
        voiceMode.current = false;
        await say(P.notUnderstood[l], "error");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ask, say, completeDraft, completeHousehold, confirmPending, cancelPending, leaveUnconfirmed]);

  handleRef.current = handle;

  /** Mic button: one tap starts, a second tap stops. */
  const toggleMic = useCallback(() => {
    if (phase === "listening") return stopListening();
    if (phase === "speaking") stopSpeaking();
    void startListening(pendingRef.current ? awaiting.current : "command");
  }, [phase, startListening, stopListening]);

  const submitText = useCallback((text: string) => {
    listener.current?.abort();
    listener.current = null;
    void handle(text, "typed");
  }, [handle]);

  const startNo = useCallback(() => {
    const l = workerRef.current?.language ?? "hi";
    if (pendingRef.current?.kind === "household") return void cancelPending();
    correctionAsks.current = 0;
    void ask(P.askWhat[l], "correction");
  }, [ask, cancelPending]);

  // Speak the welcome line once per first run.
  const welcomed = useRef(false);
  const welcome = useCallback(() => {
    if (welcomed.current || !workerRef.current) return;
    welcomed.current = true;
    void say(P.welcome[workerRef.current.language], "info");
  }, [say]);

  return {
    lang, phase, interim, turns, pending, lastAnswer, awaiting: awaiting.current,
    toggleMic, submitText, confirmPending, cancelPending, startNo, welcome, say,
  };
}

function stripNulls(d: Draft): Partial<Draft> {
  const out: Partial<Draft> = {};
  for (const [k, v] of Object.entries(d)) if (v != null && !(Array.isArray(v) && !v.length)) (out as Record<string, unknown>)[k] = v;
  return out;
}
