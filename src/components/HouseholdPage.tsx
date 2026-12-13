import { useState } from "react";
import { homeLang, LANG_NAME_NATIVE, SCREEN_LANGS } from "../lib/langs";
import { useLiveQuery } from "dexie-react-hooks";
import type { EmployerLang, Entry, EntryType, Household, SalaryPayment, Worker } from "../lib/types";
import { FROM_START } from "../lib/types";
import { computePayday, termsFor } from "../lib/payday";
import { iso, monthKey, monthLabel } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { employerSummary, householdLabel, paydayPhrase, taskLabelUi, type PhraseFn } from "../lib/phrases";
import { getUi, t } from "../lib/i18n";
import { EntryRow } from "./EntryRow";
import {
  addEntries, addPayment, deleteEntry, deletePayment, editEntry, editPayment, householdMonthEntries, householdMonthPayments,
  restoreEntry, restorePayment, setHouseholdTerms, uid,
} from "../lib/db";
import { DOMESTIC } from "../vocab/domestic";
import type { PlayOutcome } from "../lib/speech";
import { TYPE_ICON } from "./DraftCard";

export const APP_URL = typeof window !== "undefined" ? window.location.origin + window.location.pathname : "https://gaganraip29.github.io/Inkless/";

export function shiftMonth(month: string, n: number): string {
  const [y, m] = month.split("-").map(Number);
  return monthKey(new Date(y, m - 1 + n, 1));
}

