// Audio helpers for the Test lab: a side recorder for the browser microphone, base64 <-> Blob, and
// conversion of any recording (webm, ogg / WhatsApp voice note, m4a, wav) to 16 kHz mono WAV, the format
// Android's speech recognizer and Sarvam both accept.

export interface Tape {
  /** Stops recording and returns the audio (null if nothing was recorded). */
  stop(): Promise<Blob | null>;
  abort(): void;
}

/** Records the microphone alongside browser speech recognition. Null when recording is not possible. */
export async function startTape(): Promise<Tape | null> {
  if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: false } });
  } catch {
    return null;
  }
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => { if (e.data.size) chunks.push(e.data); };
  const release = () => stream.getTracks().forEach((t) => t.stop());
  rec.start(250);
  const started = Date.now();
  const limit = setTimeout(() => { if (rec.state !== "inactive") rec.stop(); }, 30_000);
  return {
    stop: () => new Promise<Blob | null>((resolve) => {
      clearTimeout(limit);
      const done = () => { release(); resolve(chunks.length && Date.now() - started > 200 ? new Blob(chunks, { type: rec.mimeType || "audio/webm" }) : null); };
      if (rec.state === "inactive") return done();
      rec.onstop = done;
      try { rec.stop(); } catch { done(); }
    }),
    abort: () => { clearTimeout(limit); try { if (rec.state !== "inactive") rec.stop(); } catch { /* already stopped */ } release(); },
  };
}

/** Android Chrome (the website, not the app) cannot record while its speech recognizer listens. */
export function canTapeBesideRecognizer(): boolean {
  return typeof navigator !== "undefined" && !/Android/i.test(navigator.userAgent);
}

export function b64ToBytes(b64: string): Uint8Array {
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64(bytes: Uint8Array): string {
  let s = "";
  const step = 0x8000;
  for (let i = 0; i < bytes.length; i += step) s += String.fromCharCode(...bytes.subarray(i, i + step));
  return btoa(s);
}

export function b64ToBlob(b64: string, type = "audio/wav"): Blob {
  return new Blob([b64ToBytes(b64) as BlobPart], { type });
}

export async function blobBytes(b: Blob): Promise<Uint8Array> {
  return new Uint8Array(await b.arrayBuffer());
}

/** 16-bit PCM mono -> WAV file bytes. */
export function encodeWav(pcm: Int16Array, rate = 16_000): Uint8Array {
  const out = new Uint8Array(44 + pcm.length * 2);
  const v = new DataView(out.buffer);
  const tag = (o: number, s: string) => { for (let i = 0; i < 4; i++) out[o + i] = s.charCodeAt(i); };
  tag(0, "RIFF"); v.setUint32(4, 36 + pcm.length * 2, true); tag(8, "WAVE");
  tag(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  tag(36, "data"); v.setUint32(40, pcm.length * 2, true);
  for (let i = 0; i < pcm.length; i++) v.setInt16(44 + i * 2, pcm[i], true);
  return out;
}

/** Length of a PCM WAV in milliseconds, read from its header (null if it is not a plain WAV). */
export function wavMs(bytes: Uint8Array): number | null {
  if (bytes.length < 44 || String.fromCharCode(...bytes.subarray(0, 4)) !== "RIFF") return null;
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const byteRate = v.getUint32(28, true);
  let o = 12;
  while (o + 8 <= bytes.length) {
    const id = String.fromCharCode(...bytes.subarray(o, o + 4));
    const size = v.getUint32(o + 4, true);
    if (id === "data") return byteRate ? Math.round((Math.min(size, bytes.length - o - 8) / byteRate) * 1000) : null;
    o += 8 + size;
  }
  return null;
}

/** Any recording the browser can decode -> 16 kHz mono 16-bit WAV. */
export async function toWav16k(blob: Blob): Promise<Uint8Array> {
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC();
  let decoded: AudioBuffer;
  try {
    decoded = await ac.decodeAudioData(await blob.arrayBuffer());
  } finally {
    void ac.close().catch(() => undefined);
  }
  const frames = Math.max(1, Math.ceil(decoded.duration * 16_000));
  const off = new OfflineAudioContext(1, frames, 16_000);
  const src = off.createBufferSource();
  src.buffer = decoded;
  src.connect(off.destination);
  src.start();
  const rendered = await off.startRendering();
  const f = rendered.getChannelData(0);
  const pcm = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) pcm[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32767)));
  return encodeWav(pcm);
}

/** File extension for a recording's type. */
export function audioExt(type: string): string {
  if (/wav/i.test(type)) return "wav";
  if (/webm/i.test(type)) return "webm"; // Chrome: "audio/webm;codecs=opus"
  if (/ogg|opus/i.test(type)) return "ogg";
  if (/mp4|m4a|aac/i.test(type)) return "m4a";
  if (/mpeg|mp3/i.test(type)) return "mp3";
  return "webm";
}

export function typeFromName(name: string): string {
  const ext = name.toLowerCase().split(".").pop() ?? "";
  return { wav: "audio/wav", ogg: "audio/ogg", opus: "audio/ogg", m4a: "audio/mp4", mp4: "audio/mp4", aac: "audio/aac", mp3: "audio/mpeg", webm: "audio/webm", amr: "audio/amr" }[ext] ?? "";
}
