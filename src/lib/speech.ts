// Speech in (Web Speech API, hi-IN / mr-IN) and speech out (speechSynthesis),
// plus short tones so every state has a sound (accessibility: the core flow needs no reading).
import type { Lang } from "./types";

export const RECOGNITION_LANG: Record<Lang, string> = { hi: "hi-IN", mr: "mr-IN" };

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
export function listen(lang: Lang, h: ListenHandlers, opts: { silenceMs?: number; noSpeechMs?: number } = {}): Listener | null {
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

export function voiceFor(lang: Lang): SpeechSynthesisVoice | null {
  const voices = loadVoices();
  const code = RECOGNITION_LANG[lang].toLowerCase();
  return (
    voices.find((v) => v.lang.toLowerCase().replace("_", "-") === code) ||
    voices.find((v) => v.lang.toLowerCase().startsWith(lang)) ||
    // Marathi is often missing on phones; a Hindi voice reads Devanagari Marathi acceptably.
    (lang === "mr" ? voices.find((v) => v.lang.toLowerCase().startsWith("hi")) : undefined) ||
    null
  );
}

let muted = false;
export function setMuted(m: boolean) {
  muted = m;
  if (m && typeof speechSynthesis !== "undefined") speechSynthesis.cancel();
}

/** Speak and resolve when finished. Resolves false if no suitable voice exists (caller shows text + tone). */
export function speak(text: string, lang: Lang): Promise<boolean> {
  return new Promise((resolve) => {
    if (muted || typeof speechSynthesis === "undefined") return resolve(false);
    const voice = voiceFor(lang);
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.lang = voice?.lang ?? RECOGNITION_LANG[lang];
    if (voice) u.voice = voice;
    u.rate = 0.95;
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
