// X-ray mode (More > X-ray, or say "x-ray chalu"): under the conversation, how each sentence was understood and
// checked. What was heard, what the model proposed, the name candidates with their scores, the three amount votes,
// the verbs that say which way the money went, and why the app saved at once, asked one thing, or read it back.
// For mentors and testers: it shows the app's own logic, not the model's guesses.
import { useState } from "react";
import { setXRay, useXRay, type XRayTurn } from "../lib/xray";
import type { StepCheck } from "../lib/verify";
import type { AgentAction } from "../lib/agent";
import { tr } from "../lib/i18n";
import { Icon } from "./icons";

const rs = (n: number | null | undefined) => (n == null ? "—" : `₹${n.toLocaleString("en-IN")}`);

function actionLine(a: AgentAction): string {
  const words = "said" in a && a.said ? ` · her words: ${[a.said.amount && `"${a.said.amount}"`, a.said.name && `"${a.said.name}"`].filter(Boolean).join(", ")}` : "";
  switch (a.tool) {
    case "credit_given": case "money_received": case "i_owe": case "i_paid": return `${a.tool}(${a.party ?? "?"}, ${rs(a.amount)})${words}`;
    case "job_done": return `job_done(${a.party ?? "?"}, price ${rs(a.price)}, got ${rs(a.received)})${words}`;
    case "work_day": return `work_day(${a.party ?? "?"}${a.leave ? ", leave" : ""})${words}`;
    case "add_person": return `add_person(${a.name ?? "?"})`;
    case "ask_money": return `ask_money(${a.party ?? "everyone"}, ${a.about})`;
    case "answer": return `answer: "${a.english.slice(0, 80)}"`;
    case "open_page": return `open_page(${a.page}${a.party ? `, ${a.party}` : ""})`;
    case "app_task": return `app_task(${a.task}${a.name ? `, ${a.name}` : ""}${a.lang ? `, ${a.lang}` : ""})`;
    case "nothing_to_do": return `nothing_to_do(${a.why})`;
    default: return a.tool;
  }
}

function Step({ c }: { c: StepCheck }) {
  const badge = c.decision === "commit" ? "SAVE" : c.decision === "ask" ? (c.ask ? `ASK ${c.ask.part.replace("_", " ")}` : "READ BACK") : "PASS";
  return (
    <div className={`xr-step xr-${c.decision}`}>
      <p className="xr-step-head"><span className="xr-badge">{badge}</span><code>{c.tool}</code>{c.clause && c.clause.length < 120 && <span className="xr-clause">“{c.clause}”</span>}</p>
      {c.person && (
        <div className="xr-row"><span className="xr-k">Who</span>
          <span>“{c.person.heard || "—"}” → <b>{c.person.decision}</b>{c.person.best ? ` ${c.person.best.name}` : ""}
            {c.person.candidates.length > 0 && <span className="xr-cands">{c.person.candidates.slice(0, 3).map((x) => <span key={x.id} className="xr-cand">{x.name} {x.score.toFixed(2)} <small>{x.why}</small></span>)}</span>}
          </span></div>
      )}
      {c.amount && (
        <div className="xr-row"><span className="xr-k">Amount</span>
          <span>model {rs(c.amount.model)} · her words {c.amount.wordsSaid ? `“${c.amount.wordsSaid}” = ${rs(c.amount.words)}` : "—"} · her sentence {rs(c.amount.rules)} ({c.amount.how})
            {" → "}<b>{c.amount.use != null ? `use ${rs(c.amount.use)}` : "ask"}</b>{c.amount.soundAlike ? ` · sounds like ${rs(c.amount.soundAlike.alt)} ("${c.amount.soundAlike.altWord}")` : ""}</span></div>
      )}
      {c.direction && (
        <div className="xr-row"><span className="xr-k">Way</span>
          <span>{c.direction.verbs.length ? `“${c.direction.verbs.join(" ")}”` : "no verb"} → {c.direction.heard ?? "?"} · fits {c.direction.expected.join(" / ") || "—"} {c.direction.agree === true ? "✓" : c.direction.agree === false ? "✗" : "?"}</span></div>
      )}
      {c.risks.length > 0 && <div className="xr-row"><span className="xr-k">Risk</span><span>{c.risks.join(" · ")}</span></div>}
      <p className="xr-why">{c.why}</p>
    </div>
  );
}

