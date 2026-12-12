// The Echo Pod inside the app: one place that keeps the pod's state, and hands what the worker says into
// the pod (hold the button, speak, release) to the conversation, exactly like speech to the phone mic.
import { offlineMode, wantsAnswer } from "../lib/notes";
import { useEffect, useRef, useState } from "react";
import { Echo, isNative, type FoundPod, type PodSpeech, type PodState } from "./echo";
import { RECOGNITION_LANG, setPodSink, stopSpeaking, type PodSink } from "../lib/speech";
import { getKeys, sarvamKeyterms, sarvamTranscribeFull } from "../lib/upgrades";
import { cloudLimited, isCloudKey } from "../lib/cloud";
import { getLab, labControls, logSpeechError, onLabChange, wantAudio } from "../lib/lab";
import { b64ToBlob, bytesToB64, toWav16k } from "../lib/audio";
import { setPodLink, type PodLink } from "../lib/podLink";
import { db } from "../lib/db";
import type { useConversation } from "../useConversation";
import type { ScreenLang } from "../lib/types";

type Convo = ReturnType<typeof useConversation>;

/** Spoken / shown when pod audio could not be turned into words. */
function podErrorText(code: string): Record<ScreenLang, string> {
  if (code === "limit") {
    return { en: "Today's online voice limit is used up, so the pod can't be heard until midnight. Press the phone mic and speak.", hi: "Aaj ki online aawaz ki seema poori ho gayi, isliye raat 12 baje tak pod nahi sun sakta. Phone ka mic dabaakar boliye.", mr: "आजची ऑनलाइन आवाजाची मर्यादा संपली, म्हणून मध्यरात्रीपर्यंत पॉड ऐकू शकत नाही. फोनचा माइक दाबून बोला.", kn: "ಇಂದಿನ ಆನ್‌ಲೈನ್ ಧ್ವನಿ ಮಿತಿ ಮುಗಿದಿದೆ, ಹಾಗಾಗಿ ಮಧ್ಯರಾತ್ರಿವರೆಗೆ ಪಾಡ್ ಕೇಳಲಾರದು. ಫೋನಿನ ಮೈಕ್ ಒತ್ತಿ ಮಾತಾಡಿ.", ta: "இன்றைய ஆன்லைன் குரல் வரம்பு முடிந்தது, அதனால் நள்ளிரவு வரை பாட் கேட்காது. போன் மைக்கை அழுத்திப் பேசுங்கள்.", te: "ఈరోజు ఆన్‌లైన్ గొంతు పరిమితి అయిపోయింది, అందుకే అర్ధరాత్రి వరకు పాడ్ వినలేదు. ఫోన్ మైక్ నొక్కి మాట్లాడండి." };
  }
  if (code === "too-short" || code === "no-match" || code === "no-speech") {
    return { en: "I didn't catch that from the pod. Hold the button and speak again.", hi: "Pod se sunai nahi diya. Button dabaakar phir boliye.", mr: "पॉडवरून ऐकू आलं नाही. बटण दाबून पुन्हा बोला.", kn: "ಪಾಡ್‌ನಿಂದ ಕೇಳಿಸಲಿಲ್ಲ. ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮತ್ತೆ ಮಾತಾಡಿ.", ta: "பாடிலிருந்து கேட்கவில்லை. பட்டனை அழுத்திப் பிடித்து மீண்டும் பேசுங்கள்.", te: "పాడ్ నుండి వినిపించలేదు. బటన్ నొక్కి పట్టి మళ్ళీ మాట్లాడండి." };
  }
  if (code === "unsupported" || code === "language-not-supported" || code === "language-unavailable") {
    return {
      en: "This phone can't turn pod audio into words in this language. Use Android 13 or newer with the language's offline speech pack, or add a Sarvam key in Settings. The phone mic still works.",
      hi: "Is phone par pod ki aawaz is bhasha mein likhi nahi ja sakti. Android 13 aur bhasha ka offline speech pack chahiye, ya Settings mein Sarvam key. Phone ka mic chalta hai.",
      mr: "या फोनवर पॉडचा आवाज या भाषेत लिहिता येत नाही. Android 13 आणि भाषेचा ऑफलाइन स्पीच पॅक लागतो, किंवा Settings मध्ये Sarvam key. फोनचा माइक चालतो.", kn: "ಈ ಫೋನ್ ಈ ಭಾಷೆಯಲ್ಲಿ ಪಾಡ್ ಧ್ವನಿಯನ್ನು ಪದಗಳಾಗಿ ಮಾಡಲಾರದು. ಆ ಭಾಷೆಯ ಆಫ್‌ಲೈನ್ ಸ್ಪೀಚ್ ಪ್ಯಾಕ್ ಜೊತೆ Android 13 ಅಥವಾ ಹೊಸದನ್ನು ಬಳಸಿ, ಅಥವಾ ಸೆಟ್ಟಿಂಗ್‌ಗಳಲ್ಲಿ Sarvam key ಹಾಕಿ. ಫೋನಿನ ಮೈಕ್ ಕೆಲಸ ಮಾಡುತ್ತದೆ.", ta: "இந்த போனால் இந்த மொழியில் பாட் ஒலியை வார்த்தைகளாக மாற்ற முடியாது. அந்த மொழியின் ஆஃப்லைன் பேச்சுத் தொகுப்புடன் Android 13 அல்லது புதியதைப் பயன்படுத்துங்கள், அல்லது அமைப்புகளில் Sarvam key சேருங்கள். போனின் மைக் வேலை செய்யும்.", te: "ఈ ఫోన్ ఈ భాషలో పాడ్ ఆడియోను మాటలుగా మార్చలేదు. ఆ భాష ఆఫ్‌లైన్ స్పీచ్ ప్యాక్‌తో Android 13 లేదా కొత్తది వాడండి, లేదా సెట్టింగ్‌లలో Sarvam key పెట్టండి. ఫోన్ మైక్ పని చేస్తుంది.",
    };
  }
  if (code === "network" || code === "server" || code.startsWith("sarvam")) {
    return { en: "No connection for pod speech right now. Try again, or use the phone mic.", hi: "Abhi pod ki aawaz ke liye internet nahi. Phir koshish kariye ya phone ka mic use kariye.", mr: "आत्ता पॉडच्या आवाजासाठी इंटरनेट नाही. पुन्हा प्रयत्न करा किंवा फोनचा माइक वापरा.", kn: "ಈಗ ಪಾಡ್ ಧ್ವನಿಗೆ ಸಂಪರ್ಕ ಇಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಫೋನಿನ ಮೈಕ್ ಬಳಸಿ.", ta: "இப்போது பாட் பேச்சுக்கு இணைப்பு இல்லை. மீண்டும் முயலுங்கள், அல்லது போன் மைக்கைப் பயன்படுத்துங்கள்.", te: "ఇప్పుడు పాడ్ మాటకు కనెక్షన్ లేదు. మళ్ళీ ప్రయత్నించండి, లేదా ఫోన్ మైక్ వాడండి." };
  }
  return { en: "Pod speech didn't work. Try again, or use the phone mic.", hi: "Pod ki aawaz samajh nahi aayi. Phir koshish kariye.", mr: "पॉडचा आवाज समजला नाही. पुन्हा प्रयत्न करा.", kn: "ಪಾಡ್ ಧ್ವನಿ ಕೆಲಸ ಮಾಡಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಫೋನಿನ ಮೈಕ್ ಬಳಸಿ.", ta: "பாட் பேச்சு வேலை செய்யவில்லை. மீண்டும் முயலுங்கள், அல்லது போன் மைக்கைப் பயன்படுத்துங்கள்.", te: "పాడ్ మాట పని చేయలేదు. మళ్ళీ ప్రయత్నించండి, లేదా ఫోన్ మైక్ వాడండి." };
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
    // The native side calls Sarvam directly, so it needs a real key; through our server (logged in) the pod uses
    // the phone's own recogniser instead.
    sarvamKey: labControls().stt === "phone" || isCloudKey(k.sarvam) ? null : k.sarvam || null,
    keyterms: sarvamKeyterms(hs.filter((h) => !h.demo)),
    capturePod: wantAudio(),
    capturePhone: wantAudio() && lab.phoneMicAudio,
    // Logged in: pod audio comes back to the app, which sends it to Sarvam through our server (works on every
    // Android version; the phone's own recogniser can take pod audio only on Android 13+).
    podAudioToApp: isCloudKey(k.sarvam) && labControls().stt !== "phone",
  });
}

