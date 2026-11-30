// FR-19: better accuracy WITH keys. Without keys the app behaves the same, minus the upgrade.
//  - Sarvam speech-to-text replaces the browser recogniser (code-mixed Hindi/Marathi).
//  - Claude parses a sentence ONLY when the rule-based parser is unsure, returning the same Entry JSON.
// Keys come from VITE_* env vars at build time, or from Settings (stored only on this phone).
import type { Household, ParseResult } from "./types";
import type { VoiceLang } from "./speech";
import { getMeta } from "./db";
import { iso } from "./dates";
import { DOMESTIC } from "../vocab/domestic";
import { parseHouseholdAnswer } from "./parser";

export interface Keys {
  sarvam: string;
  sarvamModel: string;
  anthropic: string;
  anthropicModel: string;
  sarvamTtsModel: string;
  sarvamSpeaker: string;
}

const env = import.meta.env ?? {};

export async function getKeys(): Promise<Keys> {
  const local = await getMeta<Partial<Keys>>("keys", {});
  return {
    sarvam: local.sarvam || env.VITE_SARVAM_API_KEY || "",
    sarvamModel: local.sarvamModel || env.VITE_SARVAM_STT_MODEL || "saarika:v2.5",
    anthropic: local.anthropic || env.VITE_ANTHROPIC_API_KEY || "",
    anthropicModel: local.anthropicModel || env.VITE_ANTHROPIC_MODEL || "claude-opus-5-5",
    sarvamTtsModel: local.sarvamTtsModel || env.VITE_SARVAM_TTS_MODEL || "bulbul:v2",
    sarvamSpeaker: local.sarvamSpeaker || env.VITE_SARVAM_SPEAKER || "anushka",
  };
}

// ------------------------------------------------------------------ Sarvam STT

export interface Recorder {
  stop: () => void;
  abort: () => void;
}

/**
 * Record until ~2 s of silence (or stop()), then transcribe with Sarvam.
 * Resolves the transcript through onFinal; any failure calls onError so the caller can fall back.
 */
export async function recordWithSarvam(
  lang: VoiceLang,
  keys: Keys,
  h: { onLevel?: (v: number) => void; onFinal: (text: string) => void; onError: (e: string) => void },
  silenceMs = 2000,
): Promise<Recorder | null> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  let aborted = false;
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ac = new AC();
  const src = ac.createMediaStreamSource(stream);
  const an = ac.createAnalyser();
  an.fftSize = 512;
  src.connect(an);
  const buf = new Uint8Array(an.fftSize);
  let lastLoud = Date.now();
  let heard = false;
  const started = Date.now();
  const tick = setInterval(() => {
    an.getByteTimeDomainData(buf);
    let sum = 0;
    for (const b of buf) sum += ((b - 128) / 128) ** 2;
    const rms = Math.sqrt(sum / buf.length);
    h.onLevel?.(rms);
    if (rms > 0.04) { lastLoud = Date.now(); heard = true; }
    if ((heard && Date.now() - lastLoud > silenceMs) || Date.now() - started > 20000) stop();
  }, 100);

  const cleanup = () => {
    clearInterval(tick);
    stream.getTracks().forEach((t) => t.stop());
    ac.close().catch(() => undefined);
  };
  const stop = () => { if (rec.state !== "inactive") rec.stop(); };

  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  rec.onstop = async () => {
    cleanup();
    if (aborted) return;
    try {
      const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
      const fd = new FormData();
      fd.append("file", blob, "speech.webm");
      fd.append("model", keys.sarvamModel);
      fd.append("language_code", `${lang}-IN`);
      const res = await fetch("https://api.sarvam.ai/speech-to-text", {
        method: "POST",
        headers: { "api-subscription-key": keys.sarvam },
        body: fd,
      });
      if (!res.ok) throw new Error(`Sarvam ${res.status}`);
      const json = await res.json();
      h.onFinal(String(json.transcript ?? "").trim());
    } catch (err) {
      h.onError(String(err));
    }
  };
  rec.start(250);
  return { stop, abort: () => { aborted = true; stop(); cleanup(); } };
}

// ------------------------------------------------------------------ Claude fallback parser

/**
 * Called only when the rule-based parser is unsure (intent unknown or low confidence).
 * Returns the same shape the rules produce, or null on any failure (the app then asks her to repeat).
 */
