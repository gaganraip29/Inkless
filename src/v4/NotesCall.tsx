// The "call back" about voice notes kept while there was no internet (lib/notes.ts).
//
// Internet back: each note is written out by Sarvam, then the app rings like a phone call: Answer / In 30 min /
// Reject. On Answer it says when she said it and what she said, and the usual read-back asks for her yes; nothing is
// saved without it. "I forgot" / "what did I say?" offers to play her own recording; "play it" plays it. Rejected or
// unclear notes stay on Today ("Voice notes to check") with Play, Check and Delete: nothing she said is lost.
//
// With the app closed or in a pocket, Android itself rings (CallRing.kt): it watches for the internet even when the
// app is not running, and "In 30 min" is an alarm. That watch counts the notes of every profile; answering opens the
// profile that has them.
import { useCallback, useEffect, useRef, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { useConversation } from "../useConversation";
import type { ScreenLang } from "../lib/types";
import { tr } from "../lib/i18n";
import { clock, deleteNote, dropDone, notesDb, offlineMode, playNote, stopNote, updateNote, type VoiceNote } from "../lib/notes";
import { getKeys, offlineVoiceNeeds, saveOfflineVoice, sarvamKeyterms, sarvamTranscribeFull } from "../lib/upgrades";
import { spokenText } from "../lib/offlinevoice";
import { voice as V } from "../lib/replies";
import { getUi } from "../lib/i18n";
import { db } from "../lib/db";
import { activeProfile, listProfiles, openProfile } from "../lib/profiles";
import { answerYesNo } from "../lib/parser";
import { reply } from "../lib/replies";
import { vibrate } from "../lib/speech";
import { Echo, isNative } from "../native/echo";
import { Icon } from "./icons";

type Convo = ReturnType<typeof useConversation>;
type Mode = "idle" | "ringing" | "call";

const LATER_MIN = 30;
/** "She answered", carried over the reload that opens the profile the notes are in. */
const ANSWER = "mh-answer-call";
/** A missed call rings once more (after 30 minutes), then waits on Today. */
const MAX_RINGS = 2;

/** "I forgot", "what did I say?": she is offered her own recording. */
const FORGOT = new RegExp([
  "forgot", "forget", "don'?t remember", "do not remember", "what did i (say|tell)", "remind me",
  "yaa?d (nahi|nhi|nahin)", "bh[ou]o?l (gay|gai|gya)", "kya (bola|boli|kaha|bataya) tha", "pata nahi",
  "याद नहीं", "भूल ग", "क्या (बोला|बोली|कहा|बताया) था", "पता नहीं",
  "विसरल", "आठवत नाही", "काय (बोललो|बोलले|सांगितलं)",
  "ಮರೆತ", "ನೆನಪಿಲ್ಲ", "ಏನು ಹೇಳಿದ",
  "மறந்த", "நினைவில்லை", "ஞாபகம் இல்லை", "என்ன சொன்ன",
  "మర్చిపో", "గుర్తు లేదు", "ఏం చెప్పా",
].join("|"), "i");
/** "Play it", "sunao": play her recording now. */
const PLAY = new RegExp([
  "\\bplay\\b", "my (voice|recording)", "recording", "suna(o|do|iye| do)", "chala (do|dijiye)", "meri aa?waa?z",
  "सुनाओ", "सुना दो", "सुनाइए", "मेरी आवाज", "रिकॉर्डिंग", "ऐकव", "माझा आवाज",
  "ಕೇಳಿಸ", "ಪ್ಲೇ", "ನನ್ನ ಧ್ವನಿ", "ப்ளே", "கேட்க வை", "என் குரல்", "వినిపించ", "ప్లే", "నా గొంతు",
].join("|"), "i");

/** The words on the ringing call (the notification uses the screen language). */
function callWords(count: number) {
  return {
    title: tr({ en: "Mera Hisaab is calling", hi: "Mera Hisaab call kar raha hai", mr: "मेरा हिसाब कॉल करत आहे", kn: "ಮೇರಾ ಹಿಸಾಬ್ ಕಾಲ್ ಮಾಡುತ್ತಿದೆ", ta: "மேரா ஹிசாப் அழைக்கிறது", te: "మేరా హిసాబ్ కాల్ చేస్తోంది" }),
    text: tr({
      en: `Internet is back. Let's check the ${count === 1 ? "thing" : `${count} things`} you said with no internet.`,
      hi: `Internet aa gaya. Bina internet ke aapne jo ${count === 1 ? "baat" : `${count} baatein`} boli, chaliye check karein.`,
      mr: `इंटरनेट आलं. इंटरनेट नसताना सांगितलेल्या ${count === 1 ? "गोष्टी" : `${count} गोष्टी`} तपासूया.`,
      kn: `ಇಂಟರ್ನೆಟ್ ಬಂತು. ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಾಗ ನೀವು ಹೇಳಿದ ${count === 1 ? "ವಿಷಯ" : `${count} ವಿಷಯಗಳನ್ನು`} ನೋಡೋಣ.`,
      ta: `இணையம் வந்துவிட்டது. இணையம் இல்லாதபோது நீங்கள் சொன்ன ${count === 1 ? "ஒன்றை" : `${count} விஷயங்களை`} சரிபார்ப்போம்.`,
      te: `ఇంటర్నెట్ వచ్చింది. ఇంటర్నెట్ లేనప్పుడు మీరు చెప్పిన ${count === 1 ? "విషయం" : `${count} విషయాలు`} చూద్దాం.`,
    }),
    answer: tr({ en: "Answer", hi: "Uthaao", mr: "उचला", kn: "ಉತ್ತರಿಸಿ", ta: "எடு", te: "ఎత్తండి" }),
    later: tr({ en: "In 30 min", hi: "30 min baad", mr: "३० मिनिटांनी", kn: "30 ನಿಮಿಷ ನಂತರ", ta: "30 நிமிடம் கழித்து", te: "30 నిమిషాల తర్వాత" }),
    reject: tr({ en: "Reject", hi: "Kaat do", mr: "नाकारा", kn: "ತಿರಸ್ಕರಿಸಿ", ta: "நிராகரி", te: "తిరస్కరించు" }),
  };
}

const open = (n: VoiceNote) => n.state !== "done";
const callable = (n: VoiceNote, now = Date.now()) =>
  n.state === "ready" && !n.quiet && (n.snoozeUntil ?? 0) <= now && (n.rings ?? 0) < MAX_RINGS && now - (n.rangAt ?? 0) > LATER_MIN * 60_000;

export interface NotesCall {
  mode: Mode;
  notes: VoiceNote[];
  cur: VoiceNote | null;
  step: { at: number; of: number };
  playing: string | null;
  writing: boolean;
  /** Answered on the phone (the call stays on the phone) or with the pod button (on the pod). */
  answer: (via?: "phone" | "pod") => void;
  later: () => void;
  reject: () => void;
  missed: () => void;
  play: (n?: VoiceNote) => void;
  skip: () => void;
  end: () => void;
  check: (id: string) => void;
  remove: (id: string) => void;
}

/** Mounted once (the shell): rings when the internet is back, and runs the call. */
export function useNotesCall(convo: Convo, goToday: () => void): NotesCall {
  const pid = activeProfile().id;
  const notes = useLiveQuery(async () => (await notesDb.notes.where("profileId").equals(pid).toArray()).filter(open).sort((a, b) => a.at - b.at), [pid]) ?? [];
  const [mode, setModeState] = useState<Mode>("idle");
  const [cur, setCur] = useState<VoiceNote | null>(null);
  const [step, setStep] = useState({ at: 0, of: 0 });
  const [playing, setPlaying] = useState<string | null>(null);
  const [writing, setWriting] = useState(false);
  const convoRef = useRef(convo);
  convoRef.current = convo;
  const modeRef = useRef<Mode>("idle");
  const setMode = (m: Mode) => { modeRef.current = m; setModeState(m); };
  const curRef = useRef<VoiceNote | null>(null);
  const queue = useRef<string[]>([]);
  /** The note being checked: its sentence went to the conversation; done once that turn has settled. */
  const watch = useRef<{ id: string; busy: boolean; pending: boolean; asked: number | null; listens: number; me: number | null } | null>(null);
  const lastMe = () => [...convoRef.current.turns].reverse().find((t) => t.who === "me")?.id ?? null;
  const askedPlay = useRef(false);
  const proc = useRef<Promise<void> | null>(null);

  const all = () => notesDb.notes.where("profileId").equals(pid).toArray();

  /** Internet back: Sarvam writes out every kept note (oldest first). */
  const writeOut = useCallback(() => {
    if (proc.current) return proc.current;
    proc.current = (async () => {
      if (!navigator.onLine) return;
      const waiting = (await all()).filter((n) => n.state === "waiting").sort((a, b) => a.at - b.at);
      // No recording to write out (the phone wrote it offline): ready as it is.
      for (const n of waiting.filter((x) => !x.audio)) await updateNote(n.id, { state: "ready" });
      if (!waiting.length) return;
      setWriting(true);
      try {
        const [keys, hs] = await Promise.all([getKeys(), db.households.toArray().catch(() => [])]);
        const terms = sarvamKeyterms(hs.filter((h) => !h.demo));
        for (const n of waiting) {
          if (!navigator.onLine || !n.audio) continue;
          try {
            // A note kept while the mic detected any language is written out in the one she chose, unless "Any" is on.
            const r = await sarvamTranscribeFull(n.audio, n.stt === "auto" && !convoRef.current.micAuto ? n.lang : n.stt, keys, terms);
            // Sarvam's writing is the better one; if it heard nothing, the phone's own offline reading stays.
            await updateNote(n.id, { state: "ready", text: r.text.trim() || n.text || "", heard: r.lang ?? n.heard ?? n.lang });
          } catch {
            // Tried again when the line is better; the phone's own offline reading is used if there is one.
            await updateNote(n.id, n.text && (n.tries ?? 0) >= 1 ? { state: "ready" } : { tries: (n.tries ?? 0) + 1 });
          }
        }
      } finally { setWriting(false); }
    })().finally(() => { proc.current = null; });
    return proc.current;
  }, [pid]);

  /** Ring, once she is free: not over her own talk, and not over an entry waiting for her yes. */
  const maybeRing = useCallback(async () => {
    if (modeRef.current !== "idle" || !navigator.onLine) return;
    const c = convoRef.current;
    if (c.phase !== "idle" || c.pending || c.choices.length) return;
    const ns = await all();
    const due = ns.filter((n) => callable(n));
    if (!due.length) return;
    const now = Date.now();
    await Promise.all(due.map((n) => updateNote(n.id, { rangAt: now, rings: (n.rings ?? 0) + 1 })));
    if (isNative()) {
      const count = ns.filter((n) => n.state === "ready" && !n.quiet).length;
      const r = await Echo.ringCall(callWords(count)).catch(() => ({ shown: false }));
      if (r.shown) return; // ringing as a notification: what she picks comes back as "callAction"
    }
    setMode("ringing");
  }, [pid]);

  // Online: "noted, I'll call you back" is saved once in Sarvam's natural voice, so it plays the same with no internet.
  const voiceSaved = useRef(false);
  const saveNotedVoice = useCallback(async () => {
    if (voiceSaved.current || !navigator.onLine) return;
    voiceSaved.current = true;
    try {
      const keys = await getKeys();
      if (!keys.sarvam) return;
      for (const l of new Set<ScreenLang>([convoRef.current.micLang, getUi()])) {
        const want = [spokenText(V.kept(l), l), spokenText(V.keepAgain(l), l)];
        const need = await offlineVoiceNeeds(want, l, keys);
        if (need.missing.length) await saveOfflineVoice(need.missing, l, keys, () => undefined, new AbortController().signal);
      }
    } catch { voiceSaved.current = false; }
  }, []);

  const tick = useCallback(async () => { await writeOut(); await maybeRing(); void saveNotedVoice(); }, [writeOut, maybeRing, saveNotedVoice]);

  // Internet back, app opened, every half minute (a snoozed call comes due): write out, then ring.
  useEffect(() => {
    void dropDone().catch(() => undefined).then(tick);
    const on = () => void tick();
    window.addEventListener("online", on);
    document.addEventListener("visibilitychange", on);
    const t = window.setInterval(on, 30_000);
    return () => { window.removeEventListener("online", on); document.removeEventListener("visibilitychange", on); window.clearInterval(t); };
  }, [tick]);

  // Android rings by itself when the internet is back (even with the app closed): it needs the count and the words.
  // Every profile's notes count, so switching profiles does not stop the watch. Nothing is sent until they are read:
  // a count of 0 while loading would cancel a ring she had put off.
  const callCount = useLiveQuery(() => notesDb.notes.filter((n) => open(n) && !n.quiet).count(), []);
  useEffect(() => {
    if (!isNative() || callCount === undefined) return;
    void Echo.notesWaiting({ count: callCount, ...callWords(Math.max(callCount, 1)) }).catch(() => undefined);
    // Android 13+: with the app closed the call is a notification, and without her OK it is silently dropped.
    if (callCount > 0 && offlineMode() === "later") void Echo.allowCalls().catch(() => undefined);
  }, [callCount]);

  // ---------------------------------------------------------------- the call

  const say = async (build: (l: ScreenLang, sp: boolean) => string, lang: ScreenLang, kind: "info" | "question" = "info") => {
    await convoRef.current.say(reply(build, lang), kind);
  };

  const finish = async () => {
    const lang = langOf(curRef.current);
    convoRef.current.setIntercept(null);
    const release = () => convoRef.current.callRoute(null);
    setCur(null); curRef.current = null;
    setMode("idle");
    const left = (await all()).filter(open).length;
    await say((x, sp) => left ? ({
      en: `That's all for now. ${left === 1 ? "One note is" : `${left} notes are`} kept on Today to check.`,
      hi: sp ? `अभी के लिए इतना ही। ${left} बातें Today पर रखी हैं, बाद में देख लीजिए।` : `Abhi ke liye itna hi. ${left} baatein Today par rakhi hain, baad mein dekh lijiye.`,
      mr: `सध्या एवढंच. ${left} गोष्टी आज पानावर ठेवल्या आहेत.`,
      kn: `ಸದ್ಯಕ್ಕೆ ಇಷ್ಟೇ. ${left} ವಿಷಯಗಳನ್ನು ಇವತ್ತಿನ ಪುಟದಲ್ಲಿ ಇಟ್ಟಿದ್ದೇನೆ.`,
      ta: `இப்போதைக்கு இவ்வளவுதான். ${left} விஷயங்கள் இன்று பக்கத்தில் உள்ளன.`,
      te: `ఇప్పటికి ఇంతే. ${left} విషయాలు ఈరోజు పేజీలో ఉంచాను.`,
    })[x] : ({
      en: "That's all. Everything you said is checked.",
      hi: sp ? "बस इतना ही। आपकी सारी बातें देख ली गईं।" : "Bas itna hi. Aapki saari baatein dekh li gayi.",
      mr: "एवढंच. तुम्ही सांगितलेलं सगळं तपासलं.",
      kn: "ಇಷ್ಟೇ. ನೀವು ಹೇಳಿದ್ದೆಲ್ಲಾ ನೋಡಿ ಆಯಿತು.",
      ta: "அவ்வளவுதான். நீங்கள் சொன்னது எல்லாம் சரிபார்த்தாகிவிட்டது.",
      te: "అంతే. మీరు చెప్పినవన్నీ చూశాం.",
    })[x], lang);
    release(); // after the goodbye: it still came from where she answered
  };

  const langOf = (n: VoiceNote | null): ScreenLang => convoRef.current.answerIn(n?.heard ?? n?.lang);

  /** The next note in the call: when she said it, what she said, then the usual read-back and her yes. */
  const next = async (first = false): Promise<void> => {
    if (modeRef.current !== "call") return;
    const id = queue.current.shift();
    if (!id) return finish();
    let n = await notesDb.notes.get(id);
    if (!n || n.state === "done") return next(first);
    if (n.state === "waiting" && navigator.onLine) { await writeOut(); n = (await notesDb.notes.get(id)) ?? n; }
    if (modeRef.current !== "call") return;
    setCur(n); curRef.current = n;
    setStep((s) => ({ at: s.at + 1, of: s.of }));
    const lang = langOf(n);
    const at = n.at;
    const when = (x: ScreenLang, sp: boolean) => clock(at, x, sp);
    /** English: "At 2:15 pm" / "Yesterday at 7:10 pm". */
    const enAt = () => { const w = clock(at, "en"); return w.startsWith("yesterday ") ? `Yesterday at ${w.slice(10)}` : `At ${w}`; };
    const hello = first ? ({ en: "Hello! ", hi: "Namaste! ", mr: "नमस्कार! ", kn: "ನಮಸ್ಕಾರ! ", ta: "வணக்கம்! ", te: "నమస్కారం! " } as Record<ScreenLang, string>) : null;
    if (!n.text) {
      // Not written out (no words heard, or no answer from the server): her own voice, then she says it again.
      await say((x, sp) => (hello?.[x] ?? "") + ({
        en: `${enAt()} I could not make out what you said. Listen, and then say it again.`,
        hi: sp ? `${when(x, sp)} बजे आपने जो कहा, वो मैं समझ नहीं पाया। सुनिए, फिर से बोलिए।` : `${when(x, sp)} baje aapne jo kaha, woh main samajh nahi paaya. Suniye, phir se boliye.`,
        mr: `${when(x, sp)} वाजता तुम्ही काय सांगितलं ते कळलं नाही. ऐका, आणि पुन्हा सांगा.`,
        kn: `${when(x, sp)}ಕ್ಕೆ ನೀವು ಹೇಳಿದ್ದು ಅರ್ಥವಾಗಲಿಲ್ಲ. ಕೇಳಿ, ಮತ್ತೆ ಹೇಳಿ.`,
        ta: `${when(x, sp)} மணிக்கு நீங்கள் சொன்னது புரியவில்லை. கேளுங்கள், மீண்டும் சொல்லுங்கள்.`,
        te: `${when(x, sp)}కి మీరు చెప్పింది అర్థం కాలేదు. వినండి, మళ్ళీ చెప్పండి.`,
      })[x], lang);
      if (modeRef.current !== "call") return;
      await playIt(n, false);
      if (modeRef.current !== "call") return;
      watch.current = { id: n.id, busy: false, pending: false, asked: null, listens: 1, me: lastMe() };
      convoRef.current.listenNow();
      return;
    }
    await say((x, sp) => (hello?.[x] ?? "") + ({
      en: `${enAt()}, with no internet, you said: "${n!.text}".`,
      hi: sp ? `${when(x, sp)} बजे, बिना इंटरनेट के, आपने कहा: "${n!.text}"।` : `${when(x, sp)} baje, bina internet ke, aapne kaha: "${n!.text}".`,
      mr: `${when(x, sp)} वाजता, इंटरनेट नसताना, तुम्ही सांगितलं: "${n!.text}".`,
      kn: `${when(x, sp)}ಕ್ಕೆ, ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಾಗ, ನೀವು ಹೇಳಿದ್ದು: "${n!.text}".`,
      ta: `${when(x, sp)} மணிக்கு, இணையம் இல்லாதபோது, நீங்கள் சொன்னது: "${n!.text}".`,
      te: `${when(x, sp)}కి, ఇంటర్నెట్ లేనప్పుడు, మీరు చెప్పింది: "${n!.text}".`,
    })[x], lang);
    if (modeRef.current !== "call") return;
    watch.current = { id: n.id, busy: false, pending: false, asked: null, listens: 0, me: lastMe() };
    convoRef.current.submitVoice(n.text, { engine: "note", audio: n.audio, heard: lang, at: n.at });
  };

  /** Her own recording. After it, the question she was asked comes again (and the mic opens for her answer). */
  const playIt = async (n: VoiceNote, askAgain = true) => {
    const c = convoRef.current;
    c.interrupt();
    setPlaying(n.id);
    // No recording (the phone wrote it offline and couldn't keep the sound): her words are read out instead.
    if (n.audio) await playNote(n);
    else if (n.text) await say((x, sp) => ({ en: `You said: "${n.text}".`, hi: sp ? `आपने कहा था: "${n.text}"।` : `Aapne kaha tha: "${n.text}".`, mr: `तुम्ही सांगितलं: "${n.text}".`, kn: `ನೀವು ಹೇಳಿದ್ದು: "${n.text}".`, ta: `நீங்கள் சொன்னது: "${n.text}".`, te: `మీరు చెప్పింది: "${n.text}".` })[x], langOf(n));
    setPlaying(null);
    if (!askAgain || modeRef.current !== "call" || curRef.current?.id !== n.id) return;
    const after = convoRef.current;
    if (after.pending) { await after.sayPending(); convoRef.current.listenNow(); }
  };

  /**
   * ids: one note ("Check" on Today); null: every note still to check (she answered the call).
   * via: answered on the phone - the whole call stays on the phone's mic and speaker, even with the pod
   * connected; or with the pod button - the call runs on the pod.
   */
  const startCall = async (ids: string[] | null, via: "phone" | "pod") => {
    stopNote();
    if (isNative()) { void Echo.stopRing().catch(() => undefined); void Echo.podRing({ on: false }).catch(() => undefined); }
    convoRef.current.callRoute(via);
    goToday();
    queue.current = ids ?? [];
    setStep({ at: 0, of: ids?.length ?? 0 });
    setMode("call");
    // In the call, "I forgot" / "play it" are the call's to answer (before the conversation sees them).
    convoRef.current.setIntercept(async (text) => {
      const n = curRef.current;
      if (!n || modeRef.current !== "call") return false;
      if (askedPlay.current) {
        askedPlay.current = false;
        const yn = answerYesNo(text);
        if (yn === "yes" || PLAY.test(text)) { await playIt(n); return true; }
        if (yn === "no") {
          const c = convoRef.current;
          if (c.pending) { await c.sayPending(); convoRef.current.listenNow(); }
          return true;
        }
        return false;
      }
      if (PLAY.test(text)) { await playIt(n); return true; }
      if (FORGOT.test(text)) {
        askedPlay.current = true;
        await say((x, sp) => ({
          en: "No problem. Shall I play your own voice, what you said?",
          hi: sp ? "कोई बात नहीं। आपकी अपनी आवाज़ सुना दूँ, जो आपने कहा था?" : "Koi baat nahi. Aapki apni awaaz suna doon, jo aapne kaha tha?",
          mr: "हरकत नाही. तुम्ही जे सांगितलं, ते तुमच्याच आवाजात ऐकवू का?",
          kn: "ಪರವಾಗಿಲ್ಲ. ನೀವು ಹೇಳಿದ್ದನ್ನು ನಿಮ್ಮ ಧ್ವನಿಯಲ್ಲೇ ಕೇಳಿಸಲೇ?",
          ta: "பரவாயில்லை. நீங்கள் சொன்னதை உங்கள் குரலிலேயே கேட்க வைக்கட்டுமா?",
          te: "పర్వాలేదు. మీరు చెప్పింది మీ గొంతులోనే వినిపించనా?",
        })[x], langOf(n), "question");
        convoRef.current.listenNow();
        return true;
      }
      return false;
    });
    await writeOut(); // answered from Android's ring before the app could write them out
    if (!ids) {
      queue.current = (await all()).filter((n) => open(n) && !n.quiet).sort((a, b) => a.at - b.at).map((n) => n.id);
      setStep({ at: 0, of: queue.current.length });
    }
    await next(true);
  };

  // The note's sentence went through the usual conversation: wait until it has settled (saved, cancelled, answered,
  // or not understood). Questions in between (her yes, "which Ramesh?") get the mic opened once each.
  useEffect(() => {
    const w = watch.current;
    if (!w || mode !== "call") return;
    const { phase, pending, choices, turns } = convo;
    if (phase === "thinking" || phase === "speaking") { w.busy = true; return; }
    if (phase === "listening") { w.busy = true; return; }
    if (!w.busy) return;
    const lastApp = [...turns].reverse().find((t) => t.who === "app");
    if (pending || choices.length) {
      w.pending = w.pending || !!pending;
      if (lastApp && lastApp.id !== w.asked && w.listens < 4 && !playing) {
        w.asked = lastApp.id;
        w.listens += 1;
        convo.listenNow();
      }
      return;
    }
    // Settled. Not understood, or she said nothing: the note stays on Today to check, with her recording.
    watch.current = null;
    const spoke = [...turns].reverse().find((t) => t.who === "me")?.id ?? null;
    const failed = spoke === w.me || (!w.pending && lastApp?.kind === "error");
    void updateNote(w.id, failed ? { quiet: true } : { state: "done" }).then(() => next());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convo.phase, convo.pending, convo.choices, convo.turns, mode, playing]);

  // ---------------------------------------------------------------- her choices

  /** Answered with nothing to check in this profile: open the one that has the notes, and carry on there. */
  const answerWhereTheyAre = async (via: "phone" | "pod") => {
    if (!(await all()).some((n) => open(n) && !n.quiet)) {
      const other = await notesDb.notes.filter((n) => open(n) && !n.quiet && listProfiles().some((p) => p.id === n.profileId)).first();
      if (other) {
        sessionStorage.setItem(ANSWER, via);
        openProfile(other.profileId);
        window.location.reload();
        return;
      }
    }
    await startCall(null, via);
  };
  const answer = (via: "phone" | "pod" = "phone") => { if (modeRef.current !== "call") void answerWhereTheyAre(via); };
  const later = () => {
    setMode("idle");
    const until = Date.now() + LATER_MIN * 60_000;
    void all().then((ns) => Promise.all(ns.filter((n) => n.state === "ready" && !n.quiet).map((n) => updateNote(n.id, { snoozeUntil: until, rings: 0, rangAt: 0 }))));
    if (isNative()) void Echo.ringLater({ minutes: LATER_MIN }).catch(() => undefined);
  };
  const reject = () => {
    setMode("idle");
    void all().then((ns) => Promise.all(ns.filter((n) => open(n)).map((n) => updateNote(n.id, { quiet: true }))));
    if (isNative()) void Echo.stopRing().catch(() => undefined);
  };
  const missed = () => setMode("idle"); // rings once more later (MAX_RINGS); the notes wait on Today

  /** "In 30 min" / Reject on the notification are about the call, which covers every profile's notes. */
  const forEveryProfile = async (patch: Partial<VoiceNote>) => {
    const ns = await notesDb.notes.filter((n) => open(n) && !n.quiet).toArray();
    await Promise.all(ns.map((n) => updateNote(n.id, patch)));
  };

  // What she picked on Android's ringing notification (now, or before the app was running).
  const actRef = useRef({ answer, later, reject });
  actRef.current = { answer, later, reject };
  useEffect(() => {
    if (!isNative()) return;
    const via = sessionStorage.getItem(ANSWER);
    if (via) { sessionStorage.removeItem(ANSWER); actRef.current.answer(via === "pod" ? "pod" : "phone"); }
    const act = (a: string | null) => {
      if (a === "answer") actRef.current.answer("phone");
      else if (a === "answer-pod") actRef.current.answer("pod");
      else if (a === "later") { actRef.current.later(); void forEveryProfile({ snoozeUntil: Date.now() + LATER_MIN * 60_000, rings: 0, rangAt: 0 }); }
      else if (a === "reject") { actRef.current.reject(); void forEveryProfile({ quiet: true }); }
    };
    void Echo.takeCallAction().then((r) => act(r.action)).catch(() => undefined);
    const h = Echo.addListener("callAction", (e) => act(e.action));
    return () => { void h.then((x) => x.remove()); };
  }, []);

  const end = () => {
    watch.current = null;
    queue.current = [];
    askedPlay.current = false;
    stopNote();
    setPlaying(null);
    const c = convoRef.current;
    c.setIntercept(null);
    c.interrupt();
    if (c.pending) void c.cancelPending(); // not saved: the note stays on Today
    c.callRoute(null);
    setCur(null); curRef.current = null;
    setMode("idle");
  };
  const skip = () => {
    const n = curRef.current;
    watch.current = null;
    stopNote();
    setPlaying(null);
    const c = convoRef.current;
    c.interrupt();
    if (c.pending) void c.cancelPending();
    if (n) void updateNote(n.id, { quiet: true }).then(() => next());
  };
  const play = (n?: VoiceNote) => {
    const x = n ?? curRef.current;
    if (!x) return;
    if (playing === x.id) { stopNote(); setPlaying(null); return; }
    if (modeRef.current === "call" && x.id === curRef.current?.id) { void playIt(x); return; }
    setPlaying(x.id);
    void playNote(x).then(() => setPlaying(null));
  };
  const check = (id: string) => { if (modeRef.current === "idle") void startCall([id], "phone"); };
  const remove = (id: string) => { stopNote(); void deleteNote(id); };

  return { mode, notes, cur, step, playing, writing, answer, later, reject, missed, play, skip, end, check, remove };
}

// ------------------------------------------------------------------ screens

/** Ringing on screen: a two-tone phone ring with vibration, for 40 seconds. */
export function RingScreen({ call }: { call: NotesCall }) {
  const count = call.notes.filter((n) => n.state === "ready" && !n.quiet).length || 1;
  const w = callWords(count);
  const missed = useRef(call.missed);
  missed.current = call.missed;
  useEffect(() => {
    let ac: AudioContext | null = null;
    try { ac = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)(); } catch { /* no sound */ }
    const ring = () => {
      vibrate([700, 300, 700]);
      if (!ac) return;
      const t0 = ac.currentTime;
      for (const f of [440, 480]) {
        const o = ac.createOscillator();
        const g = ac.createGain();
        o.frequency.value = f;
        g.gain.setValueAtTime(0.0001, t0);
        for (const s of [0, 0.6]) {
          g.gain.exponentialRampToValueAtTime(0.12, t0 + s + 0.03);
          g.gain.setValueAtTime(0.12, t0 + s + 0.4);
          g.gain.exponentialRampToValueAtTime(0.0001, t0 + s + 0.45);
        }
        o.connect(g).connect(ac.destination);
        o.start(t0);
        o.stop(t0 + 1.1);
      }
    };
    ring();
    const t = window.setInterval(ring, 3000);
    const stop = window.setTimeout(() => missed.current(), 40_000);
    // The Echo Pod rings too; a press on it answers the call there (Android sends "answer-pod").
    if (isNative()) void Echo.podRing({ on: true }).catch(() => undefined);
    return () => {
      window.clearInterval(t); window.clearTimeout(stop); vibrate(0); void ac?.close().catch(() => undefined);
      if (isNative()) void Echo.podRing({ on: false }).catch(() => undefined);
    };
  }, []);
  return (
    <div className="call-ring" role="alertdialog" aria-modal="true" aria-labelledby="call-title" data-testid="call-ring">
      <div className="call-who">
        <span className="call-avatar" aria-hidden><Icon name="rupee" size={44} /></span>
        <strong id="call-title">{w.title}</strong>
        <p>{w.text}</p>
      </div>
      <div className="call-btns">
        <button className="call-btn call-no" onClick={call.reject} data-testid="call-reject"><span><Icon name="x" size={30} /></span>{w.reject}</button>
        <button className="call-btn call-later" onClick={call.later} data-testid="call-later"><span><Icon name="clock" size={30} /></span>{w.later}</button>
        <button className="call-btn call-yes" onClick={() => call.answer("phone")} data-testid="call-answer"><span><Icon name="phone" size={30} /></span>{w.answer}</button>
      </div>
    </div>
  );
}