/** Reply clips (the natural voice) on the pod speaker. A stop before the clip reaches the pod cancels it. */
let podPlayToken = 0;
const POD_SINK: PodSink = {
  async play(src, onStart) {
    const t = ++podPlayToken;
    try {
      const wav = await toWav16k(await (await fetch(src)).blob());
      if (t !== podPlayToken) return "stopped";
      onStart();
      const r = await Echo.podPlay({ audio: bytesToB64(wav) });
      return r.played ? "played" : r.stopped ? "stopped" : "failed";
    } catch {
      return "failed";
    }
  },
  stop() {
    podPlayToken++;
    void Echo.podStopPlayback().catch(() => undefined);
  },
};

/** The conversation's follow-up questions are answered through the pod (hands-free: it stops when she does). */
const POD_LINK: PodLink = {
  listen: (noSpeechMs) => Echo.podListen({ auto: true, noSpeechMs }).then(() => true, () => false),
  stop: () => void Echo.podStopListen().catch(() => undefined),
  abort: () => void Echo.podStopListen({ discard: true }).catch(() => undefined),
};

/** Pod speech that could not become words: logged (Test lab) and said in her language. */
function podFailed(c: Convo, screen: ScreenLang, error: string, engine: string | undefined, audio: string | undefined) {
  c.showPhase("idle"); // frees the listening slot if the app was listening through the pod
  void logSpeechError({ text: "", source: "pod", engine: `pod-${engine ?? "none"}`, lang: c.micLang, error: cloudLimited() ? "daily-limit" : error, audio: audio ? b64ToBlob(audio) : null });
  const m = podErrorText(cloudLimited() ? "limit" : error);
  void c.say(() => ({ display: m[screen], speech: m[screen], en: m.en }), "error");
}

