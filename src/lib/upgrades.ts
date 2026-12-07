// FR-19: better accuracy WITH keys. Without keys the app behaves the same, minus the upgrade.
//  - Sarvam speech-to-text replaces the browser recogniser (code-mixed Hindi/Marathi).
//  - Sarvam's chat model (or Claude, with only an Anthropic key) parses a sentence ONLY when the rule-based
//    parser is unsure, returning the same Entry JSON.
//  - Silence is cut from each recording and spoken replies are kept on the phone (Sarvam bills per second
//    and per character), roughly halving the Sarvam bill.
// Keys are typed into Settings and stored only on this phone. They are deliberately NOT read from
// VITE_* env vars: anything read at build time is baked into the public JavaScript bundle, so a shared
// team key would leak to every visitor. A team-funded service needs its own backend (see README).
// The one exception is devSarvamKey(): `npm run dev` on the team's own computer may use .env's key.
//
// What leaves the phone when a key is set:
//  - Sarvam STT: the recorded audio clip of each spoken turn  -> api.sarvam.ai
//  - Sarvam TTS: the text of each spoken reply                 -> api.sarvam.ai
//  - Sarvam chat: the text of a sentence the rules could not read, plus household names -> api.sarvam.ai
//  - Claude:     the same, only when there is an Anthropic key and no Sarvam key  -> api.anthropic.com
import { fromSarvamLang } from "./spokenLang";
import { audioExt, trimSilence } from "./audio";
import { cachedClip, clipKey, saveClip } from "./voicecache";
import type { Household, ParseResult, ScreenLang } from "./types";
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
  /** Optional override; by default a female voice is picked per language (SARVAM_VOICE). */
  sarvamSpeaker: string;
}

// Most accurate models available (checked against docs.sarvam.ai and the Claude model list, Dec 2026):
//  - Sarvam saaras:v4        speech-to-text: newest, recommended; Hindi/Marathi/Indian English, code-mixed speech,
//                            and "keyterms" so household names are heard correctly. (saarika:v2.5 is retired.)
//  - Sarvam bulbul:v4-flash  text-to-speech: newest, natural Indian voices. Voices are per language.
//  - Sarvam 105B (conversations) understanding, only for sentences the rules could not read; Claude Opus 5.5
//    when only an Anthropic key is saved.
export const SARVAM_STT_MODEL = "saaras:v4";
export const SARVAM_TTS_MODEL = "bulbul:v4-flash";
const TTS_PACE = 0.95;
export const ANTHROPIC_MODEL = "claude-opus-5-5";
/** Female bulbul:v4-flash voices, one per language (Ishita: a warm, clear voice that exists in all three). */
export const SARVAM_VOICE: Record<ScreenLang, string> = {
  hi: "ishita_hi_social",
  mr: "ishita_mr_conversational",
  en: "ishita_en_customer",
};
export const SARVAM_LANG: Record<ScreenLang, string> = { hi: "hi-IN", mr: "mr-IN", en: "en-IN" };

/** Words Sarvam should expect: household names and their aliases first (the words most often misheard). */
export function sarvamKeyterms(households: Pick<Household, "display_name" | "aliases">[]): string[] {
  const out: string[] = [];
  const add = (w: string) => {
    const t = w.trim().slice(0, 64);
    if (t && !out.some((o) => o.toLowerCase() === t.toLowerCase())) out.push(t);
  };
  for (const h of households) { add(h.display_name); h.aliases.forEach(add); }
  ["jhaadu", "pocha", "bartan", "khaana", "kapde", "chutti", "advance", "tankhwah"].forEach(add);
  return out.slice(0, 50); // the API takes at most 50
}

const env = import.meta.env ?? {};

/** SARVAM_API_KEY from .env, under `npm run dev` only (never in a build). */
export function devSarvamKey(): string {
  return typeof __DEV_SARVAM_KEY__ === "string" ? __DEV_SARVAM_KEY__ : "";
}

