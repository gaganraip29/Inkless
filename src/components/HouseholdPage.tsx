import { useMemo, useState } from "react";
import type { EmployerLang, Entry, EntryType, Household, Worker } from "../lib/types";
import { computePayday } from "../lib/payday";
import { addDays, iso, monthKey, monthLabel } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { employerSummary, householdName, paydayPhrase, type Phrase } from "../lib/phrases";
import { getUi, t } from "../lib/i18n";
import { EntryRow } from "./EntryRow";
import { addEntries, db, deleteEntry, editEntry, restoreEntry, uid } from "../lib/db";
import { DOMESTIC } from "../vocab/domestic";

const APP_URL = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "https://gaganraip29.github.io/Inkless/";

export function HouseholdPage({ id, worker, households, entries, say }: {
  id: string; worker: Worker; households: Household[]; entries: Entry[]; say: (p: Phrase, kind?: "answer") => Promise<void>;
}) {
  const lang = worker.language;
  const h = households.find((x) => x.id === id);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [empLang, setEmpLang] = useState<EmployerLang | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [copied, setCopied] = useState(false);
  const mine = useMemo(
    () => entries.filter((e) => e.household_id === id).sort((a, b) => (a.date === b.date ? b.created_at.localeCompare(a.created_at) : b.date.localeCompare(a.date))),
    [entries, id],
  );
  if (!h) return <p className="card">Not found. <a href="#/">←</a></p>;

  const p = computePayday(h, entries, month);
  const el = empLang ?? h.employer_language;
  const summary = employerSummary(worker, h, p, el, APP_URL);
  const inMonth = mine.filter((e) => e.date.startsWith(month));

  const shift = (n: number) => {
    const [y, m] = month.split("-").map(Number);
    setMonth(monthKey(new Date(y, m - 1 + n, 1)));
  };

  const share = async () => {
    // FR-13: one tap opens the share sheet (or WhatsApp) with the summary in the employer's language.
    if (navigator.share) {
      try { await navigator.share({ text: summary }); return; } catch { /* cancelled -> fall back */ }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary); setCopied(true); setTimeout(() => setCopied(false), 1500); } catch { /* noop */ }
  };

  return (
    <div className="hh-page">
      <a href="#/" className="back">{t("back", lang)}</a>
      <h1>{getUi() === "en" ? h.display_name : householdName(h, lang, false)}</h1>

      <section className="card payday" data-testid="payday-card">
        <div className="month-nav">
          <button className="icon-btn" onClick={() => shift(-1)} aria-label="Previous month">◀</button>
          <strong>{monthLabel(month, getUi() === "en" || lang === "hi" ? "en" : "mr")}</strong>
          <button className="icon-btn" onClick={() => shift(1)} aria-label="Next month">▶</button>
        </div>
        <div className="pd-grid">
          <div><span>✅</span><b>{p.days_worked}</b><small>{t("days", lang)}</small></div>
          <div><span>🏖️</span><b>{p.leave_days}</b><small>{t("leave", lang)} ({p.allowed_leave})</small></div>
          <div><span>💸</span><b>{formatINR(p.advances)}</b><small>{t("advance", lang)}</small></div>
          <div><span>➕</span><b>{formatINR(p.extras)}</b><small>{t("extra", lang)}</small></div>
        </div>
        <div className="pd-math">
          {t("monthlyPay", lang)} {formatINR(p.monthly_pay)} − {formatINR(p.advances)} + {formatINR(p.extras)}
          {p.deduct_leave ? ` − ${formatINR(p.leave_deduction)} (${t("deduction", lang)}: ${p.excess_leave} × ${formatINR(p.per_day)})` : ""}
        </div>
        <div className="pd-owed" data-testid="owed">₹{formatINR(p.owed)}</div>
        {p.unconfirmed > 0 && <div className="muted">⏳ {p.unconfirmed} unconfirmed (not counted)</div>}
        <div className="muted small">{t("yourRecord", lang)}</div>
        <div className="row">
          <button className="big-btn" onClick={() => void say(paydayPhrase(h, p, lang), "answer")}>{t("hearTotal", lang)}</button>
        </div>
      </section>

      <section className="card share">
        <div className="row spread">
          <label>
            {t("employerLang", lang)}:{" "}
            <select value={el} onChange={(e) => setEmpLang(e.target.value as EmployerLang)} aria-label="Employer language">
              <option value="en">English</option>
              <option value="hi">हिंदी</option>
              <option value="mr">मराठी</option>
            </select>
          </label>
        </div>
        <pre className="summary" data-testid="summary">{summary}</pre>
        <div className="row">
          <button className="big-btn share-btn" onClick={() => void share()}>{t("share", lang)}</button>
          <button className="small-btn" onClick={() => void copy()}>{copied ? "✓" : "📋"}</button>
        </div>
      </section>

      <section className="card">
        <div className="row spread">
          <h2>📜 {t("history", lang)} ({inMonth.filter((e) => !e.deleted).length})</h2>
          <button className="small-btn" onClick={() => setAdding(!adding)}>＋</button>
        </div>
        {adding && <EntryForm households={households} initial={{ household_id: h.id, date: iso(new Date()), type: "work", tasks: h.agreed_tasks, amount: 0 }}
          onSave={async (v) => {
            await addEntries([{ id: uid(), ...v, raw_text: "(added by hand)", language: lang, confidence: 1, confirmed: true, created_at: new Date().toISOString(), source: "manual" }]);
            setAdding(false);
          }} onCancel={() => setAdding(false)} />}
        {inMonth.length === 0 && <p className="muted">{t("noEntries", lang)}</p>}
        {inMonth.map((e) => (
          <div key={e.id}>
            <EntryRow e={e} lang={lang} households={households}
              extra={
                <span className="entry-actions">
                  {!e.confirmed && !e.deleted && <button className="small-btn primary" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}>✓</button>}
                  {!e.deleted && <button className="small-btn" aria-label="Edit" onClick={() => setEditing(editing === e.id ? null : e.id)}>✏️</button>}
                  {!e.deleted ? (
                    <button className="small-btn" aria-label="Delete" onClick={() => void deleteEntry(e.id)}>🗑️</button>
                  ) : (
                    <button className="small-btn" aria-label="Restore" onClick={() => void restoreEntry(e.id)}>↩️</button>
                  )}
                </span>
              } />
            {editing === e.id && (
              <EntryForm households={households} initial={e} onCancel={() => setEditing(null)}
                onSave={async (v) => { await editEntry(e.id, v, "edited by hand"); setEditing(null); }} />
            )}
          </div>
        ))}
      </section>
      <p className="muted small">Older entries: use ◀ above. Daily dates: {iso(addDays(new Date(), -1))} = kal.</p>
      <HouseholdQuick h={h} />
    </div>
  );
}

