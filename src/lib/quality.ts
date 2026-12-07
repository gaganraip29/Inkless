// Two ways to run the cloud upgrades (only when a Sarvam key is saved; without one nothing changes):
//
//  best     - for real use and for showing the app: Sarvam realtime speech-to-text (words appear while she
//             speaks, the answer comes ~1.5 s sooner), Sarvam's natural voice, and Sarvam's language model
//             double-checks any sentence that is not crystal clear (side talk, long or mixed sentences).
//  lowcost  - for testing: the recording is sent once after she stops (silence cut), the phone's own free
//             voice speaks the replies, and the language model only runs when the rules cannot read a sentence.
//
// Approximate Sarvam cost per diary entry (sentence + "haan", Dec 2026 prices): best ~₹0.10, lowcost ~₹0.05.
export type Quality = "best" | "lowcost";
const KEY = "mh-quality";

export const QUALITY_DEFAULT: Quality = "best";

export interface QualityPlan {
  /** Speech-to-text with a Sarvam key: realtime stream, or one upload after she stops. */
  stt: "realtime" | "upload";
  /** Replies in Sarvam's voice (paid, cached on the phone) or the phone's own voice (free). */
  cloudVoice: boolean;
  /** When the language model is asked: only when the rules are unsure, or also to check unclear sentences. */
  llm: "unsure" | "check";
  /** How long a pause ends her sentence (ms). */
  endMs: number;
}

export const PLANS: Record<Quality, QualityPlan> = {
  best: { stt: "realtime", cloudVoice: true, llm: "check", endMs: 700 },
  lowcost: { stt: "upload", cloudVoice: false, llm: "unsure", endMs: 2000 },
};

const listeners = new Set<(q: Quality) => void>();

export function getQuality(): Quality {
  try {
    const v = localStorage.getItem(KEY);
    if (v === "best" || v === "lowcost") return v;
  } catch { /* storage blocked */ }
  return QUALITY_DEFAULT;
}

export function setQuality(q: Quality): void {
  try { localStorage.setItem(KEY, q); } catch { /* storage blocked: this session only */ }
  listeners.forEach((fn) => fn(q));
}

export function onQualityChange(fn: (q: Quality) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

export function plan(q: Quality = getQuality()): QualityPlan {
  return PLANS[q];
}

/**
 * Best mode: should the language model check what the rules made of this sentence? Yes when the rules
 * are not sure, when it is long (other people talking, a story around the fact) or when it names
 * several households or amounts (two things said at once, or someone else's words mixed in).
 */
export function needsCheck(text: string, confidence: number, households: number, amounts: number): boolean {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  return confidence < 0.9 || words > 12 || households > 1 || amounts > 1;
}
