// Speech in (Web Speech API, hi-IN / mr-IN) and speech out (speechSynthesis, or an optional cloud voice),
// plus short tones so every state has a sound.
//
// Playback reports what actually happened, never just "done":
//   finished     - the engine said it started and later said it ended
//   timeout      - it started, but never reported an end in a reasonable time (some Android builds)
//   failed       - it never started (no voice, blocked, engine error, network voice too slow)
//   interrupted  - stopped on purpose (mute, replay, new recording, navigation, a newer reply)
//   muted        - the worker muted replies; nothing was played
//   unavailable  - this browser has no speech output at all
// Even "finished" only means the phone REPORTED playback. Whether a person heard it is a separate question
// the UI asks her (Test voice) - it is never inferred from a browser event.
import { callRoute } from "./podLink";
import type { Lang } from "./types";

export const RECOGNITION_LANG: Record<Lang | "en", string> = { en: "en-IN", hi: "hi-IN", mr: "mr-IN", kn: "kn-IN", ta: "ta-IN", te: "te-IN" };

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
export function listen(lang: Lang | "en", h: ListenHandlers, opts: { silenceMs?: number; noSpeechMs?: number } = {}): Listener | null {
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
  let errored = false;
  let silenceTimer: ReturnType<typeof setTimeout> | undefined;
  let noSpeechTimer: ReturnType<typeof setTimeout> | undefined;

  const finish = () => {
    if (done) return;
    done = true;
    clearTimeout(silenceTimer);
    clearTimeout(noSpeechTimer);
    if (errored) return; // the error handler already told the caller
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
    if (ev.error === "no-speech" || ev.error === "aborted") return;
    // Keep anything already heard; otherwise report the error (network, not-allowed, audio-capture...).
    if ((finalText + interimText).trim()) return;
    errored = true;
    h.onError?.(ev.error);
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

// ------------------------------------------------------------------ environment (swappable in tests)

interface SynthLike {
  speak(u: SpeechSynthesisUtterance): void;
  cancel(): void;
  getVoices(): SpeechSynthesisVoice[];
  onvoiceschanged: unknown;
}
interface AudioLike {
  play(): Promise<void>;
  pause(): void;
  duration: number;
  onplaying: (() => void) | null;
  onended: (() => void) | null;
  onerror: (() => void) | null;
  onloadedmetadata: (() => void) | null;
}
interface Env {
  synth: SynthLike | null;
  Utterance: (new (text: string) => SpeechSynthesisUtterance) | null;
  Audio: (new (src: string) => AudioLike) | null;
  online: () => boolean;
}

let env: Env = {
  synth: typeof speechSynthesis !== "undefined" ? speechSynthesis : null,
  Utterance: typeof SpeechSynthesisUtterance !== "undefined" ? SpeechSynthesisUtterance : null,
  Audio: typeof Audio !== "undefined" ? (Audio as unknown as Env["Audio"]) : null,
  online: () => (typeof navigator === "undefined" ? true : navigator.onLine !== false),
};

/** Tests only. */
export function _setSpeechEnv(next: Partial<Env>) {
  env = { ...env, ...next };
  voicesCache = [];
}

// ------------------------------------------------------------------ voices

let voicesCache: SpeechSynthesisVoice[] = [];
function loadVoices(): SpeechSynthesisVoice[] {
  if (!env.synth) return [];
  const v = env.synth.getVoices();
  if (v.length) voicesCache = v;
  return voicesCache;
}
if (env.synth) {
  loadVoices();
  env.synth.onvoiceschanged = () => loadVoices();
}

/** Score a voice: natural/neural/online voices sound far less robotic than legacy offline ones. */
function voiceScore(v: SpeechSynthesisVoice, preferLocal: boolean): number {
  const n = v.name.toLowerCase();
  let s = 0;
  if (/natural|neural|wavenet|premium|enhanced/.test(n)) s += 50; // e.g. "Microsoft Swara Online (Natural)"
  if (/google/.test(n)) s += 30; // Google हिन्दी on Android/Chrome
  if (/online/.test(n)) s += 15;
  if (!v.localService) s += 5;
  if (/female|swara|aarohi|kalpana|lekha|kiyara|heera|ananya|neerja|google/.test(n)) s += 40;
  if (/(^|[^e])male|hemant|madhur|prabhat|rishi|manohar|\sravi/.test(n)) s -= 60;
  // Android (Google) voices are named like "hi-in-x-hia-local": a / c are female, d / e male.
  if (/-x-[a-z]{2}[ac]-/.test(n)) s += 40;
  if (/-x-[a-z]{2}[de]-/.test(n)) s -= 60;
  // Without a connection a network voice cannot start: an offline voice is the only one that can be heard.
  if (preferLocal) s += v.localService ? 200 : -200;
  return s;
}

export function voiceFor(lang: Lang | "en", opts: { preferLocal?: boolean; exclude?: SpeechSynthesisVoice } = {}): SpeechSynthesisVoice | null {
  const voices = loadVoices().filter((v) => v !== opts.exclude);
  const preferLocal = opts.preferLocal ?? !env.online();
  const code = RECOGNITION_LANG[lang].toLowerCase();
  const norm = (v: SpeechSynthesisVoice) => v.lang.toLowerCase().replace("_", "-");
  const pick = (pred: (v: SpeechSynthesisVoice) => boolean) =>
    voices.filter(pred).sort((a, b) => voiceScore(b, preferLocal) - voiceScore(a, preferLocal))[0];
  return (
    pick((v) => norm(v) === code) ||
    pick((v) => norm(v).startsWith(lang)) ||
    // Marathi is often missing on phones; a Hindi voice reads Devanagari Marathi acceptably.
    (lang === "mr" ? pick((v) => norm(v).startsWith("hi")) : undefined) ||
    null
  );
}

// ------------------------------------------------------------------ playback

export type PlayResult = "finished" | "timeout" | "failed" | "interrupted" | "muted" | "unavailable";
export interface PlayOutcome {
  result: PlayResult;
  started: boolean; // the engine reported that sound began
  engine: "cloud" | "browser" | null;
  reason?: string; // no-voice | no-start | blocked | engine error code | offline
}

/** Did the phone report that this reply played? (Not proof that anyone heard it.) */
export function played(o: PlayOutcome): boolean {
  return o.started && (o.result === "finished" || o.result === "timeout");
}

export const TIMING = {
  browserStartMs: 3500, // a network voice on a slow link can take this long to begin; longer = failed
  audioStartMs: 4000,
  cloudFetchMs: 7000, // bounded cloud TTS request; then the browser voice takes over
  endPerCharMs: 110,
  endBaseMs: 4000,
  endMaxMs: 30000,
  instantEndMs: 250, // an "end" this soon with no "start" is a silent failure, not speech
};

let muted = false;
export function setMuted(m: boolean) {
  muted = m;
  if (m) stopSpeaking();
}
export function isMuted() {
  return muted;
}

export type CloudVoice = (text: string, lang: Lang | "en", signal: AbortSignal) => Promise<string | null>;
let cloudVoice: CloudVoice | null = null;
/** Optional upgrade: a neural TTS (Sarvam) that returns an audio URL; played through the same path. */
export function setCloudVoice(fn: CloudVoice | null) {
  cloudVoice = fn;
}

/** Offline voice: a natural clip already on the phone for this exact sentence, or null. Never uses the network. */
export type SavedVoice = (text: string, lang: Lang | "en") => Promise<string | null>;
let savedVoice: SavedVoice | null = null;
export function setSavedVoice(fn: SavedVoice | null) {
  savedVoice = fn;
}

let gen = 0; // every new reply / stop bumps this; anything older that resolves later is stale
let cloudAbort: AbortController | null = null;
let currentAudio: AudioLike | null = null;
let activeFinish: ((r: PlayOutcome) => void) | null = null;
let activeEngine: PlayOutcome["engine"] = null;
let activeStarted = false;

/** Stops browser speech AND cloud audio, cancels a pending cloud request, and marks older replies stale. */
export function stopSpeaking() {
  gen++;
  try { env.synth?.cancel(); } catch { /* noop */ }
  cloudAbort?.abort();
  cloudAbort = null;
  if (currentAudio) {
    try { currentAudio.pause(); } catch { /* noop */ }
    currentAudio = null;
  }
  const f = activeFinish;
  activeFinish = null;
  f?.({ result: "interrupted", started: activeStarted, engine: activeEngine });
}

export interface SpeakOptions {
  onStart?: (engine: "cloud" | "browser") => void;
}

/** Speak one reply. Interrupts any older reply first. Resolves with what actually happened. */
export async function speak(text: string, lang: Lang | "en", opts: SpeakOptions = {}): Promise<PlayOutcome> {
  stopSpeaking();
  const my = gen;
  if (muted) return { result: "muted", started: false, engine: null };
  if (cloudVoice && env.online()) {
    const ac = new AbortController();
    cloudAbort = ac;
    const timer = setTimeout(() => ac.abort(), TIMING.cloudFetchMs);
    let src: string | null = null;
    try {
      src = await cloudVoice(text, lang, ac.signal);
    } catch { /* timeout / network / provider error -> browser voice */ }
    clearTimeout(timer);
    if (cloudAbort === ac) cloudAbort = null;
    if (my !== gen) return { result: "interrupted", started: false, engine: "cloud" }; // a newer turn won
    if (src) {
      const o = await playClip(src, my, opts);
      if (o.result !== "failed") return o;
      if (my !== gen) return { ...o, result: "interrupted" };
    }
  }
  // No internet (or the natural voice is switched off): a sentence fetched before is still played in the
  // natural voice from the phone; only sentences never heard before fall back to the phone's own voice.
  if (savedVoice && !(cloudVoice && env.online())) {
    const src = await savedVoice(text, lang).catch(() => null);
    if (my !== gen) return { result: "interrupted", started: false, engine: "cloud" };
    if (src) {
      const o = await playClip(src, my, opts);
      if (o.result !== "failed") return o;
      if (my !== gen) return { ...o, result: "interrupted" };
    }
  }
  if (muted) return { result: "muted", started: false, engine: null };
  const first = await browserSpeak(text, lang, my, opts);
  // A network voice that never started (slow or no connection): try an offline voice once.
  if (first.result === "failed" && first.reason === "no-start" && my === gen) {
    const used = voiceFor(lang);
    const local = voiceFor(lang, { preferLocal: true, exclude: used ?? undefined });
    if (local && local.localService && local !== used) return browserSpeak(text, lang, my, opts, local);
  }
  return first;
}

// ------------------------------------------------------------------ Echo Pod speaker

/**
 * Optional: reply clips (the natural voice) play on the Echo Pod speaker instead of the phone. `play` calls
 * onStart when the pod begins, and resolves "played" once the pod has finished, "stopped" when interrupted, or
 * "failed" (before any sound, the phone then plays the clip). The phone's own voice reaches the pod natively.
 */
export interface PodSink {
  play(src: string, onStart: () => void): Promise<"played" | "stopped" | "failed">;
  stop(): void;
}
let podSink: PodSink | null = null;
export function setPodSink(s: PodSink | null) {
  podSink = s;
}

/** A clip: on the pod when its speaker is on (falling back to the phone if the pod can't), else on the phone. */
async function playClip(src: string, my: number, opts: SpeakOptions): Promise<PlayOutcome> {
  const sink = callRoute() === "phone" ? null : podSink; // a call answered on the phone: the phone speaker
  if (sink) {
    const o = await playOnPod(sink, src, my, opts);
    if (o.result !== "failed" || o.started) return o;
    if (my !== gen) return { ...o, result: "interrupted" };
  }
  return playAudio(src, my, opts);
}

function playOnPod(sink: PodSink, src: string, my: number, opts: SpeakOptions): Promise<PlayOutcome> {
  return new Promise((resolve) => {
    let started = false;
    let settled = false;
    const finish = (o: PlayOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(maxTimer);
      if (activeFinish === finish) activeFinish = null;
      if (o.result === "interrupted" || o.result === "timeout") sink.stop();
      resolve(o);
    };
    const maxTimer = setTimeout(() => finish({ result: started ? "timeout" : "failed", started, engine: "cloud", reason: started ? undefined : "pod" }), TIMING.endMaxMs);
    activeFinish = finish;
    activeEngine = "cloud";
    activeStarted = false;
    const markStarted = () => {
      if (started || settled || my !== gen) return;
      started = true;
      activeStarted = true;
      opts.onStart?.("cloud");
    };
    sink.play(src, markStarted).then(
      (r) => {
        if (r === "played") { markStarted(); finish({ result: "finished", started: true, engine: "cloud" }); }
        else if (r === "stopped") finish({ result: "interrupted", started, engine: "cloud" });
        else finish({ result: "failed", started, engine: "cloud", reason: "pod" });
      },
      () => finish({ result: "failed", started, engine: "cloud", reason: "pod" }),
    );
  });
}

function playAudio(src: string, my: number, opts: SpeakOptions): Promise<PlayOutcome> {
  return new Promise((resolve) => {
    if (!env.Audio) return resolve({ result: "failed", started: false, engine: "cloud", reason: "no-audio" });
    const a = new env.Audio(src);
    currentAudio = a;
    let started = false;
    let settled = false;
    let maxTimer: ReturnType<typeof setTimeout> | undefined;
    const finish = (o: PlayOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(startTimer);
      clearTimeout(maxTimer);
      if (activeFinish === finish) activeFinish = null;
      if (currentAudio === a && o.result !== "finished") { try { a.pause(); } catch { /* noop */ } }
      if (currentAudio === a) currentAudio = null;
      resolve(o);
    };
    activeFinish = finish;
    activeEngine = "cloud";
    activeStarted = false;
    const startTimer = setTimeout(() => finish({ result: "failed", started: false, engine: "cloud", reason: "no-start" }), TIMING.audioStartMs);
    a.onplaying = () => {
      if (started || my !== gen) return;
      started = true;
      activeStarted = true;
      clearTimeout(startTimer);
      opts.onStart?.("cloud");
      const dur = Number.isFinite(a.duration) && a.duration > 0 ? a.duration * 1000 + 3000 : TIMING.endMaxMs;
      maxTimer = setTimeout(() => finish({ result: "timeout", started: true, engine: "cloud" }), Math.min(dur, TIMING.endMaxMs));
    };
    a.onended = () => finish({ result: started ? "finished" : "failed", started, engine: "cloud", reason: started ? undefined : "no-start" });
    a.onerror = () => finish({ result: "failed", started, engine: "cloud", reason: "audio-error" });
    a.play().catch((err: unknown) =>
      finish({ result: "failed", started: false, engine: "cloud", reason: (err as { name?: string })?.name === "NotAllowedError" ? "blocked" : "audio-error" }),
    );
  });
}

function browserSpeak(text: string, lang: Lang | "en", my: number, opts: SpeakOptions, forced?: SpeechSynthesisVoice): Promise<PlayOutcome> {
  return new Promise((resolve) => {
    if (!env.synth || !env.Utterance) return resolve({ result: "unavailable", started: false, engine: null, reason: "no-synth" });
    const voice = forced ?? voiceFor(lang);
    const u = new env.Utterance(text);
    u.lang = voice?.lang ?? RECOGNITION_LANG[lang];
    if (voice) u.voice = voice;
    // Slightly slower with a touch more pitch reads warmer and clearer than the default monotone.
    u.rate = 0.92;
    u.pitch = 1.08;
    const t0 = Date.now();
    let started = false;
    let settled = false;
    let maxTimer: ReturnType<typeof setTimeout> | undefined;
    const noVoice = !voice ? "no-voice" : undefined;
    const finish = (o: PlayOutcome) => {
      if (settled) return;
      settled = true;
      clearTimeout(startTimer);
      clearTimeout(maxTimer);
      if (activeFinish === finish) activeFinish = null;
      if (o.result === "failed" || o.result === "timeout") { try { env.synth?.cancel(); } catch { /* noop */ } }
      resolve(o);
    };
    activeFinish = finish;
    activeEngine = "browser";
    activeStarted = false;
    const markStarted = () => {
      if (started) return;
      started = true;
      activeStarted = true;
      clearTimeout(startTimer);
      opts.onStart?.("browser");
      const max = Math.min(TIMING.endMaxMs, TIMING.endBaseMs + text.length * TIMING.endPerCharMs);
      maxTimer = setTimeout(() => finish({ result: "timeout", started: true, engine: "browser" }), max);
    };
    // No "start" in time = it did not play. This used to resolve as success; now it is a failure.
    const startTimer = setTimeout(
      () => finish({ result: "failed", started: false, engine: "browser", reason: noVoice ?? (env.online() ? "no-start" : "offline") }),
      TIMING.browserStartMs,
    );
    u.onstart = () => { if (my === gen) markStarted(); };
    u.onend = () => {
      if (!started) {
        // Some engines skip onstart. An end long enough after speak() is consistent with real speech;
        // an instant end is a silent failure (common when no voice for the language is installed).
        if (Date.now() - t0 < TIMING.instantEndMs) return finish({ result: "failed", started: false, engine: "browser", reason: noVoice ?? "ended-instantly" });
        started = true;
      }
      finish({ result: "finished", started: true, engine: "browser" });
    };
    u.onerror = (ev: SpeechSynthesisErrorEvent) => {
      const code = ev?.error ?? "error";
      if (my !== gen || code === "interrupted" || code === "canceled") return finish({ result: "interrupted", started, engine: "browser" });
      finish({ result: "failed", started, engine: "browser", reason: code === "not-allowed" ? "blocked" : noVoice ?? code });
    };
    try {
      env.synth.speak(u);
    } catch {
      finish({ result: "failed", started: false, engine: "browser", reason: "engine-error" });
    }
  });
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
