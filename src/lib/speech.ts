// Speech in (Web Speech API, hi-IN / mr-IN) and speech out (speechSynthesis),
// plus short tones so every state has a sound (accessibility: the core flow needs no reading).
import type { Lang } from "./types";

/** The language the app LISTENS and SPEAKS in: the worker's language, or English. */
export type VoiceLang = Lang | "en";

export const RECOGNITION_LANG: Record<VoiceLang, string> = { hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type AnyRecognition = any;

export function recognitionCtor(): (new () => AnyRecognition) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => AnyRecognition) | null;
}

export function speechSupported(): boolean {
  return recognitionCtor() !== null;
}

export interface ListenHandlers {
  onInterim: (text: string) => void;
  onFinal: (text: string) => void; // called once, with the whole utterance ("" if nothing heard)
  onError?: (code: string) => void;
}

export interface Listener {
  stop: () => void;
  abort: () => void;
}

/**
 * FR-03: one tap starts; stops after ~2 s of silence or a second tap.
 * `noSpeechMs` ends the session early when nothing at all is said (used for the 5 s confirm wait).
 */
export function listen(lang: VoiceLang, h: ListenHandlers, opts: { silenceMs?: number; noSpeechMs?: number } = {}): Listener | null {
  const Ctor = recognitionCtor();
  if (!Ctor) return null;
  const silenceMs = opts.silenceMs ?? 2000;
  const rec: AnyRecognition = new Ctor();
  rec.lang = RECOGNITION_LANG[lang];
  rec.continuous = true;
  rec.interimResults = true;
  rec.maxAlternatives = 1;

  let finalText = "";
  let interimText = "";
  let done = false;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let noSpeechTimer: ReturnType<typeof setTimeout> | undefined;

  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(silenceTimer);
    clearTimeout(noSpeechTimer);
    h.onFinal((finalText + " " + interimText).replace(/\s+/g, " ").trim());
  };
  const armSilence = () => {
    clearTimeout(silenceTimer);
    silenceTimer = setTimeout(() => {
      try { rec.stop(); } catch { /* already stopped */ }
    }, silenceMs);
  };

  rec.onresult = (ev: AnyRecognition) => {
    clearTimeout(noSpeechTimer);
    let interim = "";
    for (let i = ev.resultIndex; i < ev.results.length; i++) {
      const r = ev.results[i];
      if (r.isFinal) finalText += " " + r[0].transcript;
      else interim += r[0].transcript;
    }
    interimText = interim;
    h.onInterim((finalText + " " + interimText).trim());
    armSilence();
  };
  rec.onerror = (ev: AnyRecognition) => {
    if (ev.error !== "no-speech" && ev.error !== "aborted") h.onError?.(ev.error);
  };
  rec.onend = finish;

  try {
    rec.start();
  } catch (err) {
    h.onError?.(String(err));
    return null;
  }
  if (opts.noSpeechMs) {
    noSpeechTimer = setTimeout(() => {
      try { rec.stop(); } catch { /* noop */ }
    }, opts.noSpeechMs);
  }
  return {
    stop: () => { try { rec.stop(); } catch { finish(); } },
    abort: () => { done = true; clearTimeout(silenceTimer); clearTimeout(noSpeechTimer); try { rec.abort(); } catch { /* noop */ } },
  };
}

// ------------------------------------------------------------------ speech out

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === "undefined") return [];
  const v = speechSynthesis.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
if (typeof speechSynthesis !== "undefined") {
  loadVoices();
  speechSynthesis.onvoiceschanged = () => loadVoices();
}