/** In the call (top of Today): which note, what she said, her own voice, skip, end. */
export function CallCard({ call, l }: { call: NotesCall; l: ScreenLang }) {
  const n = call.cur;
  return (
    <section className="call-card" aria-live="polite" data-testid="call-card">
      <div className="call-card-top">
        <span className="call-live" aria-hidden />
        <strong>{tr({ en: "On call", hi: "Call chal raha hai", mr: "कॉल सुरू आहे", kn: "ಕಾಲ್‌ನಲ್ಲಿ", ta: "அழைப்பில்", te: "కాల్‌లో" })}</strong>
        {call.step.of > 1 && <span className="call-step">{call.step.at}/{call.step.of}</span>}
      </div>
      {n ? (
        <>
          <p className="call-when">{tr({ en: "You said at", hi: "Aapne kaha", mr: "तुम्ही सांगितलं", kn: "ನೀವು ಹೇಳಿದ್ದು", ta: "நீங்கள் சொன்னது", te: "మీరు చెప్పింది" })} {clock(n.at, l)}</p>
          <p className="call-said" lang={n.heard ?? n.lang}>{n.text ? `“${n.text}”` : tr({ en: "Could not write it out. Play it and say it again.", hi: "Likh nahi paaya. Sun kar phir se boliye.", mr: "लिहिता आलं नाही. ऐकून पुन्हा सांगा.", kn: "ಬರೆಯಲಾಗಲಿಲ್ಲ. ಕೇಳಿ, ಮತ್ತೆ ಹೇಳಿ.", ta: "எழுத முடியவில்லை. கேட்டு மீண்டும் சொல்லுங்கள்.", te: "రాయలేకపోయాను. విని మళ్ళీ చెప్పండి." })}</p>
          <div className="call-card-btns">
            <button className="v4-btn call-play" onClick={() => call.play()} data-testid="call-play">
              <Icon name={call.playing === n.id ? "mute" : "speaker"} size={20} />
              {call.playing === n.id ? tr({ en: "Stop", hi: "Roko", mr: "थांबवा", kn: "ನಿಲ್ಲಿಸಿ", ta: "நிறுத்து", te: "ఆపు" })
                : tr({ en: "Play what I said", hi: "Meri baat sunao", mr: "माझं बोलणं ऐकवा", kn: "ನಾನು ಹೇಳಿದ್ದು ಕೇಳಿಸಿ", ta: "நான் சொன்னதைக் கேட்க", te: "నేను చెప్పింది వినిపించు" })}
            </button>
            <button className="v4-text-btn" onClick={call.skip} data-testid="call-skip">{tr({ en: "Keep for later", hi: "Baad ke liye rakho", mr: "नंतरसाठी ठेवा", kn: "ನಂತರಕ್ಕೆ ಇಡಿ", ta: "பிறகு பார்க்க", te: "తర్వాతకు ఉంచు" })}</button>
            <button className="v4-text-btn call-end" onClick={call.end} data-testid="call-end">{tr({ en: "End call", hi: "Call band karo", mr: "कॉल बंद करा", kn: "ಕಾಲ್ ಮುಗಿಸಿ", ta: "அழைப்பை முடி", te: "కాల్ ముగించు" })}</button>
          </div>
        </>
      ) : (
        <p className="call-when">{tr({ en: "Writing what you said…", hi: "Aapki baat likh raha hoon…", mr: "तुम्ही सांगितलेलं लिहितो आहे…", kn: "ನೀವು ಹೇಳಿದ್ದನ್ನು ಬರೆಯುತ್ತಿದ್ದೇನೆ…", ta: "நீங்கள் சொன்னதை எழுதுகிறேன்…", te: "మీరు చెప్పింది రాస్తున్నాను…" })}</p>
      )}
    </section>
  );
}

