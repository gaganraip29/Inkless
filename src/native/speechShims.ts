// Inside the Android app the WebView has neither SpeechRecognition nor speechSynthesis.
// These two small classes give the app the same browser interfaces, backed by Android's own speech
// recognizer and text-to-speech (through the native Echo plugin). src/lib/speech.ts is unchanged:
// it simply finds a working SpeechRecognition and speechSynthesis.
import type { PluginListenerHandle } from "@capacitor/core";
import { Echo } from "./echo";
import { _setSpeechEnv } from "../lib/speech";

type Handler<T> = ((ev: T) => void) | null;

// Test lab: the recording of the last phone-mic turn (Android 13+, while test mode keeps audio).
// The native side sends it just before "end", so it is here when listen() reports the words.
let lastAudio: { b64: string; at: number } | null = null;

/** The recording of the turn that just ended (base64 16 kHz WAV), once. */
export function takeNativeAudio(): string | null {
  const a = lastAudio;
  lastAudio = null;
  return a && Date.now() - a.at < 30_000 ? a.b64 : null;
}

/** The subset of the Web Speech API that src/lib/speech.ts listen() uses. */
class NativeRecognition {
  lang = "hi-IN";
  continuous = true;
  interimResults = true;
  maxAlternatives = 1;
  onresult: Handler<unknown> = null;
  onerror: Handler<{ error: string }> = null;
  onend: Handler<void> = null;
  private sub: PluginListenerHandle | null = null;
  private ended = false;

  start() {
    this.ended = false;
    lastAudio = null;
    void Echo.addListener("recognition", (ev) => {
      if (this.ended) return;
      if (ev.type === "audio") {
        if (ev.audio) lastAudio = { b64: ev.audio, at: Date.now() };
      } else if (ev.type === "partial" || ev.type === "final") {
        const result = Object.assign([{ transcript: ev.text ?? "", confidence: 1 }], { isFinal: ev.type === "final" });
        this.onresult?.({ resultIndex: 0, results: [result] });
      } else if (ev.type === "error") {
        this.onerror?.({ error: ev.error ?? "error" });
      } else if (ev.type === "end") {
        this.end();
      }
    }).then((h) => {
      this.sub = h;
      if (this.ended) { void h.remove(); return; }
      // Start only once the listener is registered, so no early result is lost.
      // No internet: ask Android for its offline recogniser (the language pack downloaded on the phone).
      return Echo.startRecognition({ lang: this.lang, preferOffline: typeof navigator !== "undefined" && navigator.onLine === false });
    }).catch((e: { code?: string; message?: string }) => {
      this.onerror?.({ error: e?.code ?? e?.message ?? "not-allowed" });
      this.end();
    });
  }

  stop() {
    void Echo.stopRecognition();
  }

  abort() {
    void Echo.abortRecognition();
    this.end();
  }

  private end() {
    if (this.ended) return;
    this.ended = true;
    void this.sub?.remove();
    this.sub = null;
    this.onend?.();
  }
}

/** SpeechSynthesisUtterance stand-in. */
class NativeUtterance {
  lang = "hi-IN";
  voice: { name: string; lang: string } | null = null;
  rate = 1;
  pitch = 1;
  onstart: Handler<unknown> = null;
  onend: Handler<unknown> = null;
  onerror: Handler<{ error: string }> = null;
  constructor(public text: string) {}
}

interface NativeVoice {
  name: string;
  lang: string;
  localService: boolean;
  default: boolean;
  voiceURI: string;
}

/** speechSynthesis stand-in. */
class NativeSynth {
  onvoiceschanged: unknown = null;
  private voices: NativeVoice[] = [];
  private active = new Map<string, NativeUtterance>();
  private n = 0;

  constructor() {
    void Echo.addListener("tts", (ev) => {
      const u = this.active.get(ev.id);
      if (!u) return;
      if (ev.type === "start") u.onstart?.({});
      else if (ev.type === "end") { this.active.delete(ev.id); u.onend?.({}); }
      else { this.active.delete(ev.id); u.onerror?.({ error: ev.error === "interrupted" ? "interrupted" : ev.error ?? "error" }); }
    });
    void Echo.getVoices().then(({ voices }) => {
      this.voices = voices.map((v) => ({ name: v.name, lang: v.lang, localService: v.local, default: false, voiceURI: v.name }));
      if (typeof this.onvoiceschanged === "function") (this.onvoiceschanged as () => void)();
    }).catch(() => undefined);
  }

  getVoices() {
    return this.voices;
  }

  speak(u: NativeUtterance) {
    const id = `u${++this.n}`;
    this.active.set(id, u);
    void Echo.speak({ id, text: u.text, lang: u.voice?.lang ?? u.lang, voice: u.voice?.name, rate: u.rate, pitch: u.pitch }).catch(() => {
      this.active.delete(id);
      u.onerror?.({ error: "engine-error" });
    });
  }

  cancel() {
    void Echo.stopSpeaking();
  }
}

let installed = false;

/** Called once at startup inside the Android app. */
export function installNativeSpeech() {
  if (installed) return;
  installed = true;
  (window as unknown as { SpeechRecognition: unknown }).SpeechRecognition = NativeRecognition;
  _setSpeechEnv({
    synth: new NativeSynth() as unknown as Parameters<typeof _setSpeechEnv>[0]["synth"],
    Utterance: NativeUtterance as unknown as Parameters<typeof _setSpeechEnv>[0]["Utterance"],
  });
}