/** Score a voice: natural/neural/online voices sound far less robotic than legacy offline ones. */
function voiceScore(v: SpeechSynthesisVoice): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/natural|neural|wavenet|premium|enhanced/.test(n)) s += 50; // e.g. "Microsoft Swara Online (Natural)"
  if (/google/.test(n)) s += 30; // Google हिन्दी on Android/Chrome
  if (/online/.test(n)) s += 15;
  if (!v.localService) s += 5;
  // Prefer a warm female voice (no key needed): Google हिन्दी (Android/Chrome), Microsoft Swara / Aarohi
  // (Edge/Windows "Natural"), Apple Lekha / Kiyara. Known male voices are pushed down.
  if (/female|swara|aarohi|kalpana|lekha|kiyara|heera|ananya|neerja|google|zira|aria|jenny|sonia|libby|samantha|veena|isha/.test(n)) s += 40;
  if (/(^|[^e])male|hemant|madhur|prabhat|rishi|manohar|\sravi/.test(n)) s -= 60;
  return s;
}

export function voiceFor(lang: VoiceLang): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  const code = RECOGNITION_LANG[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const pick = (pred: (v: SpeechSynthesisVoice) => boolean) =>
    voices.filter(pred).sort((a, b) => voiceScore(b) - voiceScore(a))[0];
  return (
    pick((v) => norm(v) === code) ||
    pick((v) => norm(v).startsWith(lang)) ||
    // Marathi is often missing on phones; a Hindi voice reads Devanagari Marathi acceptably.
    (lang === "mr" ? pick((v) => norm(v).startsWith("hi")) : undefined) ||
    (lang === "en" ? pick((v) => norm(v).startsWith("en")) : undefined) ||
    null
  );
}

let muted = false;
export function setMuted(m: boolean) {
  muted = m;
  if (m && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Speak and resolve when finished. Resolves false if no suitable voice exists (caller shows text + tone). */
let neuralTTS: ((text: string, lang: VoiceLang) => Promise<boolean>) | null = null;
/** Optional upgrade: a neural TTS (Sarvam) that replaces the browser voice when a key is set. */
export function setNeuralTTS(fn: typeof neuralTTS) {
  neuralTTS = fn;
}

export async function speak(text: string, lang: VoiceLang): Promise<boolean> {
  if (muted) return false;
  if (neuralTTS) {
    try {
      if (await neuralTTS(text, lang)) return true;
    } catch { /* fall back to the browser voice */ }
  }
  return browserSpeak(text, lang);
}

function browserSpeak(text: string, lang: VoiceLang): Promise<boolean> {
  return new Promise((resolve) => {
    if (muted || typeof speechSynthesis === "undefined") return resolve(false);
    const voice = voiceFor(lang);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang ?? RECOGNITION_LANG[lang];
    if (voice) u.voice = voice;
    // Slightly slower with a touch more pitch reads warmer and clearer than the default monotone.
    u.rate = 0.92;
    u.pitch = 1.08;
    let settled = false;
    const end = (ok: boolean) => { if (!settled) { settled = true; resolve(ok); } };
    u.onend = () => end(true);
    u.onerror = () => end(false);
    // Safety net: some Android builds never fire onend.
    setTimeout(() => end(true), Math.min(15000, 1500 + text.length * 90));
    speechSynthesis.speak(u);
    if (!voice && !voicesCache.length) setTimeout(() => end(false), 400);
  });
}

export function stopSpeaking() {
  if (typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

// ------------------------------------------------------------------ tones

let ctx: AudioContext | null = null;
export type Tone = "listen" | "saved" | "error" | "question" | "stop";

export function tone(kind: Tone) {
  if (muted) return;
  try {
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = ctx ?? new AC();
    const notes: Record<Tone, number[]> = {
      listen: [660, 880],
      stop: [880, 660],
      saved: [523, 659, 784],
      question: [587, 740],
      error: [330, 262],
    };
    notes[kind].forEach((f, i) => {
      const o = ctx!.createOscillator();
      const g = ctx!.createGain();
      o.type = "sine";
      o.frequency.value = f;
      const t = ctx!.currentTime + i * 0.11;
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.1);
      o.connect(g).connect(ctx!.destination);
      o.start(t);
      o.stop(t + 0.12);
    });
  } catch {
    /* audio not available */
  }
}

export function vibrate(ms: number | number[]) {
  try { navigator.vibrate?.(ms); } catch { /* noop */ }
}