export async function getKeys(): Promise<Keys> {
  const local = await getMeta<Partial<Keys>>("keys", {});
  return {
    sarvam: local.sarvam || devSarvamKey(),
    sarvamModel: local.sarvamModel || env.VITE_SARVAM_STT_MODEL || SARVAM_STT_MODEL,
    anthropic: local.anthropic || "",
    anthropicModel: local.anthropicModel || env.VITE_ANTHROPIC_MODEL || ANTHROPIC_MODEL,
    sarvamTtsModel: local.sarvamTtsModel || env.VITE_SARVAM_TTS_MODEL || SARVAM_TTS_MODEL,
    sarvamSpeaker: local.sarvamSpeaker || env.VITE_SARVAM_SPEAKER || "",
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
export const STT_TIMEOUT_MS = 10000;
export const LLM_TIMEOUT_MS = 12000; // medium effort thinks a little before answering

/**
 * One recording -> text with Sarvam speech-to-text (also used by the Test lab to re-run a recording).
 * The silence before and after the speech is cut first, since Sarvam bills per second of audio.
 * Throws on a network error, a bad key ("Sarvam 403") or the time limit.
 */
/** What she speaks: one language, or "auto" (Sarvam detects it and says which). */
export type SttLang = ScreenLang | "auto";

export async function sarvamTranscribe(audio: Blob, lang: SttLang, keys: Keys, keyterms: string[] = [], signal?: AbortSignal): Promise<string> {
  return (await sarvamTranscribeFull(audio, lang, keys, keyterms, signal)).text;
}

/** The words and, with "auto", the language Sarvam heard. */
export async function sarvamTranscribeFull(audio: Blob, lang: SttLang, keys: Keys, keyterms: string[] = [], signal?: AbortSignal): Promise<{ text: string; lang?: ScreenLang }> {
  audio = await trimSilence(audio);
  const ctl = new AbortController();
  const onAbort = () => ctl.abort();
  signal?.addEventListener("abort", onAbort);
  const fd = new FormData();
  fd.append("file", audio, `speech.${audioExt(audio.type)}`);
  fd.append("model", keys.sarvamModel);
  fd.append("language_code", lang === "auto" ? "unknown" : SARVAM_LANG[lang]);
  fd.append("mode", "transcribe"); // Hindi/Marathi in Devanagari, as the parser expects
  if (keyterms.length && keys.sarvamModel.startsWith("saaras:v4")) fd.append("keyterms", JSON.stringify(keyterms.slice(0, 50)));
  const timer = setTimeout(() => ctl.abort(), STT_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.sarvam.ai/speech-to-text", {
      method: "POST",
      headers: { "api-subscription-key": keys.sarvam },
      body: fd,
      signal: ctl.signal,
    });
    if (!res.ok) throw new Error(`Sarvam ${res.status}`);
    const json = await res.json();
    return { text: String(json.transcript ?? "").trim(), lang: fromSarvamLang(json.language_code) };
  } catch (e) {
    if (ctl.signal.aborted && !signal?.aborted) throw new Error("timeout");
    throw e;
  } finally {
    clearTimeout(timer);
    signal?.removeEventListener("abort", onAbort);
  }
}

export async function recordWithSarvam(
  lang: SttLang,
  keys: Keys,
  h: { onLevel?: (v: number) => void; onFinal: (text: string, audio: Blob, sttMs: number, heard?: ScreenLang) => void; onError: (e: string, audio?: Blob) => void },
  silenceMs = 2000,
  keyterms: string[] = [],
): Promise<Recorder | null> {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") return null;
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const rec = new MediaRecorder(stream);
  const chunks: Blob[] = [];
  let aborted = false;
  const fetchAbort = new AbortController();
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
    const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
    const t0 = Date.now();
    try {
      const r = await sarvamTranscribeFull(blob, lang, keys, keyterms, fetchAbort.signal);
      if (aborted) return; // a newer turn (or a button tap) took over while we waited
      h.onFinal(r.text, blob, Date.now() - t0, r.lang);
    } catch (err) {
      if (aborted) return;
      h.onError(fetchAbort.signal.aborted ? "timeout" : String(err), blob);
    }
  };
  rec.start(250);
  return { stop, abort: () => { aborted = true; fetchAbort.abort(); stop(); cleanup(); } };
}