type EntryFields = Pick<Entry, "household_id" | "date" | "type" | "tasks" | "amount">;

function EntryForm({ initial, households, onSave, onCancel }: {
  initial: EntryFields; households: Household[]; onSave: (v: EntryFields) => Promise<void>; onCancel: () => void;
}) {
  const [v, setV] = useState<EntryFields>({ household_id: initial.household_id, date: initial.date, type: initial.type, tasks: [...initial.tasks], amount: initial.amount });
  const money = v.type === "advance" || v.type === "extra";
  return (
    <form className="entry-form" onSubmit={(e) => { e.preventDefault(); void onSave({ ...v, amount: money ? Math.round(v.amount) : 0, tasks: v.type === "leave" ? [] : v.tasks }); }}>
      <select value={v.household_id} onChange={(e) => setV({ ...v, household_id: e.target.value })} aria-label="Household">
        {households.map((h) => <option key={h.id} value={h.id}>{h.display_name}</option>)}
      </select>
      <input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} aria-label="Date" />
      <select value={v.type} onChange={(e) => setV({ ...v, type: e.target.value as EntryType })} aria-label="Type">
        <option value="work">✅ work</option>
        <option value="leave">🏖️ leave</option>
        <option value="advance">💸 advance</option>
        <option value="extra">➕ extra</option>
      </select>
      {money && <input type="number" min={0} value={v.amount} onChange={(e) => setV({ ...v, amount: Number(e.target.value) })} aria-label="Amount" />}
      {v.type !== "leave" && (
        <div className="task-picks">
          {DOMESTIC.tasks.map((tk) => (
            <label key={tk.id} className={`task-pick ${v.tasks.includes(tk.id) ? "on" : ""}`}>
              <input type="checkbox" checked={v.tasks.includes(tk.id)}
                onChange={(e) => setV({ ...v, tasks: e.target.checked ? [...v.tasks, tk.id] : v.tasks.filter((x) => x !== tk.id) })} />
              {tk.icon} {tk.label.roman}
            </label>
          ))}
        </div>
      )}
      <div className="row">
        <button className="small-btn primary" type="submit">💾</button>
        <button className="small-btn" type="button" onClick={onCancel}>✗</button>
      </div>
    </form>
  );
}

function HouseholdQuick({ h }: { h: Household }) {
  return (
    <p className="muted small">
      {h.monthly_pay ? `₹${formatINR(h.monthly_pay)}/month · ` : ""}{h.allowed_leave_days} leave allowed · {h.working_days_per_month} working days ·
      leave {h.deduct_leave ? "deducted" : "shown, not deducted"} · <a href="#/settings">edit</a>
      {" "}· <button className="linklike" onClick={() => void db.households.update(h.id, { deduct_leave: !h.deduct_leave })}>toggle deduction</button>
    </p>
  );
}
