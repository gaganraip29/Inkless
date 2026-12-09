// "Best" mode speech-to-text: Sarvam's realtime stream (wss://api.sarvam.ai/speech-to-text-realtime/ws).
// The words appear while she speaks, Sarvam's own voice detector notices the end of the sentence, and the
// final text arrives ~0.3 s later: about 1.5 s faster per turn than recording, waiting 2 s and uploading.
//
// Browsers cannot set headers on a WebSocket, so the key goes in the subprotocol ("api-subscription-key.<key>"),
// the way Sarvam documents for browsers. The audio is also kept here, so when the connection fails the same
// recording is sent the ordinary way (sarvamTranscribe) and the turn is not lost.
import { encodeWav } from "./audio";
import { SARVAM_LANG, sarvamTranscribeFull, type Keys, type Recorder, type SttLang } from "./upgrades";
import { fromSarvamLang } from "./spokenLang";
import { accessToken, isCloudKey, SUPABASE_URL } from "./cloud";
import type { ScreenLang } from "./types";

export const REALTIME_URL = "wss://api.sarvam.ai/speech-to-text-realtime/ws";
const RATE = 16_000;

export interface RealtimeHandlers {
  onLevel?: (v: number) => void;
  /** Words so far (changes while she speaks). */
  onPartial?: (text: string) => void;
  /** The whole turn. text "" = nothing was said. sttMs = end of speech -> final text. */
  onFinal: (text: string, audio: Blob, sttMs: number, engine: "sarvam-rt" | "sarvam", heard?: ScreenLang) => void;
  onError: (e: string, audio?: Blob) => void;
}

export interface RealtimeOptions {
  /** Sarvam's end-of-speech silence (ms). */
  endMs?: number;
  /** After a final text, how long to wait for her to go on before the turn ends (ms). */
  graceMs?: number;
  /** Give up when she has not started speaking within this time (ms). */
  noSpeechMs?: number;
  keyterms?: string[];
}

/** Logged in without her own key: the same stream through our server's relay (supabase/functions/sarvam-rt). */
export function relayBase(): string {
  return `${SUPABASE_URL.replace(/^http/, "ws")}/functions/v1/sarvam-rt`;
}

/** The connection URL (keys go in the subprotocol, never in the URL). */
export function realtimeUrl(lang: SttLang, keys: Keys, endMs: number, keyterms: string[]): string {
  const q = new URLSearchParams({
    language_code: lang === "auto" ? "auto" : SARVAM_LANG[lang],
    model: keys.sarvamModel.startsWith("saaras:v4") ? keys.sarvamModel : "saaras:v4",
    sample_rate: String(RATE),
    encoding: "linear16",
    silence_duration_ms: String(endMs),
  });
  if (keyterms.length) q.set("keyterms", JSON.stringify(keyterms.slice(0, 50)));
  return `${isCloudKey(keys.sarvam) ? relayBase() : REALTIME_URL}?${q}`;
}

/** Joins the final pieces of one turn (she may pause mid-sentence) plus the words still coming. */
export function joinTurn(finals: string[], partial = ""): string {
  return [...finals, partial].map((s) => s.trim()).filter(Boolean).join(" ");
}

function toInt16(f: Float32Array): Int16Array {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
  return out;
}

/** Linear resampling to 16 kHz (only when the phone will not open a 16 kHz audio context). */
function resample(f: Float32Array, from: number): Float32Array {
  if (from === RATE) return f;
  const n = Math.floor((f.length * RATE) / from);
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const x = (i * from) / RATE;
    const a = Math.floor(x);
    const b = Math.min(a + 1, f.length - 1);
    out[i] = f[a] + (f[b] - f[a]) * (x - a);
  }
  return out;
}

