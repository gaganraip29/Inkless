import { useMemo, useState } from "react";
import type { Household } from "../lib/types";
import { evaluateAll } from "../lib/evaluate";
import { parseUtterance } from "../lib/parser";
import { demoHouseholds } from "../lib/seed";
import { TEST_TODAY } from "../lib/testset";
import { readBack } from "../lib/phrases";

// A public, no-setup page that runs the PRD's 30-sentence test set live in the browser
// and lets anyone type a sentence to see exactly what the keyless parser extracts.
export function TestBench({ households }: { households: Household[] }) {
  const H = useMemo(() => demoHouseholds(), []);
  const { results, passed, total } = useMemo(() => evaluateAll(H), [H]);
  const [text, setText] = useState("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila");
  const live = useMemo(() => parseUtterance(text, { households: households.length ? households : H, today: new Date() }), [text, households, H]);
  const rb = live.draft && live.draft.household_id && live.draft.type ? readBack(live.draft, households.length ? households : H, "hi", new Date()) : null;

  return (
    <div className="app bench">
      <header className="topbar">
        <a href="#/" className="brand"><span className="logo">📒</span><span><strong>Mera Hisaab</strong><small>Parser test bench</small></span></a>
      </header>
      <main>
        <section className="card">
          <h1 data-testid="bench-score">🧪 {passed} / {total} sentences parsed correctly</h1>
          <p className="muted">PRD target for the demo: 25 of 30 (83%). Keyless rule-based parser, no network, no API keys. Reference date: {TEST_TODAY.toDateString()}.</p>
        </section>

        <section className="card">
          <h2>Try a sentence</h2>
          <input className="wide" value={text} onChange={(e) => setText(e.target.value)} aria-label="Sentence to parse" data-testid="bench-input" />
          {rb && <p className="readback">🔊 {rb.display}</p>}
          <pre className="json" data-testid="bench-json">{JSON.stringify(live, null, 2)}</pre>
        </section>

        <section className="card">
          <table className="bench-table">
            <thead><tr><th></th><th>Lang</th><th>Sentence</th><th>Result</th></tr></thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i} className={r.pass ? "pass" : "fail"}>
                  <td>{r.pass ? "✅" : "❌"}</td>
                  <td>{r.tc.lang}</td>
                  <td>{r.tc.say}</td>
                  <td className="small">
                    {r.got.intent}
                    {r.got.draft ? ` · ${r.got.draft.household_id ?? "?"} · ${r.got.draft.type ?? "?"}${r.got.draft.amount != null ? ` · ₹${r.got.draft.amount}` : ""}${r.got.draft.tasks.length ? ` · [${r.got.draft.tasks.join(", ")}]` : ""} · ${r.got.draft.date}` : ""}
                    {r.got.intent === "total" ? ` · ${r.got.household_id ?? "all"} · ${r.got.month}` : ""}
                    {r.why.length ? <div className="why">{r.why.join("; ")}</div> : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      </main>
    </div>
  );
}