export function HouseholdPage({ id, worker, households, say }: {
  id: string; worker: Worker; households: Household[]; say: (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome>;
}) {
  const lang = homeLang(worker.language);
  const ui = getUi();
  const h = households.find((x) => x.id === id);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [empLang, setEmpLang] = useState<EmployerLang | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [paying, setPaying] = useState(false);
  const [terms, setTerms] = useState(false);
  const [flash, setFlash] = useState("");
  // This household + this month only, through the [household_id+date] and [household_id+pay_month] indexes.
  const inMonth = useLiveQuery(() => householdMonthEntries(id, month), [id, month], []);
  const payments = useLiveQuery(() => householdMonthPayments(id, month), [id, month], []);
  if (!h) return <p className="card">{t("notFound")} <a href="#/">{t("back")}</a></p>;

  const p = computePayday(h, inMonth, month, payments);
  const tm = termsFor(h, month);
  const el = empLang ?? h.employer_language;
  const summary = employerSummary(worker, h, p, el, APP_URL);
  const sorted = [...inMonth].sort((a, b) => (a.date === b.date ? b.created_at.localeCompare(a.created_at) : b.date.localeCompare(a.date)));
  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2500); };

  const share = async () => {
    // FR-13: one tap opens the share sheet (or WhatsApp) with the summary in the employer's language.
    if (navigator.share) {
      try {
        await navigator.share({ text: summary });
      } catch (err) {
        // Cancelling the share sheet keeps her on the summary; it must not jump to WhatsApp.
        if ((err as { name?: string })?.name === "AbortError") note(t("shareCancelled"));
        else window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
  };
  const copy = async () => {
    try { await navigator.clipboard.writeText(summary); note(t("copied")); } catch { /* noop */ }
  };

  const balanceLabel = p.excess > 0 ? t("paidExtra") : p.pending === 0 && p.received > 0 ? t("fullyPaid") : t("stillToGet");
  const balanceValue = p.excess > 0 ? p.excess : p.pending;

  return (
    <div className="hh-page">

      <h1>{householdLabel(h, ui)} {h.demo && <span className="tag">{t("demo")}</span>}</h1>
      {flash && <div className="toast" role="status">{flash}</div>}

      <section className="card payday" data-testid="payday-card">
        <div className="month-nav">
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, -1))} aria-label="◀">◀</button>
          <strong data-testid="month">{monthLabel(month, ui)}</strong>
          <button className="icon-btn" onClick={() => setMonth(shiftMonth(month, 1))} aria-label="▶">▶</button>
        </div>
        <div className="money3">
          <div className="m-due"><small>{t("dueThisMonth")}</small><b data-testid="owed">₹{formatINR(p.due)}</b></div>
          <div className="m-rec"><small>{t("received")}</small><b data-testid="received">₹{formatINR(p.received)}</b></div>
          <div className={`m-bal ${p.excess > 0 ? "excess" : p.pending === 0 && p.received > 0 ? "settled" : ""}`}>
            <small>{balanceLabel}</small><b data-testid="balance">₹{formatINR(balanceValue)}</b>
          </div>
        </div>
        {p.unconfirmed > 0 && <div className="muted small">⏳ {p.unconfirmed} {t("notCounted")}</div>}
        <div className="row wrap">
          <button className="big-btn" onClick={() => setPaying(!paying)} data-testid="add-payment" aria-expanded={paying}>{t("addPayment")}</button>
          <button className="big-btn secondary" onClick={() => void say((x) => paydayPhrase(h, p, x), "answer")} data-testid="hear-total">{t("hearTotal")}</button>
        </div>
        {paying && <PaymentForm month={month} suggest={p.pending} onCancel={() => setPaying(false)}
          onSave={async (v) => { await addPayment({ household_id: h.id, ...v }); setPaying(false); note(t("saved")); }} />}

        <h3 className="sub">💰 {t("payments")}</h3>
        {payments.length === 0 && <p className="muted small">{t("noPayments")}</p>}
        {payments.map((pm) => <PaymentRow key={pm.id} pm={pm} />)}
        <p className="muted small">{t("paymentNotAdvance")}</p>
      </section>

      <section className="card">
        <details>
          <summary><b>🧮 {t("howCalculated")}</b></summary>
          <div className="pd-grid">
            <div><span>✅</span><b>{p.days_worked}</b><small>{t("days")}</small></div>
            <div><span>🏖️</span><b>{p.leave_days}</b><small>{t("leave")} ({p.allowed_leave} {t("leaveAllowed")})</small></div>
            <div><span>💸</span><b>{formatINR(p.advances)}</b><small>{t("advance")}</small></div>
            <div><span>➕</span><b>{formatINR(p.extras)}</b><small>{t("extra")}</small></div>
          </div>
          <div className="pd-math" data-testid="formula">
            {t("monthlyPay")} ₹{formatINR(p.monthly_pay)} − {t("advance")} ₹{formatINR(p.advances)} + {t("extra")} ₹{formatINR(p.extras)}
            {p.deduct_leave ? ` − ${t("leaveDeduction")} ₹${formatINR(p.leave_deduction)} (${p.excess_leave} × ₹${formatINR(p.per_day)})` : ""}
            {" "}= <b>₹{formatINR(p.due)}</b>
            {p.received > 0 && <> · − {t("received")} ₹{formatINR(p.received)} = <b>₹{formatINR(p.balance)}</b></>}
          </div>
        </details>
        <div className="terms-line" data-testid="terms-line">
          📄 {t("payTerms")}: ₹{formatINR(tm.monthly_pay)}{t("perMonth")} · {tm.allowed_leave_days} {t("leave").toLowerCase()} {t("leaveAllowed")} · {tm.deduct_leave ? t("leaveDeducted") : t("leaveShown")}
          {" "}({tm.from_month === FROM_START ? t("fromStart") : `${t("from")} ${monthLabel(tm.from_month, ui)}`})
        </div>
        <button className="small-btn" onClick={() => setTerms(!terms)} data-testid="change-terms" aria-expanded={terms}>✏️ {t("changeTerms")}</button>
        {terms && <TermsForm h={h} month={month} onDone={() => { setTerms(false); note(t("saved")); }} onCancel={() => setTerms(false)} />}
        <p className="muted small">{t("yourRecord")}</p>
      </section>

      <section className="card share">
        <h2>📤 {t("employerSummary")}</h2>
        <label className="field">{t("employerLang")}
          <select value={el} onChange={(e) => setEmpLang(e.target.value as EmployerLang)}>
            {SCREEN_LANGS.map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
          </select>
        </label>
        <pre className="summary" data-testid="summary">{summary}</pre>
        <div className="row">
          <button className="big-btn share-btn" onClick={() => void share()} data-testid="share">{t("share")}</button>
          <button className="small-btn" onClick={() => void copy()}>{t("copy")}</button>
        </div>
      </section>

      <section className="card">
        <div className="row spread">
          <h2>📜 {t("history")} ({inMonth.filter((e) => !e.deleted).length})</h2>
          <button className="small-btn" onClick={() => setAdding(!adding)} data-testid="add-entry">{t("addEntry")}</button>
        </div>
        {adding && <EntryForm households={households} initial={{ household_id: h.id, date: monthKey(new Date()) === month ? iso(new Date()) : `${month}-01`, type: "work", tasks: h.agreed_tasks, amount: 0 }}
          onSave={async (v) => {
            await addEntries([{ id: uid(), ...v, raw_text: "(added by hand)", language: lang, confidence: 1, confirmed: true, created_at: new Date().toISOString(), source: "manual" }]);
            setAdding(false);
            note(t("savedOk"));
          }} onCancel={() => setAdding(false)} />}
        {sorted.length === 0 && <p className="muted">{t("noEntries")}</p>}
        {sorted.map((e) => (
          <div key={e.id}>
            <EntryRow e={e} households={households}
              extra={
                <span className="entry-actions">
                  {!e.confirmed && !e.deleted && <button className="small-btn primary" aria-label={t("confirm")} onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}>✓</button>}
                  {!e.deleted && <button className="small-btn" aria-label={t("edit")} onClick={() => setEditing(editing === e.id ? null : e.id)}>✏️</button>}
                  {!e.deleted ? (
                    <button className="small-btn" aria-label={t("delete")} onClick={() => void deleteEntry(e.id)}>🗑️</button>
                  ) : (
                    <button className="small-btn" aria-label={t("restore")} onClick={() => void restoreEntry(e.id)}>↩️</button>
                  )}
                </span>
              } />
            {editing === e.id && (
              <EntryForm households={households} initial={e} onCancel={() => setEditing(null)}
                onSave={async (v) => { await editEntry(e.id, v, "edited by hand"); setEditing(null); }} />
            )}
          </div>
        ))}
        <p className="muted small">{t("olderMonths")}</p>
      </section>
    </div>
  );
}

