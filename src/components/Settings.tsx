import { useEffect, useState } from "react";
import type { EmployerLang, Household, Worker } from "../lib/types";
import { db, exportAll, getMeta, loadSampleMonth, resetAll, saveWorker, setMeta, uid } from "../lib/db";
import { DOMESTIC } from "../vocab/domestic";
import { speechSupported, voiceFor } from "../lib/speech";
import { getKeys } from "../lib/upgrades";

export function Settings({ worker, households, onWorker, current, onLanguage }: {
  worker: Worker; households: Household[]; onWorker: (w: Worker) => void; current: "en" | "hi" | "mr"; onLanguage: (c: "en" | "hi" | "mr") => void;
}) {
  const [msg, setMsg] = useState("");
  const [keys, setKeys] = useState({ sarvam: "", anthropic: "" });
  const [active, setActive] = useState({ sarvam: false, anthropic: false });
  useEffect(() => {
    getMeta<{ sarvam?: string; anthropic?: string }>("keys", {}).then((k) => setKeys({ sarvam: k.sarvam ?? "", anthropic: k.anthropic ?? "" }));
    getKeys().then((k) => setActive({ sarvam: !!k.sarvam, anthropic: !!k.anthropic }));
  }, []);


  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const download = async () => {
    const blob = new Blob([await exportAll()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mera-hisaab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  return (
    <div className="settings">
      <a href="#/" className="back">← Back</a>
      <h1>⚙️ Settings</h1>
      {msg && <div className="toast">{msg}</div>}

      <section className="card">
        <h2>🗣️ Language · भाषा</h2>
        <div className="row">
          <button className={`small-btn ${current === "en" ? "primary" : ""}`} onClick={() => onLanguage("en")}>English</button>
          <button className={`small-btn ${current === "hi" ? "primary" : ""}`} onClick={() => onLanguage("hi")}>हिंदी / Hinglish</button>
          <button className={`small-btn ${current === "mr" ? "primary" : ""}`} onClick={() => onLanguage("mr")}>मराठी</button>
        </div>
        <label className="field">
          Name (used in the employer summary)
          <input value={worker.name} placeholder="e.g. Sunita" onChange={(e) => { const w = { ...worker, name: e.target.value }; onWorker(w); void saveWorker(w); }} />
        </label>
        <p className="muted small">
          Speech recognition: {speechSupported() ? "✅ available" : "❌ not in this browser (use Chrome on Android)"} ·
          English voice: {voiceFor("en") ? `✅ ${voiceFor("en")!.name}` : "❌ none"} ·
          Hindi voice: {voiceFor("hi") ? `✅ ${voiceFor("hi")!.name}` : "❌ none (on-screen text + tones)"} ·
          Marathi voice: {voiceFor("mr") ? `✅ ${voiceFor("mr")!.name}` : "❌ none"}
        </p>
        <p className="muted small">Bengali, Tamil and others: supported by the speech engine, not yet tested.</p>
      </section>

      <section className="card">
        <div className="row spread">
          <h2>🏠 Households</h2>
          <button className="small-btn primary" onClick={() => void db.households.put({
            id: uid("h"), display_name: "New ji", aliases: ["new"], monthly_pay: 3000, agreed_tasks: ["jhaadu", "bartan"],
            allowed_leave_days: 2, working_days_per_month: 30, deduct_leave: false, employer_language: "hi", created_at: new Date().toISOString(),
          })}>＋ Add</button>
        </div>
        <p className="muted small">Tip: you can also add one by voice — “Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti”.</p>
        {households.map((h) => <HouseholdEditor key={h.id} h={h} />)}
      </section>

      <section className="card">
        <h2>🔑 Optional upgrades (keys stay on this phone)</h2>
        <p className="muted small">The app works fully without these. With a key, Sarvam speech-to-text replaces the browser recogniser and Claude parses sentences the rules are unsure about.</p>
        <label className="field">Sarvam API key {active.sarvam && "✅"}
          <input type="password" value={keys.sarvam} onChange={(e) => setKeys({ ...keys, sarvam: e.target.value })} autoComplete="off" />
        </label>
        <label className="field">Anthropic API key {active.anthropic && "✅"}
          <input type="password" value={keys.anthropic} onChange={(e) => setKeys({ ...keys, anthropic: e.target.value })} autoComplete="off" />
        </label>
        <button className="small-btn primary" onClick={async () => {
          const prev = await getMeta<Record<string, string>>("keys", {});
          await setMeta("keys", { ...prev, sarvam: keys.sarvam.trim(), anthropic: keys.anthropic.trim() });
          const k = await getKeys();
          setActive({ sarvam: !!k.sarvam, anthropic: !!k.anthropic });
          flash("Saved");
        }}>Save keys</button>
      </section>

      <section className="card">
        <h2>🧰 Data</h2>
        <div className="row wrap">
          <button className="small-btn" onClick={async () => flash(`Loaded ${await loadSampleMonth()} sample entries`)}>📅 Load a sample month</button>
          <button className="small-btn" onClick={() => void download()}>⬇️ Export (JSON)</button>
          <a className="small-btn" href="#/bench">🧪 Parser test bench</a>
          <button className="small-btn danger" onClick={async () => {
            if (!confirm("Delete ALL entries and households on this phone?")) return;
            await resetAll();
            location.hash = "#/";
            location.reload();
          }}>🗑️ Reset everything</button>
        </div>
      </section>
    </div>
  );
}

function HouseholdEditor({ h }: { h: Household }) {
  const [open, setOpen] = useState(false);
  const up = (patch: Partial<Household>) => void db.households.update(h.id, patch);
  return (
    <div className="hh-edit">
      <button className="entry-main" onClick={() => setOpen(!open)}>
        <b>{h.display_name}</b> · ₹{h.monthly_pay}/month · {h.agreed_tasks.map((t) => DOMESTIC.tasks.find((x) => x.id === t)?.icon).join("")}
        <span className="muted"> {open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="hh-fields">
          <label className="field">Name<input value={h.display_name} onChange={(e) => up({ display_name: e.target.value })} /></label>
          <label className="field">Spellings (comma separated, both scripts)
            <input value={h.aliases.join(", ")} onChange={(e) => up({ aliases: e.target.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) })} />
          </label>
          <label className="field">Monthly pay (₹)<input type="number" min={0} value={h.monthly_pay} onChange={(e) => up({ monthly_pay: Math.round(Number(e.target.value)) })} /></label>
          <label className="field">Allowed leave days<input type="number" min={0} value={h.allowed_leave_days} onChange={(e) => up({ allowed_leave_days: Number(e.target.value) })} /></label>
          <label className="field">Working days per month<input type="number" min={1} value={h.working_days_per_month} onChange={(e) => up({ working_days_per_month: Math.max(1, Number(e.target.value)) })} /></label>
          <label className="check"><input type="checkbox" checked={h.deduct_leave} onChange={(e) => up({ deduct_leave: e.target.checked })} /> Deduct extra leave from pay (off = show only)</label>
          <label className="field">Employer's language
            <select value={h.employer_language} onChange={(e) => up({ employer_language: e.target.value as EmployerLang })}>
              <option value="en">English</option><option value="hi">हिंदी</option><option value="mr">मराठी</option>
            </select>
          </label>
          <div className="task-picks">
            {DOMESTIC.tasks.map((tk) => (
              <label key={tk.id} className={`task-pick ${h.agreed_tasks.includes(tk.id) ? "on" : ""}`}>
                <input type="checkbox" checked={h.agreed_tasks.includes(tk.id)}
                  onChange={(e) => up({ agreed_tasks: e.target.checked ? [...h.agreed_tasks, tk.id] : h.agreed_tasks.filter((x) => x !== tk.id) })} />
                {tk.icon} {tk.label.roman}
              </label>
            ))}
          </div>
          <button className="small-btn danger" onClick={() => { if (confirm(`Remove ${h.display_name}? Entries stay in the export.`)) void db.households.delete(h.id); }}>Remove household</button>
        </div>
      )}
    </div>
  );
}
