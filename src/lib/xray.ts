// X-ray mode: shows, for each sentence, what the app heard, what the model proposed, every check (the name
// candidates with their scores, the three amount votes, the verbs that say which way the money went) and why it
// saved or asked. For mentors and testers; off by default. Kept in memory only (the last 20 sentences).
import { useEffect, useState } from "react";
import type { AgentAction } from "./agent";
import type { TurnCheck } from "./verify";
import type { ScreenLang } from "./types";

export interface XRayTurn {
  id: string;
  at: number;
  text: string;
  lang: ScreenLang;
  engine: string;
  sttMs?: number;
  /** The model's proposal, as it came back. */
  actions?: AgentAction[];
  agentMs?: number;
  /** Who answered: the model (checked), the app's rules (no model), or a command. */
  path?: "model" | "rules" | "command" | "answer";
  check?: TurnCheck;
  /** What happened, in order: "saved Ramesh ₹500 (no question needed)", "asked: amount", "undone"… */
  outcomes?: string[];
  hasAudio?: boolean;
  /** Her recording, kept in memory only while X-ray shows it. */
  audio?: Blob | null;
  utteranceId?: string;
}

const KEY = "mera-hisaab-xray";
let turns: XRayTurn[] = [];
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export function xrayOn(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function setXRay(on: boolean): void {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* private mode */ }
  emit();
}

export function logXRay(t: XRayTurn): void {
  turns = [t, ...turns.filter((x) => x.id !== t.id)].slice(0, 20);
  emit();
}
export function patchXRay(id: string | null | undefined, patch: Partial<XRayTurn>): void {
  if (!id) return;
  turns = turns.map((t) => (t.id === id ? { ...t, ...patch } : t));
  emit();
}
/** One more line of what happened for this sentence. */
export function noteXRay(id: string | null | undefined, line: string): void {
  if (!id) return;
  turns = turns.map((t) => (t.id === id ? { ...t, outcomes: [...(t.outcomes ?? []), line] } : t));
  emit();
}
export const xrayTurns = () => turns;

export function useXRay(): { on: boolean; turns: XRayTurn[] } {
  const [, tick] = useState(0);
  useEffect(() => { const f = () => tick((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  return { on: xrayOn(), turns };
}