// ------------------------------------------------------------------ LLM fallback parser (Sarvam, else Claude)

/** Sarvam's chat model: fast (no long reasoning), Indian languages, ~₹0.006 a sentence (Dec 2026). */
export const SARVAM_LLM_MODEL = "sarvam-105b-conversations";

/** What the model returns; checked by hand (Sarvam) or by zod (Claude). */
export interface LlmEntry {
  intent: "log" | "total" | "today" | "unknown";
  household: string | null;
  date: string | null;
  type: "work" | "leave" | "advance" | "extra" | null;
  tasks: string[];
  amount: number | null;
  confidence: number;
}

/** The instructions both models get: who she works for, the task ids, today's date and the JSON fields. */
export function parseInstructions(households: Household[], today: Date): string {
  const taskIds = DOMESTIC.tasks.map((t) => `${t.id} (${t.label.en}; e.g. ${t.words.slice(0, 3).join(", ")})`).join("; ");
  return (
    "You convert one spoken sentence from an Indian domestic worker (Hindi, Hinglish or Marathi, possibly mis-transcribed) " +
    "into a work-diary entry. Households she works for: " +
    households.map((h) => `${h.display_name} (${h.aliases.join("/")})`).join(", ") +
    `. Task ids: ${taskIds}. Today is ${iso(today)}; "kal"/"काल" means yesterday when logging. ` +
    "intent: log (work done, leave/chutti, advance/udhaar/uchal taken, or extra paid work), total (asking how much is owed), today (asking what was logged today), unknown. " +
    "household: one of the household display names above, or null. amount: whole rupees or null. date: YYYY-MM-DD or null. " +
    "confidence: 0..1, your certainty. Never invent an amount that was not said. " +
    "The recording may also catch other people (family, the employer, a TV) or her talking to them: use only what she " +
    "says about her own work, leave or money for the diary; if two different entries are mixed, take the one stated " +
    "most clearly and lower confidence; if it is only other talk, intent is unknown."
  );
}

const INTENTS = ["log", "total", "today", "unknown"] as const;
const TYPES = ["work", "leave", "advance", "extra"] as const;

/** A model's JSON reply -> LlmEntry, or null when it is not one. Tolerates ```json fences and missing fields. */
export function readLlmEntry(raw: string): LlmEntry | null {
  const m = raw.match(/\{[\s\S]*\}/);
  if (!m) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(m[0]); } catch { return null; }
  if (!o || typeof o !== "object") return null;
  const intent = INTENTS.find((i) => i === o.intent);
  if (!intent) return null;
  const str = (v: unknown) => (typeof v === "string" && v.trim() && v.trim().toLowerCase() !== "null" ? v.trim() : null);
  const num = (v: unknown) => (typeof v === "number" && isFinite(v) ? v : typeof v === "string" && /^\d+(\.\d+)?$/.test(v.trim()) ? Number(v) : null);
  return {
    intent,
    household: str(o.household),
    date: str(o.date),
    type: TYPES.find((t) => t === o.type) ?? null,
    tasks: Array.isArray(o.tasks) ? o.tasks.filter((t): t is string => typeof t === "string") : [],
    amount: num(o.amount),
    confidence: Math.max(0, Math.min(1, num(o.confidence) ?? 0.5)),
  };
}

/** LlmEntry -> the same ParseResult the rules produce (household matched against her list, tasks checked). */
export function llmToParse(out: LlmEntry, text: string, households: Household[], today: Date): ParseResult | null {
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
}

/**
 * Called only when the rule-based parser is unsure (intent unknown or low confidence).
 * Sarvam's chat model when there is a Sarvam key (the same key as speech), else Claude with an Anthropic key.
 * Returns the same shape the rules produce, or null on any failure (the app then asks her to repeat).
 */
export async function llmParse(text: string, households: Household[], today: Date, keys: Keys): Promise<ParseResult | null> {
  const out = keys.sarvam ? await sarvamParse(text, households, today, keys) : keys.anthropic ? await claudeParse(text, households, today, keys) : null;
  return out ? llmToParse(out, text, households, today) : null;
}