function Turn({ t, open }: { t: XRayTurn; open: boolean }) {
  const [more, setMore] = useState(open);
  const play = () => { if (!t.audio) return; const u = URL.createObjectURL(t.audio); const a = new Audio(u); a.onended = () => URL.revokeObjectURL(u); void a.play().catch(() => URL.revokeObjectURL(u)); };
  return (
    <li className="xr-turn">
      <button className="xr-turn-head" onClick={() => setMore(!more)} aria-expanded={more}>
        <span className="xr-said">“{t.text}”</span>
        <span className="xr-meta">{t.lang} · {t.engine}{t.sttMs ? ` · heard ${t.sttMs} ms` : ""}{t.agentMs ? ` · model ${t.agentMs} ms` : ""} · {t.path ?? "rules"}</span>
      </button>
      {more && (
        <div className="xr-body">
          {t.audio && <button className="v4-link" onClick={play} data-testid="xray-play"><Icon name="waveform" size={18} />Her recording</button>}
          {t.actions && t.actions.length > 0 && (
            <div className="xr-block"><p className="xr-k">Model proposed</p>
              <ol className="xr-actions">{t.actions.map((a, i) => <li key={i}><code>{actionLine(a)}</code></li>)}</ol></div>
          )}
          {t.check && <div className="xr-block"><p className="xr-k">Checks · {t.check.decision.toUpperCase()}</p>{t.check.steps.filter((c) => c.decision !== "pass").map((c) => <Step key={c.index} c={c} />)}<p className="xr-why">{t.check.why}</p></div>}
          {!t.actions && <p className="xr-why">No model this turn: the app's own rules{t.path === "command" ? " (a voice command)" : ""}.</p>}
          {t.outcomes && t.outcomes.length > 0 && <div className="xr-block"><p className="xr-k">What happened</p><ul className="xr-out">{t.outcomes.map((o, i) => <li key={i}>{o}</li>)}</ul></div>}
        </div>
      )}
    </li>
  );
}

/** The X-ray panel on Today (only while X-ray is on). */
export function XRayPanel() {
  const { on, turns } = useXRay();
  const [all, setAll] = useState(false);
  // Nothing said yet: no empty box on Today (the switch in More shows it is on).
  if (!on || turns.length === 0) return null;
  const shown = all ? turns : turns.slice(0, 1);
  return (
    <section className="xr" aria-label="X-ray" data-testid="xray" data-keep-icon>
      <div className="xr-top">
        <span className="xr-title"><strong><Icon name="search" size={18} /> X-ray</strong>
          <span className="xr-fine">{tr({ en: "How each sentence was checked", hi: "Har vakya kaise jaancha gaya", mr: "प्रत्येक वाक्य कसे तपासले", kn: "ಪ್ರತಿ ವಾಕ್ಯ ಹೇಗೆ ಪರಿಶೀಲಿಸಲಾಯಿತು", ta: "ஒவ்வொரு வாக்கியமும் எப்படிச் சரிபார்க்கப்பட்டது", te: "ప్రతి వాక్యం ఎలా తనిఖీ చేశాను" })}</span></span>
        <button className="v4-text-btn" onClick={() => setXRay(false)} data-testid="xray-off">{tr({ en: "Turn off", hi: "Band karo", mr: "बंद करा", kn: "ಆಫ್", ta: "அணை", te: "ఆఫ్" })}</button>
      </div>
      <ol className="xr-list">{shown.map((t, i) => <Turn key={t.id} t={t} open={i === 0} />)}</ol>
      {turns.length > 1 && <button className="v4-link" onClick={() => setAll(!all)}>{all ? "Only the last sentence" : `All ${turns.length} sentences`}</button>}
    </section>
  );
}
