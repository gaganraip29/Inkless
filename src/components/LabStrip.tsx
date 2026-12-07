// While test mode is on: a red bar at the top of the app, so whoever is speaking knows they are being
// recorded, plus (optionally) what the last turn was heard as, and the next line of the reading script.
import { getQuality } from "../lib/quality";
import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { getLab, labDb, onLabChange, scriptLine } from "../lib/lab";

export function LabStrip() {
  const [lab, setLabState] = useState(getLab());
  const [line, setLine] = useState(scriptLine());
  const [small, setSmall] = useState(false);
  useEffect(() => onLabChange(() => { setLabState(getLab()); setLine(scriptLine()); }), []);
  const last = useLiveQuery(() => (lab.enabled ? labDb.trials.orderBy("at").last() : undefined), [lab.enabled]);
  if (!lab.enabled) return null;
  const heard = last ? (last.heard ? `“${last.heard}”` : last.error ? `error: ${last.error}` : "nothing heard") : "";
  return (
    <div style={BAR} role="status" data-testid="lab-strip">
      <button style={DOT} onClick={() => setSmall(!small)} aria-label={small ? "Show test details" : "Hide test details"}>● TEST · {getQuality() === "best" ? "⚡ Best" : "💰 Low cost"}</button>
      {!small && (
        <>
          {lab.strip && last && <span style={TEXT}>{heard} · {last.engine}{last.outcome ? ` · ${last.outcome}` : ""}</span>}
          {line && <span style={{ ...TEXT, fontWeight: 700 }}>Say ({line.n}/{line.of}): {line.text}</span>}
          <a href="#/lab" style={LINK}>Lab</a>
        </>
      )}
    </div>
  );
}

const BAR: React.CSSProperties = {
  position: "fixed", top: 0, left: "50%", transform: "translateX(-50%)", zIndex: 9999, display: "flex", gap: 8, alignItems: "center",
  maxWidth: "96vw", padding: "3px 10px", borderRadius: "0 0 10px 10px", background: "rgba(179,38,30,.94)", color: "#fff",
  font: "12px/1.35 system-ui, sans-serif", boxShadow: "0 1px 4px rgba(0,0,0,.25)",
};
const DOT: React.CSSProperties = { background: "none", border: 0, color: "#fff", font: "inherit", fontWeight: 800, padding: 0, cursor: "pointer", whiteSpace: "nowrap" };
const TEXT: React.CSSProperties = { overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "60vw" };
const LINK: React.CSSProperties = { color: "#fff", textDecoration: "underline", whiteSpace: "nowrap" };