/** Bounded: no retries, LLM_TIMEOUT_MS. JSON mode, low temperature. */
export async function sarvamParse(text: string, households: Household[], today: Date, keys: Keys): Promise<LlmEntry | null> {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), LLM_TIMEOUT_MS);
  try {
    const res = await fetch("https://api.sarvam.ai/v1/chat/completions", {
      method: "POST",
      headers: { "api-subscription-key": keys.sarvam, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: SARVAM_LLM_MODEL,
        messages: [
          {
            role: "system",
            content: parseInstructions(households, today) +
              ' Reply with one JSON object only: {"intent", "household", "date", "type" (work|leave|advance|extra|null), "tasks" (task ids), "amount", "confidence"}.',
          },
          { role: "user", content: text },
        ],
        response_format: { type: "json_object" },
        temperature: 0.1,
        max_tokens: 400,
      }),
      signal: ctl.signal,
    });
    if (!res.ok) return null;
    const json = await res.json();
    return readLlmEntry(String(json.choices?.[0]?.message?.content ?? ""));
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function claudeParse(text: string, households: Household[], today: Date, keys: Keys): Promise<LlmEntry | null> {
  try {
    const [{ default: Anthropic }, { z }, { betaZodOutputFormat }] = await Promise.all([
      import("@anthropic-ai/sdk"),
      import("zod"),
      import("@anthropic-ai/sdk/helpers/beta/zod"),
    ]);
    const Schema = z.object({
      intent: z.enum(INTENTS),
      household: z.string().nullable(),
      date: z.string().nullable(),
      type: z.enum(TYPES).nullable(),
      tasks: z.array(z.string()),
      amount: z.number().nullable(),
      confidence: z.number(),
    });
    // The key belongs to the worker's own phone; this is a browser-only app with no backend.
    // Bounded: no retries, 12 s. Without an answer the rule-based result stands.
    const client = new Anthropic({ apiKey: keys.anthropic, dangerouslyAllowBrowser: true, timeout: LLM_TIMEOUT_MS, maxRetries: 0 });
    // If the model declines, the API retries on a fallback model in the same call.
    const response = await client.beta.messages.parse({
      model: keys.anthropicModel,
      max_tokens: 4096,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "medium", format: betaZodOutputFormat(Schema) },
      system: parseInstructions(households, today),
      messages: [{ role: "user", content: text }],
    });
    if (response.stop_reason === "refusal") return null;
    return response.parsed_output ?? null;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------------ Sarvam TTS (natural Indian voices)

/**
 * Fetch Sarvam's neural voice for one reply. Returns an audio URL, or null so the browser voice takes over.
 * Playback itself goes through speech.ts, so mute / replay / a newer turn stop it like the browser voice.
 * A sentence already said once is played from the phone (voicecache.ts), so it is paid for only once.
 * MP3 keeps each clip about a third the size of WAV, for the download and for that store.
 */
export async function sarvamAudio(text: string, lang: ScreenLang, keys: Keys, signal: AbortSignal): Promise<string | null> {
  if (!keys.sarvam) return null;
  const speaker = keys.sarvamSpeaker || SARVAM_VOICE[lang];
  const key = clipKey([keys.sarvamTtsModel, speaker, SARVAM_LANG[lang], TTS_PACE, "mp3"], text);
  const saved = await cachedClip(key);
  if (saved) return saved;
  const res = await fetch("https://api.sarvam.ai/text-to-speech", {
    method: "POST",
    headers: { "api-subscription-key": keys.sarvam, "Content-Type": "application/json" },
    body: JSON.stringify({
      text,
      language_code: SARVAM_LANG[lang],
      speaker,
      model: keys.sarvamTtsModel,
      pace: TTS_PACE,
      output_audio_codec: "mp3",
    }),
    signal,
  });
  if (!res.ok) return null;
  const json = await res.json();
  const b64: string | undefined = json.audios?.[0];
  if (!b64) return null;
  const url = `data:audio/mpeg;base64,${b64}`;
  void saveClip(key, url);
  return url;
}