export function PaymentForm({ month, suggest, onSave, onCancel, initial }: {
  month: string; suggest: number; initial?: SalaryPayment;
  onSave: (v: { amount: number; pay_month: string; date: string; note: string }) => Promise<void>; onCancel: () => void;
}) {
  const [amount, setAmount] = useState(String(initial?.amount ?? (suggest > 0 ? suggest : "")));
  const [payMonth, setPayMonth] = useState(initial?.pay_month ?? month);
  const [date, setDate] = useState(initial?.date ?? iso(new Date()));
  const [noteText, setNote] = useState(initial?.note ?? "");
  const [busy, setBusy] = useState(false);
  const n = Math.round(Number(amount));
  return (
    <form className="entry-form" data-testid="payment-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!(n > 0) || busy) return;
      setBusy(true);
      try { await onSave({ amount: n, pay_month: payMonth, date, note: noteText.trim() }); } finally { setBusy(false); }
    }}>
      <label className="field">{t("amountFor")}
        <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="payment-amount" autoFocus />
      </label>
      <label className="field">{t("paymentFor")}
        <input type="month" value={payMonth} onChange={(e) => e.target.value && setPayMonth(e.target.value)} />
      </label>
      <label className="field">{t("receivedOn")}
        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      </label>
      <label className="field">{t("note")}
        <input value={noteText} onChange={(e) => setNote(e.target.value)} />
      </label>
      <div className="row">
        <button className="small-btn primary" type="submit" disabled={!(n > 0) || busy} data-testid="payment-save">{t("save")}</button>
        <button className="small-btn" type="button" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}

function PaymentRow({ pm }: { pm: SalaryPayment }) {
  const [edit, setEdit] = useState(false);
  const [open, setOpen] = useState(false);
  return (
    <div className={`entry ${pm.deleted ? "deleted" : ""}`} data-testid="payment-row">
      <button className="entry-main" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="entry-icon" aria-hidden>💰</span>
        <span className="entry-date">{pm.date.slice(8)}/{Number(pm.date.slice(5, 7))}</span>
        <span className="entry-what">{t("received")}{pm.note ? ` · ${pm.note}` : ""}</span>
        <span className="entry-amt">₹{formatINR(pm.amount)}</span>
      </button>
      <span className="entry-actions">
        {!pm.deleted && <button className="small-btn" aria-label={t("edit")} onClick={() => setEdit(!edit)}>✏️</button>}
        {!pm.deleted
          ? <button className="small-btn" aria-label={t("delete")} onClick={() => void deletePayment(pm.id)}>🗑️</button>
          : <button className="small-btn" aria-label={t("restore")} onClick={() => void restorePayment(pm.id)}>↩️</button>}
      </span>
      {open && pm.history?.length ? (
        <ul className="history entry-detail">
          {pm.history.map((v, i) => <li key={i}>✏️ {new Date(v.at).toLocaleString()}: {v.note} (was ₹{v.amount}, {v.date})</li>)}
        </ul>
      ) : null}
      {edit && (
        <div className="full">
          <PaymentForm month={pm.pay_month} suggest={pm.amount} initial={pm} onCancel={() => setEdit(false)}
            onSave={async (v) => { await editPayment(pm.id, v, "edited by hand"); setEdit(false); }} />
        </div>
      )}
    </div>
  );
}

