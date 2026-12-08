import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { EmployerLang, Entry, Household, SalaryPayment, Worker } from "../lib/types";
import { FROM_START } from "../lib/types";
import { computePayday, termsFor } from "../lib/payday";
import { fromIso, iso, monthKey, monthLabel } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { employerSummary, householdLabel, paydayPhrase, taskLabelUi, typeLabel, type PhraseFn } from "../lib/phrases";
import { getUi, t, tr } from "../lib/i18n";
import { dateLocale, LANG_NAME_NATIVE, SCREEN_LANGS } from "../lib/langs";
import {
  addEntries, addPayment, deleteEntry, deletePayment, editEntry, editPayment, householdMonthEntries, householdMonthPayments,
  restoreEntry, restorePayment, uid,
} from "../lib/db";
import type { PlayOutcome } from "../lib/speech";
import { APP_URL, EntryForm, PaymentForm, TermsForm, shiftMonth } from "../components/HouseholdPage";
import { Avatar, Icon, KindBadge } from "./icons";

type Say = (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome>;

/** One house: what is still to get this month, the days worked, the quick actions, and every entry. */
export function HousePage({ id, worker, households, say }: { id: string; worker: Worker; households: Household[]; say: Say }) {
  const ui = getUi();
  const h = households.find((x) => x.id === id);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [panel, setPanel] = useState<"pay" | "add" | null>(null);
  const [addDate, setAddDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [terms, setTerms] = useState(false);
  const [empLang, setEmpLang] = useState<EmployerLang | null>(null);
  const [flash, setFlash] = useState("");
  const inMonth = useLiveQuery(() => householdMonthEntries(id, month), [id, month], []);
  const payments = useLiveQuery(() => householdMonthPayments(id, month), [id, month], []);
  if (!h) return <div className="v4-empty"><strong>{t("notFound")}</strong><a className="v4-link" href="#/people">{t("back")}</a></div>;

  const p = computePayday(h, inMonth, month, payments);
  const tm = termsFor(h, month);
  const el = empLang ?? h.employer_language;
  const summary = employerSummary(worker, h, p, el, APP_URL);
  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2500); };
  const thisMonth = monthKey(new Date());

  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ text: summary }); }
      catch (err) {
        if ((err as { name?: string })?.name === "AbortError") note(t("shareCancelled"));
        else window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
      }
      return;
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(summary)}`, "_blank", "noopener");
  };
  const copy = async () => { try { await navigator.clipboard.writeText(summary); note(t("copied")); } catch { /* noop */ } };

  const settled = p.pending === 0 && p.received > 0 && p.excess === 0;
  const heroLabel = p.excess > 0 ? t("paidExtra") : settled ? t("fullyPaid") : t("stillToGet");
  const heroAmount = p.excess > 0 ? p.excess : p.pending;
  const tasks = h.agreed_tasks.map((x) => taskLabelUi(x, ui)).join(", ");

  // History: entries and salary payments together, newest first.
  type Item = { kind: "entry"; e: Entry; date: string; at: string } | { kind: "pay"; pm: SalaryPayment; date: string; at: string };
  const items: Item[] = [
    ...inMonth.map((e) => ({ kind: "entry" as const, e, date: e.date, at: e.created_at })),
    ...payments.map((pm) => ({ kind: "pay" as const, pm, date: pm.date, at: pm.date })),
  ].sort((a, b) => (a.date === b.date ? b.at.localeCompare(a.at) : b.date.localeCompare(a.date)));

  const openAdd = (date?: string) => {
    setAddDate(date ?? (month === thisMonth ? iso(new Date()) : `${month}-01`));
    setPanel("add");
  };

  return (
    <div className="v4-page" data-testid="house-page">
      {flash && <div className="toast" role="status">{flash}</div>}
      <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr({ en: "Houses", hi: "Ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" })}</a>

      <header className="v4-house-head">
        <Avatar name={h.display_name} size={60} />
        <div>
          <h1>{householdLabel(h, ui)} {h.demo && <span className="v4-pill muted">{t("demo")}</span>}</h1>
          <p>₹{formatINR(tm.monthly_pay)}{t("perMonth")}{tasks ? ` · ${tasks}` : ""}</p>
        </div>
      </header>

      <div className="v4-month">
        <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label={tr({ en: "Previous month", hi: "Pichhla mahina", mr: "मागचा महिना", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "முந்தைய மாதம்", te: "ముందు నెల" })}><Icon name="left" size={22} /></button>
        <strong data-testid="month">{monthLabel(month, ui)}</strong>
        <button onClick={() => setMonth(shiftMonth(month, 1))} aria-label={tr({ en: "Next month", hi: "Agla mahina", mr: "पुढचा महिना", kn: "ಮುಂದಿನ ತಿಂಗಳು", ta: "அடுத்த மாதம்", te: "తర్వాతి నెల" })}><Icon name="right" size={22} /></button>
      </div>

      <section className={`v4-hero ${settled ? "settled" : ""}`} data-testid="payday-card">
        <p className="v4-hero-label">{heroLabel}</p>
        <p className="v4-hero-amt" data-testid="balance">₹{formatINR(heroAmount)}</p>
        <div className="v4-hero-stats">
          <div><small>{tr({ en: "Due", hi: "Banta", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" })}</small><b data-testid="owed">₹{formatINR(p.due)}</b></div>
          <div><small>{t("received")}</small><b data-testid="received">₹{formatINR(p.received)}</b></div>
          <div><small>{t("advance")}</small><b>₹{formatINR(p.advances)}</b></div>
        </div>
      </section>
      {p.unconfirmed > 0 && (
        <p className="v4-note"><Icon name="clock" size={18} />{p.unconfirmed} {t("notCounted")}</p>
      )}

      <div className="v4-actions-grid">
        <button className="v4-action" onClick={() => setPanel(panel === "pay" ? null : "pay")} aria-expanded={panel === "pay"} data-testid="add-payment">
          <KindBadge kind="salary" size={42} />{tr({ en: "Got salary", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" })}
        </button>
        <button className="v4-action" onClick={() => (panel === "add" ? setPanel(null) : openAdd())} aria-expanded={panel === "add"} data-testid="add-entry">
          <span className="kind-badge tone-brand" style={{ width: 42, height: 42 }} aria-hidden="true"><Icon name="plus" size={21} /></span>{tr({ en: "Add entry", hi: "Entry jodo", mr: "नोंद जोडा", kn: "ನಮೂದು ಸೇರಿಸಿ", ta: "பதிவைச் சேர்", te: "నమోదు చేర్చు" })}
        </button>
        <button className="v4-action" onClick={() => void say((x) => paydayPhrase(h, p, x), "answer")} data-testid="hear-total">
          <span className="kind-badge tone-brand" style={{ width: 42, height: 42 }} aria-hidden="true"><Icon name="speaker" size={21} /></span>{tr({ en: "Hear total", hi: "Total suno", mr: "एकूण ऐका", kn: "ಒಟ್ಟು ಕೇಳಿ", ta: "மொத்தம் கேள்", te: "మొత్తం విను" })}
        </button>
        <button className="v4-action" onClick={() => void share()} data-testid="share">
          <span className="kind-badge tone-brand" style={{ width: 42, height: 42 }} aria-hidden="true"><Icon name="share" size={21} /></span>{tr({ en: "Send to employer", hi: "Malik ko bhejo", mr: "मालकांना पाठवा", kn: "ಮನೆಯವರಿಗೆ ಕಳುಹಿಸಿ", ta: "வீட்டாருக்கு அனுப்பு", te: "ఇంటివారికి పంపు" })}
        </button>
      </div>

      {panel === "pay" && (
        <section className="v4-card">
          <h2 className="v4-card-title"><KindBadge kind="salary" size={34} />{tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" })}</h2>
          <PaymentForm month={month} suggest={p.pending} onCancel={() => setPanel(null)}
            onSave={async (v) => { await addPayment({ household_id: h.id, ...v }); setPanel(null); note(t("saved")); }} />
        </section>
      )}
      {panel === "add" && (
        <section className="v4-card">
          <h2 className="v4-card-title"><span className="kind-badge tone-brand" style={{ width: 34, height: 34 }} aria-hidden="true"><Icon name="plus" size={18} /></span>{tr({ en: "Add an entry", hi: "Entry jodiye", mr: "नोंद जोडा", kn: "ನಮೂದು ಸೇರಿಸಿ", ta: "பதிவைச் சேருங்கள்", te: "నమోదు చేర్చండి" })}</h2>
          <EntryForm key={addDate ?? ""} households={households} initial={{ household_id: h.id, date: addDate ?? iso(new Date()), type: "work", tasks: h.agreed_tasks, amount: 0 }}
            onSave={async (v) => {
              await addEntries([{ id: uid(), ...v, raw_text: "(added by hand)", language: worker.language, confidence: 1, confirmed: true, created_at: new Date().toISOString(), source: "manual" }]);
              setPanel(null);
              note(t("savedOk"));
            }} onCancel={() => setPanel(null)} />
        </section>
      )}

      <section className="v4-card">
        <div className="v4-sec-head">
          <h2>{tr({ en: "Days", hi: "Din", mr: "दिवस", kn: "ದಿನಗಳು", ta: "நாட்கள்", te: "రోజులు" })}</h2>
          <span className="v4-cal-sum">
            <span className="v4-pill in">{p.days_worked} {tr({ en: "worked", hi: "kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" })}</span>
            <span className="v4-pill owed">{p.leave_days} {tr({ en: "leave", hi: "chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" })}</span>
          </span>
        </div>
        <MonthCalendar month={month} entries={inMonth} onDay={(d) => openAdd(d)} />
        <div className="v4-legend">
          <span><i style={{ background: "var(--in)" }} />{tr({ en: "Worked", hi: "Kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ ಮಾಡಿದ್ದು", ta: "வேலை செய்தது", te: "పని చేసింది" })}</span>
          <span><i style={{ background: "var(--owed-soft)", boxShadow: "inset 0 0 0 1.5px var(--owed)" }} />{tr({ en: "Leave", hi: "Chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" })}</span>
          <span><i style={{ boxShadow: "inset 0 0 0 2px var(--accent)" }} />{tr({ en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" })}</span>
        </div>
        <p className="v4-fine">{tr({ en: `Leave allowed: ${p.allowed_leave} days a month. Tap a day to add an entry.`, hi: `Chutti ki ijaazat: mahine mein ${p.allowed_leave} din. Entry jodne ke liye din dabaiye.`, mr: `परवानगी असलेली सुट्टी: महिन्याला ${p.allowed_leave} दिवस. नोंद जोडायला दिवस दाबा.`, kn: `ಅನುಮತಿಸಿದ ರಜೆ: ತಿಂಗಳಿಗೆ ${p.allowed_leave} ದಿನ. ನಮೂದು ಸೇರಿಸಲು ಒಂದು ದಿನ ಒತ್ತಿ.`, ta: `அனுமதிக்கப்பட்ட லீவு: மாதத்திற்கு ${p.allowed_leave} நாட்கள். பதிவு சேர்க்க ஒரு நாளைத் தொடுங்கள்.`, te: `అనుమతించిన సెలవు: నెలకు ${p.allowed_leave} రోజులు. నమోదు చేర్చడానికి ఒక రోజు నొక్కండి.` })}</p>
      </section>

      <section className="v4-sec">
        <div className="v4-sec-head"><h2>{t("history")}</h2><span className="v4-pill muted">{items.filter((x) => !(x.kind === "entry" ? x.e.deleted : x.pm.deleted)).length}</span></div>
        {items.length === 0 && (
          <div className="v4-empty"><span className="v4-empty-ic"><Icon name="list" size={34} /></span>{t("noEntries")}</div>
        )}
        <ul className="v4-list cards">
          {items.map((it) => it.kind === "entry"
            ? <EntryItem key={it.e.id} e={it.e} households={households} editing={editing === it.e.id} onEdit={() => setEditing(editing === it.e.id ? null : it.e.id)} />
            : <PayItem key={it.pm.id} pm={it.pm} />)}
        </ul>
        <p className="v4-fine">{t("olderMonths")}</p>
      </section>

      <details className="v4-fold">
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="info" size={19} /></span>{t("howCalculated")}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <dl className="v4-calc">
            <dt>{t("monthlyPay")}</dt><dd>₹{formatINR(p.monthly_pay)}</dd>
            <dt>{t("advance")}</dt><dd className="out">− ₹{formatINR(p.advances)}</dd>
            <dt>{t("extra")}</dt><dd className="in">+ ₹{formatINR(p.extras)}</dd>
            {p.deduct_leave && <><dt>{t("leaveDeduction")} ({p.excess_leave} × ₹{formatINR(p.per_day)})</dt><dd className="out">− ₹{formatINR(p.leave_deduction)}</dd></>}
            <dt className="tot">{tr({ en: "Due", hi: "Banta", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" })}</dt><dd className="tot">₹{formatINR(p.due)}</dd>
            {p.received > 0 && <><dt>{t("received")}</dt><dd className="out">− ₹{formatINR(p.received)}</dd><dt className="tot">{heroLabel}</dt><dd className="tot">₹{formatINR(Math.abs(p.balance))}</dd></>}
          </dl>
          <p className="v4-fine" data-testid="formula">
            {t("monthlyPay")} ₹{formatINR(p.monthly_pay)} − {t("advance")} ₹{formatINR(p.advances)} + {t("extra")} ₹{formatINR(p.extras)}
            {p.deduct_leave ? ` − ${t("leaveDeduction")} ₹${formatINR(p.leave_deduction)} (${p.excess_leave} × ₹${formatINR(p.per_day)})` : ""}
            {" "}= ₹{formatINR(p.due)}
            {p.received > 0 && <> · − {t("received")} ₹{formatINR(p.received)} = ₹{formatINR(p.balance)}</>}
          </p>
        </div>
      </details>

      <details className="v4-fold" open={terms || undefined}>
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="edit" size={19} /></span>{tr({ en: "Pay and leave terms", hi: "Tankhwah aur chutti ki shartein", mr: "पगार आणि सुट्टीच्या अटी", kn: "ಸಂಬಳ ಮತ್ತು ರಜೆ ನಿಯಮ", ta: "சம்பளம் மற்றும் லீவு விதிகள்", te: "జీతం, సెలవు నియమాలు" })}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <p data-testid="terms-line">
            ₹{formatINR(tm.monthly_pay)}{t("perMonth")} · {tm.allowed_leave_days} {t("leave").toLowerCase()} {t("leaveAllowed")} · {tm.deduct_leave ? t("leaveDeducted") : t("leaveShown")}
            {" "}({tm.from_month === FROM_START ? t("fromStart") : `${t("from")} ${monthLabel(tm.from_month, ui)}`})
          </p>
          {!terms && <button className="v4-btn" onClick={() => setTerms(true)} data-testid="change-terms"><Icon name="edit" size={18} />{tr({ en: "Change terms", hi: "Shartein badlo", mr: "अटी बदला", kn: "ನಿಯಮ ಬದಲಿಸಿ", ta: "விதிகளை மாற்று", te: "నియమాలు మార్చు" })}</button>}
          {terms && <TermsForm h={h} month={month} onDone={() => { setTerms(false); note(t("saved")); }} onCancel={() => setTerms(false)} />}
          <p className="v4-fine">{t("yourRecord")}</p>
        </div>
      </details>

      <details className="v4-fold">
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="share" size={19} /></span>{t("employerSummary")}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <label className="field">{t("employerLang")}
            <select value={el} onChange={(e) => setEmpLang(e.target.value as EmployerLang)}>
              {SCREEN_LANGS.map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
            </select>
          </label>
          <pre className="summary" data-testid="summary">{summary}</pre>
          <div className="v4-btn-row">
            <button className="v4-btn primary" onClick={() => void share()}><Icon name="share" size={18} />{t("share")}</button>
            <button className="v4-btn" onClick={() => void copy()}><Icon name="paste" size={18} />{t("copy")}</button>
          </div>
        </div>
      </details>
    </div>
  );
}

/** The month as a grid: green = worked, amber ring = leave, outlined = today. Tapping a day adds an entry for it. */
function MonthCalendar({ month, entries, onDay }: { month: string; entries: Entry[]; onDay: (date: string) => void }) {
  const ui = getUi();
  const [y, m] = month.split("-").map(Number);
  const days = new Date(y, m, 0).getDate();
  const lead = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Monday first
  const today = iso(new Date());
  const loc = dateLocale(ui);
  const dow = Array.from({ length: 7 }, (_, i) => new Date(2024, 0, 1 + i).toLocaleDateString(loc, { weekday: "narrow" }));
  const live = entries.filter((e) => !e.deleted);
  const kindOf = (d: string) => (live.some((e) => e.date === d && e.type === "leave") ? "leave" : live.some((e) => e.date === d && e.type === "work") ? "work" : "");
  return (
    <div className="v4-cal" role="grid" aria-label={monthLabel(month, ui)} data-testid="calendar">
      {dow.map((d, i) => <span key={`d${i}`} className="v4-cal-dow" aria-hidden="true">{d}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} className="v4-cal-day blank" />)}
      {Array.from({ length: days }, (_, i) => {
        const d = `${month}-${String(i + 1).padStart(2, "0")}`;
        const k = kindOf(d);
        const future = d > today;
        const label = `${i + 1} · ${k === "work" ? tr({ en: "worked", hi: "kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" }) : k === "leave" ? tr({ en: "leave", hi: "chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" }) : tr({ en: "nothing saved", hi: "kuch nahi", mr: "काही नाही", kn: "ಏನೂ ಉಳಿಸಿಲ್ಲ", ta: "எதுவும் சேமிக்கவில்லை", te: "ఏమీ సేవ్ కాలేదు" })}`;
        return (
          <button key={d} className={`v4-cal-day ${k} ${d === today ? "today" : ""} ${future ? "future" : ""}`} disabled={future} onClick={() => onDay(d)} aria-label={label} data-day={k || undefined}>
            {i + 1}
          </button>
        );
      })}
    </div>
  );
}

function EntryItem({ e, households, editing, onEdit }: { e: Entry; households: Household[]; editing: boolean; onEdit: () => void }) {
  const ui = getUi();
  const [open, setOpen] = useState(false);
  const d = fromIso(e.date);
  const title = e.type === "work" || (e.type === "extra" && e.tasks.length)
    ? e.tasks.map((tk) => taskLabelUi(tk, ui)).join(", ") || typeLabel("work", ui)
    : typeLabel(e.type, ui);
  const money = e.type === "advance" || e.type === "extra";
  return (
    <li className={`v4-entry ${e.deleted ? "is-deleted" : ""}`} data-testid="entry-row">
      <div className="v4-row">
        <KindBadge kind={e.type} size={44} />
        <button className="v4-row-main v4-row-btn" onClick={() => setOpen(!open)} aria-expanded={open}>
          <span className="v4-row-title">{title}</span>
          <span className="v4-row-sub">
            {d.toLocaleDateString(dateLocale(ui), { weekday: "short", day: "numeric", month: "short" })}
            {e.type === "extra" && e.tasks.length ? ` · ${typeLabel("extra", ui)}` : ""}
            {!e.confirmed && !e.deleted && <> · <span className="v4-status-warn">{t("notCounted")}</span></>}
            {e.deleted && <> · {tr({ en: "deleted", hi: "hata diya", mr: "काढले", kn: "ಅಳಿಸಲಾಗಿದೆ", ta: "நீக்கப்பட்டது", te: "తొలగించబడింది" })}</>}
          </span>
        </button>
        {money && <span className={`amt ${e.type === "advance" ? "in" : "in"}`}>₹{formatINR(e.amount)}</span>}
      </div>
      <div className="v4-row-actions">
        {!e.confirmed && !e.deleted && <button className="v4-mini yes" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}><Icon name="check" size={18} />{tr({ en: "OK", hi: "Theek", mr: "ठीक", kn: "ಸರಿ", ta: "சரி", te: "సరే" })}</button>}
        {!e.deleted && <button className="v4-mini" onClick={onEdit} aria-expanded={editing}><Icon name="edit" size={17} />{t("edit")}</button>}
        {!e.deleted
          ? <button className="v4-mini danger" onClick={() => void deleteEntry(e.id)}><Icon name="trash" size={17} />{t("delete")}</button>
          : <button className="v4-mini" onClick={() => void restoreEntry(e.id)}><Icon name="replay" size={17} />{t("restore")}</button>}
      </div>
      {open && (
        <div className="v4-entry-detail">
          <blockquote className="v4-quote">“{e.raw_text}”</blockquote>
          <p className="v4-fine">{e.source} · {new Date(e.created_at).toLocaleString()}{e.confirmed ? "" : ` · ${t("notCounted")}`}</p>
          {e.history?.length ? <ul className="v4-fine">{e.history.map((v, i) => <li key={i}>{new Date(v.at).toLocaleString()}: {v.note}</li>)}</ul> : null}
        </div>
      )}
      {editing && (
        <div className="v4-entry-edit">
          <EntryForm households={households} initial={e} onCancel={onEdit} onSave={async (v) => { await editEntry(e.id, v, "edited by hand"); onEdit(); }} />
        </div>
      )}
    </li>
  );
}

function PayItem({ pm }: { pm: SalaryPayment }) {
  const ui = getUi();
  const [edit, setEdit] = useState(false);
  const d = fromIso(pm.date);
  return (
    <li className={`v4-entry ${pm.deleted ? "is-deleted" : ""}`} data-testid="payment-row">
      <div className="v4-row">
        <KindBadge kind="salary" size={44} />
        <span className="v4-row-main">
          <span className="v4-row-title">{tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" })}</span>
          <span className="v4-row-sub">{d.toLocaleDateString(dateLocale(ui), { weekday: "short", day: "numeric", month: "short" })}{pm.note ? ` · ${pm.note}` : ""}</span>
        </span>
        <span className="amt in">₹{formatINR(pm.amount)}</span>
      </div>
      <div className="v4-row-actions">
        {!pm.deleted && <button className="v4-mini" onClick={() => setEdit(!edit)} aria-expanded={edit}><Icon name="edit" size={17} />{t("edit")}</button>}
        {!pm.deleted
          ? <button className="v4-mini danger" onClick={() => void deletePayment(pm.id)}><Icon name="trash" size={17} />{t("delete")}</button>
          : <button className="v4-mini" onClick={() => void restorePayment(pm.id)}><Icon name="replay" size={17} />{t("restore")}</button>}
      </div>
      {edit && (
        <div className="v4-entry-edit">
          <PaymentForm month={pm.pay_month} suggest={pm.amount} initial={pm} onCancel={() => setEdit(false)}
            onSave={async (v) => { await editPayment(pm.id, v, "edited by hand"); setEdit(false); }} />
        </div>
      )}
    </li>
  );
}