function b64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export async function recordWithSarvamRealtime(
  lang: SttLang,
  keys: Keys,
  h: RealtimeHandlers,
  opts: RealtimeOptions = {},
): Promise<Recorder | null> {
  if (!navigator.mediaDevices?.getUserMedia || typeof WebSocket === "undefined") return null;
  const endMs = opts.endMs ?? 700;
  const graceMs = opts.graceMs ?? 450;
  const noSpeechMs = opts.noSpeechMs ?? 8000;
  const keyterms = opts.keyterms ?? [];

  const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  let ac: AudioContext;
  try { ac = new AC({ sampleRate: RATE }); } catch { ac = new AC(); }
  const src = ac.createMediaStreamSource(stream);
  const proc = ac.createScriptProcessor(2048, 1, 1);
  src.connect(proc);
  proc.connect(ac.destination);

  const chunks: Int16Array[] = []; // the whole turn, for the Test lab and the fallback
  let queued: Int16Array[] = []; // waiting for the socket to open
  const finals: string[] = [];
  let heardLang: ScreenLang | undefined; // the language Sarvam detected ("auto")
  let partial = "";
  let done = false;
  let open = false;
  let failed = false;
  let heard = false; // Sarvam (or, after a failure, the level meter) heard speech
  let speaking = false;
  let speechEndAt = 0;
  let lastLoud = Date.now();
  let finishTimer: ReturnType<typeof setTimeout> | undefined;
  const started = Date.now();

  const recording = () => {
    const total = chunks.reduce((a, c) => a + c.length, 0);
    const all = new Int16Array(total);
    let o = 0;
    for (const c of chunks) { all.set(c, o); o += c.length; }
    return new Blob([encodeWav(all, RATE) as BlobPart], { type: "audio/wav" });
  };

  let ws: WebSocket | null = null;
  try {
    // Her own key goes straight to Sarvam; through our server her log-in token opens the relay instead.
    const token = isCloudKey(keys.sarvam) ? await accessToken() : null;
    if (isCloudKey(keys.sarvam) && !token) failed = true;
    else ws = new WebSocket(realtimeUrl(lang, keys, endMs, keyterms), token ? ["mh-relay", `jwt.${token}`] : [`api-subscription-key.${keys.sarvam}`]);
  } catch {
    failed = true;
  }

  const send = (pcm: Int16Array) => {
    if (!ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ event: "audio_input", audio: b64(new Uint8Array(pcm.buffer, pcm.byteOffset, pcm.byteLength)) }));
  };

  const cleanup = () => {
    clearInterval(watch);
    clearTimeout(finishTimer);
    proc.onaudioprocess = null;
    try { proc.disconnect(); src.disconnect(); } catch { /* already gone */ }
    stream.getTracks().forEach((t) => t.stop());
    void ac.close().catch(() => undefined);
  };
  const closeSocket = () => {
    if (!ws) return;
    try {
      if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ event: "end" }));
      ws.close(); // stop the meter: Sarvam bills the audio it received
    } catch { /* closed */ }
    ws = null;
  };

  const finish = (text: string) => {
    if (done) return;
    done = true;
    cleanup();
    closeSocket();
    h.onFinal(text.trim(), recording(), speechEndAt ? Date.now() - speechEndAt : 0, "sarvam-rt", heardLang);
  };

  /** The connection is gone: send the recording the ordinary way once she stops. */
  const fallback = async () => {
    if (done) return;
    done = true;
    cleanup();
    closeSocket();
    const audio = recording();
    const t0 = Date.now();
    try {
      const r = finals.length ? { text: joinTurn(finals, partial), lang: heardLang } : await sarvamTranscribeFull(audio, lang, keys, keyterms);
      h.onFinal(r.text, audio, Date.now() - t0, "sarvam", r.lang);
    } catch (e) {
      h.onError(String(e), audio);
    }
  };

  proc.onaudioprocess = (e) => {
    if (done) return;
    const f = resample(e.inputBuffer.getChannelData(0), ac.sampleRate);
    let sum = 0;
    for (let i = 0; i < f.length; i++) sum += f[i] * f[i];
    const rms = Math.sqrt(sum / Math.max(1, f.length));
    h.onLevel?.(rms);
    if (rms > 0.04) { lastLoud = Date.now(); if (failed) heard = true; }
    const pcm = toInt16(f);
    chunks.push(pcm);
    if (open) send(pcm);
    else if (!failed) queued.push(pcm);
  };

  const watch = setInterval(() => {
    if (done) return;
    const now = Date.now();
    if (failed) {
      // Our own end-of-sentence rule, as in recordWithSarvam: 2 s quiet after speech.
      if ((heard && now - lastLoud > 2000) || now - started > 20000) void fallback();
      else if (!heard && now - started > noSpeechMs) { done = true; cleanup(); h.onFinal("", recording(), 0, "sarvam"); }
      return;
    }
    if (!heard && now - started > noSpeechMs) return finish("");
    if (speechEndAt && !speaking && !finals.length && now - speechEndAt > 2500) return finish(partial); // final never came
    if (now - started > 20000) return finish(joinTurn(finals, partial));
  }, 100);

  if (ws) {
    const opening = setTimeout(() => { if (!open) { failed = true; queued = []; closeSocket(); } }, 3000);
    ws.onopen = () => {
      clearTimeout(opening);
      open = true;
      for (const q of queued) send(q);
      queued = [];
    };
    ws.onmessage = (m) => {
      if (done) return;
      let d: { type?: string; event?: string; text?: string; language?: string; data?: { text?: string; language?: string }; is_fatal?: boolean; message?: string };
      try { d = JSON.parse(String(m.data)); } catch { return; }
      const ty = d.type ?? d.event ?? "";
      const text = d.text ?? d.data?.text ?? "";
      if (ty === "vad.speech_start") {
        heard = true;
        speaking = true;
        clearTimeout(finishTimer);
      } else if (ty === "vad.speech_end") {
        speaking = false;
        speechEndAt = Date.now();
      } else if (ty === "transcript.partial") {
        partial = text;
        h.onPartial?.(joinTurn(finals, partial));
      } else if (ty === "transcript.final") {
        if (text.trim()) finals.push(text.trim());
        heardLang = fromSarvamLang(d.language ?? d.data?.language) ?? heardLang;
        partial = "";
        h.onPartial?.(joinTurn(finals));
        clearTimeout(finishTimer);
        // She may carry on after a short pause: end the turn only if she stays quiet a moment longer.
        if (!speaking) finishTimer = setTimeout(() => finish(joinTurn(finals)), graceMs);
      } else if (ty === "error" && d.is_fatal !== false) {
        failed = true;
        closeSocket();
      }
    };
    ws.onclose = () => {
      if (done) return;
      if (!open || !finals.length) { failed = true; return; } // her words go the ordinary way
      finish(joinTurn(finals, partial));
    };
    ws.onerror = () => { failed = true; };
  }

  return {
    // A tap on the mic: the turn ends with what was said so far.
    stop: () => {
      if (done) return;
      if (failed) { void fallback(); return; }
      if (finals.length || partial) return finish(joinTurn(finals, partial));
      void fallback(); // nothing back yet: send what we have
    },
    abort: () => { if (done) return; done = true; cleanup(); closeSocket(); },
  };
}
