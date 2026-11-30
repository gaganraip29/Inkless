// plan.md Phase 5 — the microphone: the one icon on screen, and the product.
// Idle · Listening (scales to 1.06, three rings that swell with speech activity) · Thinking (rotating arc)
// · Speaking (breathing glow; tap to stop) · Error/offline (neutral grey, with a note in words below).
import { useEffect, useRef, useState } from "react";
import { tr } from "../lib/i18n";
import type { Phase } from "../useConversation";

export type MicState = Phase | "error";

const LABEL: Record<MicState, { en: string; hi: string; mr: string }> = {
  idle: { en: "Speak", hi: "Boliye", mr: "बोला" },
  listening: { en: "Listening", hi: "Sun rahi hoon", mr: "ऐकते आहे" },
  thinking: { en: "Thinking", hi: "Samajh rahi hoon", mr: "समजून घेते" },
  speaking: { en: "Speaking", hi: "Bol rahi hoon", mr: "बोलते आहे" },
  error: { en: "Speak", hi: "Boliye", mr: "बोला" },
};
const NAME: Record<MicState, { en: string; hi: string; mr: string }> = {
  idle: { en: "Start speaking", hi: "Bolna shuru karein", mr: "बोलायला सुरू करा" },
  listening: { en: "Stop listening", hi: "Sunna band karein", mr: "ऐकणे थांबवा" },
  thinking: { en: "Thinking, please wait", hi: "Samajh rahi hoon, rukiye", mr: "समजून घेते, थांबा" },
  speaking: { en: "Stop speaking and listen", hi: "Bolna rokein aur sunein", mr: "बोलणे थांबवा आणि ऐका" },
  error: { en: "Start speaking", hi: "Bolna shuru karein", mr: "बोलायला सुरू करा" },
};
export const micLabel = (s: MicState) => tr(LABEL[s]);

export function MicGlyph() {
  return (
    <svg className="v4-glyph" viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      <rect x="9" y="2.5" width="6" height="11.5" rx="3" />
      <path d="M5.5 10.5a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17v4" />
    </svg>
  );
}

/** Speech activity: each new partial transcript swells the rings, then they settle. */
function useActivity(signal: string, on: boolean): number {
  const [level, setLevel] = useState(0.35);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  useEffect(() => {
    if (!on) { setLevel(0.35); return; }
    if (signal) setLevel(1);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLevel(0.45), 320);
    return () => clearTimeout(timer.current);
  }, [signal, on]);
  return level;
}

export function Mic({ state, onTap, onLongPress, activity = "" }: { state: MicState; onTap: () => void; onLongPress?: () => void; activity?: string }) {
  const level = useActivity(activity, state === "listening");
  const press = useRef<{ t: ReturnType<typeof setTimeout> | null; long: boolean }>({ t: null, long: false });
  const down = () => {
    press.current.long = false;
    if (!onLongPress) return;
    press.current.t = setTimeout(() => { press.current.long = true; onLongPress(); }, 550);
  };
  const up = () => { if (press.current.t) clearTimeout(press.current.t); press.current.t = null; };
  return (
    <button type="button" className={`v4-mic is-${state}`} data-testid="mic" data-state={state} aria-label={tr(NAME[state])}
      aria-describedby="v4-mic-hint" style={{ ["--level" as string]: level }}
      onPointerDown={down} onPointerUp={up} onPointerLeave={up} onPointerCancel={up}
      onContextMenu={(e) => e.preventDefault()}
      onClick={() => { if (press.current.long) { press.current.long = false; return; } onTap(); }}>
      <span className="v4-ring r1" aria-hidden="true" />
      <span className="v4-ring r2" aria-hidden="true" />
      <span className="v4-ring r3" aria-hidden="true" />
      <svg className="v4-arc" viewBox="0 0 100 100" aria-hidden="true" focusable="false"><circle cx="50" cy="50" r="48" /></svg>
      <MicGlyph />
      <span id="v4-mic-hint" className="sr-only">{tr({ en: "Press and hold to type instead.", hi: "Likhne ke liye dabaakar rakhiye.", mr: "लिहायला दाबून ठेवा." })}</span>
    </button>
  );
}