/** Today: what she said with no internet and has not checked yet. Nothing is lost. */
export function NotesCard({ call, l, online }: { call: NotesCall; l: ScreenLang; online: boolean }) {
  const [sure, setSure] = useState<string | null>(null);
  if (!call.notes.length || call.mode !== "idle") return null;
  return (
    <section className="v4-card notes-card" data-testid="notes-card">
      <h2><Icon name="waveform" size={20} />{tr({ en: "Said with no internet", hi: "Bina internet ke boli baatein", mr: "इंटरनेट नसताना सांगितलेलं", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಾಗ ಹೇಳಿದ್ದು", ta: "இணையம் இல்லாதபோது சொன்னவை", te: "ఇంటర్నెట్ లేనప్పుడు చెప్పినవి" })}<span className="notes-count">{call.notes.length}</span></h2>
      <p className="notes-hint">{online
        ? tr({ en: "Check each one: I read it back and save it on your yes.", hi: "Har ek check kijiye: main padh kar sunaunga, aapki haan par save.", mr: "प्रत्येक तपासा: मी वाचून दाखवतो, तुमच्या होकारावर जतन.", kn: "ಪ್ರತಿಯೊಂದನ್ನು ನೋಡಿ: ಓದಿ ಹೇಳುತ್ತೇನೆ, ನಿಮ್ಮ ಹೌದು ಮೇಲೆ ಉಳಿಸುತ್ತೇನೆ.", ta: "ஒவ்வொன்றையும் சரிபாருங்கள்: படித்துக் காட்டுவேன், உங்கள் சரி பின் சேமிப்பேன்.", te: "ఒక్కొక్కటి చూడండి: చదివి వినిపిస్తాను, మీ సరే తర్వాత సేవ్." })
        : tr({ en: "Kept safe on this phone. When the internet is back, I will call you.", hi: "Phone mein surakshit hai. Internet aate hi main call karunga.", mr: "या फोनमध्ये सुरक्षित आहे. इंटरनेट आलं की मी कॉल करेन.", kn: "ಈ ಫೋನ್‌ನಲ್ಲಿ ಸುರಕ್ಷಿತ. ಇಂಟರ್ನೆಟ್ ಬಂದಾಗ ಕಾಲ್ ಮಾಡುತ್ತೇನೆ.", ta: "இந்த போனில் பத்திரமாக உள்ளது. இணையம் வந்ததும் அழைப்பேன்.", te: "ఈ ఫోన్‌లో భద్రంగా ఉంది. ఇంటర్నెట్ రాగానే కాల్ చేస్తాను." })}</p>
      <ul className="notes-list">
        {call.notes.map((n) => (
          <li key={n.id} data-testid="note-row">
            <span className="note-time">{clock(n.at, l)}</span>
            <span className="note-text" lang={n.heard ?? n.lang}>{n.text ? `“${n.text}”`
              : n.state === "waiting" ? (online && call.writing ? tr({ en: "Writing it out…", hi: "Likh raha hoon…", mr: "लिहितो आहे…", kn: "ಬರೆಯುತ್ತಿದ್ದೇನೆ…", ta: "எழுதுகிறேன்…", te: "రాస్తున్నాను…" }) : tr({ en: "Your voice, kept", hi: "Aapki awaaz, rakhi hai", mr: "तुमचा आवाज, ठेवला आहे", kn: "ನಿಮ್ಮ ಧ್ವನಿ, ಇಟ್ಟಿದೆ", ta: "உங்கள் குரல், வைத்துள்ளேன்", te: "మీ గొంతు, దాచాను" }))
              : tr({ en: "No words heard", hi: "Shabd sunai nahi diye", mr: "शब्द ऐकू आले नाहीत", kn: "ಪದಗಳು ಕೇಳಿಸಲಿಲ್ಲ", ta: "வார்த்தைகள் கேட்கவில்லை", te: "మాటలు వినిపించలేదు" })}</span>
            <span className="note-btns">
              {n.audio && (
                <button className="v4-icon-btn" onClick={() => call.play(n)} aria-label={tr({ en: "Play", hi: "Sunao", mr: "ऐकवा", kn: "ಕೇಳಿಸಿ", ta: "கேள்", te: "వినిపించు" })} data-testid="note-play">
                  <Icon name={call.playing === n.id ? "mute" : "speaker"} size={20} />
                </button>
              )}
              {online && n.state === "ready" && (
                <button className="v4-btn note-check" onClick={() => call.check(n.id)} data-testid="note-check">{tr({ en: "Check", hi: "Check karo", mr: "तपासा", kn: "ನೋಡಿ", ta: "சரிபார்", te: "చూడండి" })}</button>
              )}
              {sure === n.id ? (
                <button className="v4-text-btn note-del-sure" onClick={() => { setSure(null); call.remove(n.id); }} data-testid="note-delete-sure">{tr({ en: "Delete?", hi: "Mitaayein?", mr: "काढू?", kn: "ಅಳಿಸಲೇ?", ta: "நீக்கவா?", te: "తొలగించనా?" })}</button>
              ) : (
                <button className="v4-icon-btn" onClick={() => setSure(n.id)} aria-label={tr({ en: "Delete", hi: "Mitao", mr: "काढा", kn: "ಅಳಿಸಿ", ta: "நீக்கு", te: "తొలగించు" })} data-testid="note-delete"><Icon name="trash" size={20} /></button>
              )}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The status line with no internet: what happens to her words, and "Add now" (the phone writes it at once). */
export function OfflineLine({ convo, notes }: { convo: Convo; notes: VoiceNote[] }) {
  if (offlineMode() === "now") return null;
  const last = [...notes].reverse().find((n) => n.state === "waiting");
  const fresh = last && Date.now() - last.at < 3 * 60_000;
  return (
    <>
      <span className="v4-note-text">{tr({
        en: "No internet. Questions are answered from your records. New entries are noted, and I call you back when it returns.",
        hi: "Internet nahi hai. Sawaal ka jawaab records se milega. Nayi entry note hogi, internet aate hi call karunga.",
        mr: "इंटरनेट नाही. प्रश्नांची उत्तरं नोंदींमधून मिळतील. नवी नोंद लिहून ठेवतो, इंटरनेट आलं की कॉल करतो.",
        kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ಪ್ರಶ್ನೆಗಳಿಗೆ ದಾಖಲೆಗಳಿಂದ ಉತ್ತರ. ಹೊಸ ನಮೂದು ಬರೆದಿಟ್ಟು, ಇಂಟರ್ನೆಟ್ ಬಂದಾಗ ಕಾಲ್ ಮಾಡುತ್ತೇನೆ.",
        ta: "இணையம் இல்லை. கேள்விகளுக்கு பதிவுகளிலிருந்து பதில். புதிய பதிவு குறிக்கப்படும், இணையம் வந்ததும் அழைப்பேன்.",
        te: "ఇంటర్నెట్ లేదు. ప్రశ్నలకు రికార్డుల నుంచి జవాబు. కొత్త ఎంట్రీ నోట్ చేసి, ఇంటర్నెట్ రాగానే కాల్ చేస్తాను.",
      })}</span>
      {isNative() && (
        <button className="v4-text-btn" data-testid="add-now"
          onClick={() => { if (fresh && last) void convo.addNowLive(last.id); else convo.listenNow(true); }}>
          {tr({ en: "Add now", hi: "Abhi jodo", mr: "आत्ता जोडा", kn: "ಈಗ ಸೇರಿಸಿ", ta: "இப்போதே சேர்", te: "ఇప్పుడే చేర్చు" })}
        </button>
      )}
    </>
  );
}