/**
 * Logged in: the pod's recording goes to Sarvam through our server, like the phone mic's. Without a connection
 * the phone's own recogniser gets a go (Android 13+ with the language's offline pack).
 */
async function podAudioToText(s: { audio: string; auto?: boolean }, c: Convo, screen: ScreenLang) {
  c.showPhase("thinking");
  const blob = b64ToBlob(s.audio, "audio/wav");
  const keepIt = wantAudio() ? blob : null;
  // No internet: the phone's own listening reads the pod audio where it can (Android 13+). A question is answered
  // now from the records; a new entry is kept with her voice and read back to her when the internet returns.
  if (typeof navigator !== "undefined" && navigator.onLine === false && offlineMode() === "later") {
    const n = await Echo.transcribeAudio({ audio: s.audio, lang: RECOGNITION_LANG[c.micLang], engine: "auto" }).catch(() => null);
    const said = n && !n.error ? n.text.trim() : "";
    if (said && wantsAnswer(said)) return c.submitVoice(said, { engine: `pod-${n!.engine}`, audio: keepIt });
    return c.keepNoteAudio(blob, said || undefined);
  }
  const keep = wantAudio() ? blob : null;
  const [keys, hs] = await Promise.all([getKeys(), db.households.toArray().catch(() => [])]);
  try {
    const r = await sarvamTranscribeFull(blob, c.listenLang(), keys, sarvamKeyterms(hs.filter((h) => !h.demo)));
    if (r.text.trim() || s.auto) return c.submitVoice(r.text, { engine: "pod-sarvam", audio: keep, heard: r.lang });
    return podFailed(c, screen, "no-match", "sarvam", wantAudio() ? s.audio : undefined);
  } catch {
    const n = await Echo.transcribeAudio({ audio: s.audio, lang: RECOGNITION_LANG[c.micLang], engine: "auto" }).catch(() => null);
    if (n && !n.error && n.text.trim()) return c.submitVoice(n.text, { engine: `pod-${n.engine}`, audio: keep });
    // No connection and no phone recogniser for pod audio: say "no connection", not "this phone can't".
    return podFailed(c, screen, "network", n?.engine ?? "sarvam", wantAudio() ? s.audio : undefined);
  }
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
          // The pod's own button: whatever the app was doing stops and it listens. When the app itself asked the
          // pod to listen (the answer to its question), it is already in that state.
          if (s.by !== "app") c.showPhase("listening");
          void syncPodOptions(c.micLang).catch(() => undefined); // households may have changed since start-up
        }
        else if (s.phase === "transcribing") c.showPhase("thinking");
        else if (s.phase === "audio") void podAudioToText(s, c, screenRef.current);
        else if (s.phase === "done") c.submitVoice(s.text, { engine: `pod-${s.engine}`, audio: s.audio ? b64ToBlob(s.audio) : null });
        else if (s.phase === "error") podFailed(c, screenRef.current, s.error, s.engine, s.audio);
      }),
      Echo.addListener("podButton", (ev) => {
        const c = convoRef.current;
        if (ev.type === "stop") stopSpeaking(); // pressed while the pod talked: it already went quiet
        else if (ev.type === "double") void c.replay(); // double press: hear the last answer again
      }),
    ];
    void Echo.podGetState().then(setState).catch(() => undefined);
    return () => { subs.forEach((p) => void p.then((h) => h.remove())); };
  }, [native]);

  // While a pod is connected: follow-up answers are heard through it, and (speaker on) replies play on it.
  const connected = state.state === "connected";
  const speakerOn = connected && state.speakerMode === true;
  useEffect(() => {
    if (!native) return;
    setPodLink(connected ? POD_LINK : null);
    setPodSink(speakerOn ? POD_SINK : null);
  }, [native, connected, speakerOn]);
  useEffect(() => () => { setPodLink(null); setPodSink(null); }, []);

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