export async function llmParse(text: string, households: Household[], today: Date, keys: Keys): Promise<ParseResult | null> {
  if (!keys.anthropic) return null;
  try {
    const [{ default: Anthropic }, { z }, { zodOutputFormat }] = await Promise.all([
      import("@anthropic-ai/sdk"),
      import("zod"),
      import("@anthropic-ai/sdk/helpers/zod"),
    ]);
    const Schema = z.object({
      intent: z.enum(["log", "total", "today", "unknown"]),
      household: z.string().nullable(),
      date: z.string().nullable(),
      type: z.enum(["work", "leave", "advance", "extra"]).nullable(),
      tasks: z.array(z.string()),
      amount: z.number().nullable(),
      confidence: z.number(),
    });
    // The key belongs to the worker's own phone; this is a browser-only app with no backend.
    const client = new Anthropic({ apiKey: keys.anthropic, dangerouslyAllowBrowser: true });
    const taskIds = DOMESTIC.tasks.map((t) => `${t.id} (${t.label.en}; e.g. ${t.words.slice(0, 3).join(", ")})`).join("; ");
    const response = await client.messages.parse({
      model: keys.anthropicModel,
      max_tokens: 1024,
      output_config: { effort: "low", format: zodOutputFormat(Schema) },
      system:
        "You convert one spoken sentence from an Indian domestic worker (Hindi, Hinglish or Marathi, possibly mis-transcribed) " +
        "into a work-diary entry. Households she works for: " +
        households.map((h) => `${h.display_name} (${h.aliases.join("/")})`).join(", ") +
        `. Task ids: ${taskIds}. Today is ${iso(today)}; "kal"/"काल" means yesterday when logging. ` +
        "intent: log (work done, leave/chutti, advance/udhaar/uchal taken, or extra paid work), total (asking how much is owed), today (asking what was logged today), unknown. " +
        "household: one of the household display names above, or null. amount: whole rupees or null. date: YYYY-MM-DD or null. " +
        "confidence: 0..1, your certainty. Never invent an amount that was not said.",
      messages: [{ role: "user", content: text }],
    });
    if (response.stop_reason === "refusal") return null;
    const out = response.parsed_output;
    if (!out) return null;
    const ctx = { households, today };
    const hid = out.household ? parseHouseholdAnswer(out.household, ctx) : null;
    const validTasks = out.tasks.filter((t) => DOMESTIC.tasks.some((d) => d.id === t));
    if (out.intent === "total") return { intent: "total", household_id: hid, month: iso(today).slice(0, 7), missing: [], confidence: out.confidence, via: "llm" };
    if (out.intent === "today") return { intent: "today", date: out.date ?? iso(today), missing: [], confidence: out.confidence, via: "llm" };
    if (out.intent !== "log") return null;
    const missing: ParseResult["missing"] = [];
    if (!hid) missing.push("household");
    if (!out.type) missing.push("type");
    if ((out.type === "advance" || out.type === "extra") && out.amount == null) missing.push("amount");
    return {
      intent: "log",
      draft: {
        household_id: hid,
        household_guess: hid ? null : out.household,
        date: out.date && /^\d{4}-\d{2}-\d{2}$/.test(out.date) ? out.date : iso(today),
        type: out.type,
        tasks: validTasks,
        amount: out.type === "advance" || out.type === "extra" ? (out.amount != null ? Math.round(out.amount) : null) : null,
        raw_text: text,
        confidence: out.confidence,
      },
      missing,
      confidence: out.confidence,
      via: "llm",
    };
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ Sarvam TTS (natural Indian voices)

let currentAudio: HTMLAudioElement | null = null;

/** Speak with Sarvam's neural voice. Returns false on any failure so the browser voice takes over. */
export async function sarvamSpeak(text: string, lang: VoiceLang, keys: Keys): Promise<boolean> {
  if (!keys.sarvam) return false;
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": keys.sarvam, "Content-Type": "application/json" },
    body: JSON.stringify({
      inputs: [text],
      target_language_code: `${lang}-IN`,
      speaker: keys.sarvamSpeaker,
      model: keys.sarvamTtsModel,
      pace: 0.95,
    }),
  });
  if (!res.ok) return false;
  const json = await res.json();
  const b64: string | undefined = json.audios?.[0];
  if (!b64) return false;
  currentAudio?.pause();
  const audio = new Audio(`data:audio/wav;base64,${b64}`);
  currentAudio = audio;
  return new Promise((resolve) => {
    audio.onended = () => resolve(true);
    audio.onerror = () => resolve(false);
    audio.play().catch(() => resolve(false));
  });
}