/** Change pay / leave terms from a chosen month. Earlier months keep their terms and totals. */
export function TermsForm({ h, month, onDone, onCancel }: { h: Household; month: string; onDone: () => void; onCancel: () => void }) {
  const cur = termsFor(h, month);
  const thisMonth = monthKey(new Date());
  const [from, setFrom] = useState(month > thisMonth ? month : shiftMonth(thisMonth, 1));
  const [pay, setPay] = useState(String(cur.monthly_pay));
  const [leave, setLeave] = useState(String(cur.allowed_leave_days));
  const [days, setDays] = useState(String(cur.working_days_per_month));
  const [deduct, setDeduct] = useState(cur.deduct_leave);
  const ui = getUi();
  return (
    <form className="entry-form" data-testid="terms-form" onSubmit={async (e) => {
      e.preventDefault();
      await setHouseholdTerms(h.id, {
        monthly_pay: Math.max(0, Math.round(Number(pay) || 0)), allowed_leave_days: Math.max(0, Math.round(Number(leave) || 0)),
        working_days_per_month: Math.max(1, Math.round(Number(days) || 30)), deduct_leave: deduct,
      }, from);
      onDone();
    }}>
      <label className="field"><b>{t("appliesFrom")}</b>
        <input type="month" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} data-testid="terms-from" />
        <small className="muted">{monthLabel(from, ui)} → · {t("termsKeepPast")}</small>
      </label>
      <label className="field">{t("monthlyPay")}<input type="number" inputMode="numeric" min={0} value={pay} onChange={(e) => setPay(e.target.value)} data-testid="terms-pay" /></label>
      <label className="field">{t("allowedLeave")}<input type="number" inputMode="numeric" min={0} value={leave} onChange={(e) => setLeave(e.target.value)} /></label>
      <label className="field">{t("workingDays")}<input type="number" inputMode="numeric" min={1} value={days} onChange={(e) => setDays(e.target.value)} /></label>
      <label className="check"><input type="checkbox" checked={deduct} onChange={(e) => setDeduct(e.target.checked)} /> {t("deductLeave")}</label>
      <div className="row">
        <button className="small-btn primary" type="submit" data-testid="terms-save">{t("save")}</button>
        <button className="small-btn" type="button" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}

type EntryFields = Pick<Entry, "household_id" | "date" | "type" | "tasks" | "amount">;

export function EntryForm({ initial, households, onSave, onCancel }: {
  initial: EntryFields; households: Household[]; onSave: (v: EntryFields) => Promise<void>; onCancel: () => void;
}) {
  const [v, setV] = useState<EntryFields>({ household_id: initial.household_id, date: initial.date, type: initial.type, tasks: [...initial.tasks], amount: initial.amount });
  const [busy, setBusy] = useState(false);
  const money = v.type === "advance" || v.type === "extra";
  const ui = getUi();
  const ok = !money || v.amount > 0;
  return (
    <form className="entry-form" data-testid="entry-form" onSubmit={async (e) => {
      e.preventDefault();
      if (!ok || busy) return;
      setBusy(true);
      try { await onSave({ ...v, amount: money ? Math.round(v.amount) : 0, tasks: v.type === "leave" ? [] : v.tasks }); } finally { setBusy(false); }
    }}>
      <select value={v.household_id} onChange={(e) => setV({ ...v, household_id: e.target.value })} aria-label={t("house")}>
        {households.map((h) => <option key={h.id} value={h.id}>{householdLabel(h, ui)}</option>)}
      </select>
      <input type="date" value={v.date} onChange={(e) => setV({ ...v, date: e.target.value })} aria-label={t("date")} />
      <div className="seg">
        {(["work", "leave", "advance", "extra"] as EntryType[]).map((ty) => (
          <button key={ty} type="button" className={`seg-btn ${v.type === ty ? "on" : ""}`} aria-pressed={v.type === ty} onClick={() => setV({ ...v, type: ty })}>
            {TYPE_ICON[ty]} {t(ty === "work" ? "worked" : ty)}
          </button>
        ))}
      </div>
      {money && <label className="field">{t("amountFor")}<input type="number" inputMode="numeric" min={1} value={v.amount || ""} onChange={(e) => setV({ ...v, amount: Number(e.target.value) })} data-testid="entry-amount" /></label>}
      {v.type !== "leave" && (
        <div className="task-picks">
          {DOMESTIC.tasks.map((tk) => (
            <label key={tk.id} className={`task-pick ${v.tasks.includes(tk.id) ? "on" : ""}`}>
              <input type="checkbox" checked={v.tasks.includes(tk.id)}
                onChange={(e) => setV({ ...v, tasks: e.target.checked ? [...v.tasks, tk.id] : v.tasks.filter((x) => x !== tk.id) })} />
              {tk.icon} {taskLabelUi(tk.id, ui)}
            </label>
          ))}
        </div>
      )}
      <div className="row">
        <button className="small-btn primary" type="submit" disabled={!ok || busy} data-testid="entry-save">{t("save")}</button>
        <button className="small-btn" type="button" onClick={onCancel}>{t("cancel")}</button>
      </div>
    </form>
  );
}

