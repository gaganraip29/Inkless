// The Echo Pod inside the app: one place that keeps the pod's state, and hands what the worker says into
// the pod (hold the button, speak, release) to the conversation, exactly like speech to the phone mic.
import { useEffect, useRef, useState } from "react";
import { Echo, isNative, type FoundPod, type PodSpeech, type PodState } from "./echo";
import { RECOGNITION_LANG } from "../lib/speech";
import { getKeys, sarvamKeyterms } from "../lib/upgrades";
import { getLab, labControls, logSpeechError, onLabChange, wantAudio } from "../lib/lab";
import { b64ToBlob } from "../lib/audio";
import { db } from "../lib/db";
import type { useConversation } from "../useConversation";
import type { ScreenLang } from "../lib/types";

type Convo = ReturnType<typeof useConversation>;

/** Spoken / shown when pod audio could not be turned into words. */
function podErrorText(code: string): { en: string; hi: string; mr: string } {
  if (code === "too-short" || code === "no-match" || code === "no-speech") {
    return { en: "I didn't catch that from the pod. Hold the button and speak again.", hi: "Pod se sunai nahi diya. Button dabaakar phir boliye.", mr: "पॉडवरून ऐकू आलं नाही. बटण दाबून पुन्हा बोला." };
  }
  if (code === "unsupported" || code === "language-not-supported" || code === "language-unavailable") {
    return {
      en: "This phone can't turn pod audio into words in this language. Use Android 13 or newer with the language's offline speech pack, or add a Sarvam key in Settings. The phone mic still works.",
      hi: "Is phone par pod ki aawaz is bhasha mein likhi nahi ja sakti. Android 13 aur bhasha ka offline speech pack chahiye, ya Settings mein Sarvam key. Phone ka mic chalta hai.",
      mr: "या फोनवर पॉडचा आवाज या भाषेत लिहिता येत नाही. Android 13 आणि भाषेचा ऑफलाइन स्पीच पॅक लागतो, किंवा Settings मध्ये Sarvam key. फोनचा माइक चालतो.",
    };
  }
  if (code === "network" || code === "server" || code.startsWith("sarvam")) {
    return { en: "No connection for pod speech right now. Try again, or use the phone mic.", hi: "Abhi pod ki aawaz ke liye internet nahi. Phir koshish kariye ya phone ka mic use kariye.", mr: "आत्ता पॉडच्या आवाजासाठी इंटरनेट नाही. पुन्हा प्रयत्न करा किंवा फोनचा माइक वापरा." };
  }
  return { en: "Pod speech didn't work. Try again, or use the phone mic.", hi: "Pod ki aawaz samajh nahi aayi. Phir koshish kariye.", mr: "पॉडचा आवाज समजला नाही. पुन्हा प्रयत्न करा." };
}

/**
 * Language, the optional Sarvam key, and the household names Sarvam should expect (keyterms).
 * Test lab: "phone only" leaves the key out; recordings are kept while test mode keeps audio.
 */
async function syncPodOptions(micLang: ScreenLang): Promise<void> {
  const [k, hs] = await Promise.all([getKeys(), db.households.toArray().catch(() => [])]);
  const lab = getLab();
  await Echo.setOptions({
    lang: RECOGNITION_LANG[micLang],
    sarvamKey: labControls().stt === "phone" ? null : k.sarvam || null,
    keyterms: sarvamKeyterms(hs.filter((h) => !h.demo)),
    capturePod: wantAudio(),
    capturePhone: wantAudio() && lab.phoneMicAudio,
  });
}

/**
 * Mounted once (App -> Diary). Keeps the pod in the same language as the mic, and turns pod speech into
 * conversation turns. Returns the live pod state for the screen.
 */
export function usePodBridge(convo: Convo, screen: ScreenLang): { native: boolean; state: PodState; speech: PodSpeech | null } {
  const native = isNative();
  const [state, setState] = useState<PodState>({ state: native ? "idle" : "unsupported" });
  const [speech, setSpeech] = useState<PodSpeech | null>(null);
  const convoRef = useRef(convo);
  convoRef.current = convo;
  const screenRef = useRef(screen);
  screenRef.current = screen;

  // Language and the optional Sarvam key follow the app's settings.
  useEffect(() => {
    if (!native) return;
    void syncPodOptions(convo.micLang);
    return onLabChange(() => void syncPodOptions(convo.micLang)); // test mode switched on / off
  }, [native, convo.micLang]);

  useEffect(() => {
    if (!native) return;
    const subs = [
      Echo.addListener("podState", setState),
      Echo.addListener("podSpeech", (s) => {
        setSpeech(s);
        const c = convoRef.current;
        if (s.phase === "listening") {
          c.showPhase("listening");
          void syncPodOptions(c.micLang).catch(() => undefined); // households may have changed since start-up
        }
        else if (s.phase === "transcribing") c.showPhase("thinking");
        else if (s.phase === "done") c.submitVoice(s.text, { engine: `pod-${s.engine}`, audio: s.audio ? b64ToBlob(s.audio) : null });
        else if (s.phase === "error") {
          void logSpeechError({ text: "", source: "pod", engine: `pod-${s.engine ?? "none"}`, lang: c.micLang, error: s.error, audio: s.audio ? b64ToBlob(s.audio) : null });
          const m = podErrorText(s.error);
          void c.say(() => ({ display: m[screenRef.current], speech: m[screenRef.current], en: m.en }), "error");
        }
      }),
    ];
    void Echo.podGetState().then(setState).catch(() => undefined);
    return () => { subs.forEach((p) => void p.then((h) => h.remove())); };
  }, [native]);

  return { native, state, speech };
}

/** Scan results while the Echo Pod screen is open. */
export function usePodScan(native: boolean): { found: FoundPod[]; error: string | null; scan: () => Promise<void> } {
  const [found, setFound] = useState<FoundPod[]>([]);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!native) return;
    const sub = Echo.addListener("podFound", (ev) => setFound(ev.devices));
    return () => { void sub.then((h) => h.remove()); void Echo.podStopScan().catch(() => undefined); };
  }, [native]);
  const scan = async () => {
    setError(null);
    setFound([]);
    try {
      await Echo.podScan();
    } catch (e) {
      setError((e as { code?: string })?.code ?? "error");
    }
  };
  return { found, error, scan };
}
