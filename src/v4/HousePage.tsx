import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { EmployerLang, Entry, Household, SalaryPayment, ScreenLang, Worker } from "../lib/types";
import { FROM_START } from "../lib/types";
import { computePayday, termsFor, type Payday } from "../lib/payday";
import { fromIso, iso, monthKey, monthLabelUi } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { householdLabel, paydayPhrase, taskLabelUi, typeLabel, type PhraseFn } from "../lib/phrases";
import { getUi, t, tr } from "../lib/i18n";
import { dateLocale } from "../lib/langs";
import {
  addEntries, addPayment, deleteEntry, deletePayment, editEntry, editPayment, householdMonthEntries, householdMonthPayments,
  restoreEntry, restorePayment, uid,
} from "../lib/db";
import { canPickContact, pickContactNumber, showNumber, waNumber } from "../lib/whatsapp";
import type { PlayOutcome } from "../lib/speech";
import { EntryForm, PaymentForm, TermsForm, shiftMonth } from "../components/HouseholdPage";
import { Avatar, Icon, KindBadge } from "./icons";
import { partyFor } from "./Work";
import { PARTY } from "../lib/categories";

type Tr = Record<ScreenLang, string>;
type Say = (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome>;

/** One house (or one tenant / student who pays her a monthly fee): what is still to get this month, the quick
 *  actions, the days (houses only), every entry, and folded away: how it is worked out, the terms, the message.
 *  Each number is shown once on the page. */
export function HousePage({ id, worker, households, say, collect = false }: { id: string; worker: Worker; households: Household[]; say: Say; collect?: boolean }) {
  const ui = getUi();
  const h = households.find((x) => x.id === id);
  const [month, setMonth] = useState(monthKey(new Date()));
  const [panel, setPanel] = useState<"pay" | "add" | null>(null);
  const [addDate, setAddDate] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [terms, setTerms] = useState(false);
  const [flash, setFlash] = useState("");
  const inMonth = useLiveQuery(() => householdMonthEntries(id, month), [id, month], []);
  const payments = useLiveQuery(() => householdMonthPayments(id, month), [id, month], []);
  if (!h) return <div className="v4-empty"><strong>{t("notFound")}</strong><a className="v4-link" href="#/people">{t("back")}</a></div>;

  const p = computePayday(h, inMonth, month, payments);
  const tm = termsFor(h, month);
  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2500); };
  const thisMonth = monthKey(new Date());


  const settled = p.pending === 0 && p.received > 0 && p.excess === 0;
  const heroLabel = p.excess > 0 ? t("paidExtra") : settled ? t("fullyPaid") : t("stillToGet");
  const heroAmount = p.excess > 0 ? p.excess : p.pending;
  const tasks = h.agreed_tasks.map((x) => taskLabelUi(x, ui)).join(", ");
  const party = PARTY[partyFor(worker, collect ? "fees" : "salary")];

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
      <div className="v4-person-top">
        <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr(party.many)}</a>
      </div>
      <div className="v4-month">
        <button onClick={() => setMonth(shiftMonth(month, -1))} aria-label={tr({ en: "Previous month", hi: "Pichhla mahina", mr: "मागचा महिना", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "முந்தைய மாதம்", te: "ముందు నెల" })}><Icon name="left" size={22} /></button>
        <strong data-testid="month">{monthLabelUi(month, ui)}</strong>
        <button onClick={() => setMonth(shiftMonth(month, 1))} aria-label={tr({ en: "Next month", hi: "Agla mahina", mr: "पुढचा महिना", kn: "ಮುಂದಿನ ತಿಂಗಳು", ta: "அடுத்த மாதம்", te: "తర్వాతి నెల" })}><Icon name="right" size={22} /></button>
      </div>

      {/* Reference screen 03: the person in the middle, then the one number that matters, then how it was worked out. */}
      <header className="v4-house-head">
        <Avatar name={h.display_name} size={64} />
        <div>
          <h1>{householdLabel(h, ui)} {h.demo && <span className="v4-pill muted">{t("demo")}</span>}</h1>
          {/* What this person is to her (blueprint Screen 14: name, avatar, relationship type), then the work. */}
          <p data-testid="house-type">{[tr(party.one), collect ? "" : tasks].filter(Boolean).join(" · ")}</p>
        </div>
      </header>

      <section className={`v4-hero center ${settled ? "settled" : ""}`} data-testid="payday-card">
        <p className="v4-hero-label">{heroLabel}</p>
        <p className="v4-hero-amt" data-testid="balance">₹{formatINR(heroAmount)}</p>
        <div className="v4-hero-stats">
          <div><small>{tr({ en: "Due", hi: "Banta", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" })}</small><b data-testid="owed">₹{formatINR(collect ? p.agreed : p.due)}</b></div>
          <div><small>{t("received")}</small><b data-testid="received">₹{formatINR(collect ? p.got : p.received)}</b></div>
        </div>
      </section>
      {p.unconfirmed > 0 && (
        <p className="v4-note"><Icon name="clock" size={18} />{p.unconfirmed} {t("notCounted")}</p>
      )}

      <div className="v4-main-actions">
        <button className="v4-btn primary" onClick={() => void say((x) => paydayPhrase(h, p, x), "answer")} data-testid="hear-total">
          <Icon name="speaker" size={20} />{tr({ en: "Hear total", hi: "Total suno", mr: "एकूण ऐका", kn: "ಒಟ್ಟು ಕೇಳಿ", ta: "மொத்தம் கேள்", te: "మొత్తం విను" })}
        </button>
        <a className="v4-btn" href={`#/send/${encodeURIComponent(h.id)}?m=${month}`} data-testid="share">
          <Icon name="share" size={20} />{collect
            ? tr({ en: "Send reminder", hi: "Yaad dilao", mr: "आठवण पाठवा", kn: "ನೆನಪಿಸಿ", ta: "நினைவூட்டு", te: "గుర్తు చేయి" })
            : tr({ en: "Send to employer", hi: "Malik ko bhejo", mr: "मालकांना पाठवा", kn: "ಮನೆಯವರಿಗೆ ಕಳುಹಿಸಿ", ta: "வீட்டாருக்கு அனுப்பு", te: "ఇంటివారికి పంపు" })}
        </a>
      </div>

      <div className="v4-actions-grid two">
        <button className="v4-action" onClick={() => setPanel(panel === "pay" ? null : "pay")} aria-expanded={panel === "pay"} data-testid="add-payment">
          <KindBadge kind="salary" size={42} />{collect ? tr({ en: "Got payment", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" }) : tr({ en: "Got salary", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" })}
        </button>
        <button className="v4-action" onClick={() => (panel === "add" ? setPanel(null) : openAdd())} aria-expanded={panel === "add"} data-testid="add-entry">
          <span className="kind-badge tone-brand" style={{ width: 42, height: 42 }} aria-hidden="true"><Icon name="plus" size={21} /></span>{tr({ en: "Add entry", hi: "Entry jodo", mr: "नोंद जोडा", kn: "ನಮೂದು ಸೇರಿಸಿ", ta: "பதிவைச் சேர்", te: "నమోదు చేర్చు" })}
        </button>
      </div>

      {panel === "pay" && (
        <section className="v4-card">
          <h2 className="v4-card-title"><KindBadge kind="salary" size={34} />{collect ? tr({ en: "Payment received", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" }) : tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" })}</h2>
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

      {!collect && <section className="v4-card">
        <div className="v4-sec-head">
          <h2>{tr({ en: "Days", hi: "Din", mr: "दिवस", kn: "ದಿನಗಳು", ta: "நாட்கள்", te: "రోజులు" })}</h2>
          <span className="v4-cal-sum">
            <span className="v4-pill in">{p.days_worked} {tr({ en: "worked", hi: "kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" })}</span>
            <span className="v4-pill owed">{p.leave_days} {tr({ en: "leave", hi: "chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" })}</span>
          </span>
        </div>
        <MonthCalendar month={month} entries={inMonth} onDay={(d) => openAdd(d)} />
        <div className="v4-legend" data-testid="cal-legend">
          <span><i className="v4-cal-key work"><Icon name="check" size={10} /></i>{tr({ en: "Worked", hi: "Kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ ಮಾಡಿದ್ದು", ta: "வேலை செய்தது", te: "పని చేసింది" })}</span>
          <span><i className="v4-cal-key leave"><Icon name="leave" size={10} /></i>{tr({ en: "Leave", hi: "Chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" })}</span>
          <span><i className="v4-cal-key none" />{tr({ en: "Nothing written", hi: "Kuch nahi likha", mr: "काही लिहिले नाही", kn: "ಏನೂ ಬರೆದಿಲ್ಲ", ta: "எதுவும் எழுதவில்லை", te: "ఏమీ రాయలేదు" })}</span>
          <span><i className="v4-cal-key today" />{tr({ en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" })}</span>
        </div>
        <p className="v4-fine">{tr({ en: `Leave allowed: ${p.allowed_leave} days a month. Tap a day to add an entry.`, hi: `Chutti ki ijaazat: mahine mein ${p.allowed_leave} din. Entry jodne ke liye din dabaiye.`, mr: `परवानगी असलेली सुट्टी: महिन्याला ${p.allowed_leave} दिवस. नोंद जोडायला दिवस दाबा.`, kn: `ಅನುಮತಿಸಿದ ರಜೆ: ತಿಂಗಳಿಗೆ ${p.allowed_leave} ದಿನ. ನಮೂದು ಸೇರಿಸಲು ಒಂದು ದಿನ ಒತ್ತಿ.`, ta: `அனுமதிக்கப்பட்ட லீவு: மாதத்திற்கு ${p.allowed_leave} நாட்கள். பதிவு சேர்க்க ஒரு நாளைத் தொடுங்கள்.`, te: `అనుమతించిన సెలవు: నెలకు ${p.allowed_leave} రోజులు. నమోదు చేర్చడానికి ఒక రోజు నొక్కండి.` })}</p>
      </section>}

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
          <PayCalc h={h} p={p} collect={collect} result={heroLabel} />
        </div>
      </details>

      <details className="v4-fold" open={terms || undefined}>
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="edit" size={19} /></span>{collect ? tr({ en: "Monthly amount", hi: "Mahine ki rakam", mr: "महिन्याची रक्कम", kn: "ತಿಂಗಳ ಮೊತ್ತ", ta: "மாதத் தொகை", te: "నెల మొత్తం" }) : tr({ en: "Pay and leave terms", hi: "Tankhwah aur chutti ki shartein", mr: "पगार आणि सुट्टीच्या अटी", kn: "ಸಂಬಳ ಮತ್ತು ರಜೆ ನಿಯಮ", ta: "சம்பளம் மற்றும் லீவு விதிகள்", te: "జీతం, సెలవు నియమాలు" })}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <p data-testid="terms-line">
            ₹{formatINR(tm.monthly_pay)}{t("perMonth")}{!collect && <> · {tm.allowed_leave_days} {t("leave").toLowerCase()} {t("leaveAllowed")} · {tm.deduct_leave ? t("leaveDeducted") : t("leaveShown")}</>}
            {" "}({tm.from_month === FROM_START ? t("fromStart") : `${t("from")} ${monthLabelUi(tm.from_month, ui)}`})
          </p>
          {!terms && <button className="v4-btn" onClick={() => setTerms(true)} data-testid="change-terms"><Icon name="edit" size={18} />{tr({ en: "Change terms", hi: "Shartein badlo", mr: "अटी बदला", kn: "ನಿಯಮ ಬದಲಿಸಿ", ta: "விதிகளை மாற்று", te: "నియమాలు మార్చు" })}</button>}
          {terms && <TermsForm h={h} month={month} onDone={() => { setTerms(false); note(t("saved")); }} onCancel={() => setTerms(false)} />}
          <p className="v4-fine">{t("yourRecord")}</p>
        </div>
      </details>

    </div>
  );
}

const ADDS: Tr = { en: "(adds)", hi: "(judta hai)", mr: "(वाढते)", kn: "(ಸೇರುತ್ತದೆ)", ta: "(கூடும்)", te: "(కలుస్తుంది)" };
const LESS: Tr = { en: "(reduces)", hi: "(ghatta hai)", mr: "(कमी होते)", kn: "(ಕಡಿಮೆ ಆಗುತ್ತದೆ)", ta: "(குறையும்)", te: "(తగ్గుతుంది)" };
/** "1 day", "3 days": the word follows the number. */
const days = (n: number) => `${n} ${tr({ en: n === 1 ? "day" : "days", hi: "din", mr: "दिवस", kn: "ದಿನ", ta: "நாள்", te: n === 1 ? "రోజు" : "రోజులు" })}`;

/** How the month's figure was made (blueprint Screen 16): the terms, the days, then every rupee with its sign and
 *  a word saying whether it adds or reduces. A leave cut is shown only when this house has it switched on. */
function PayCalc({ h, p, collect, result }: { h: Household; p: Payday; collect: boolean; result: string }) {
  const ui = getUi();
  const why = (x: Tr) => <small className="v4-calc-why">{tr(x)}</small>;
  const terms = [...(h.terms ?? [])].sort((a, b) => a.from_month.localeCompare(b.from_month));
  return (
    <>
      <dl className="v4-calc" data-testid="formula">
        {!collect && <>
          <p className="v4-calc-head">{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" })}</p>
          <dt className="sub">{tr({ en: "Work days written", hi: "Kaam ke din likhe", mr: "लिहिलेले कामाचे दिवस", kn: "ಬರೆದ ಕೆಲಸದ ದಿನಗಳು", ta: "எழுதிய வேலை நாட்கள்", te: "రాసిన పని రోజులు" })}</dt><dd className="sub" data-testid="calc-work-days">{days(p.days_worked)}</dd>
          <dt className="sub">{tr({ en: "Leave days", hi: "Chutti ke din", mr: "सुट्टीचे दिवस", kn: "ರಜೆ ದಿನಗಳು", ta: "லீவு நாட்கள்", te: "సెలవు రోజులు" })}</dt><dd className="sub" data-testid="calc-leave-days">{days(p.leave_days)}</dd>
          <dt className="sub">{tr({ en: "Leave allowed", hi: "Chutti ki ijaazat", mr: "परवानगी असलेली सुट्टी", kn: "ಅನುಮತಿಸಿದ ರಜೆ", ta: "அனுமதிக்கப்பட்ட லீவு", te: "అనుమతించిన సెలవు" })}</dt><dd className="sub">{days(p.allowed_leave)}</dd>
          {p.deduct_leave && <><dt className="sub">{t("workingDays")}</dt><dd className="sub">{days(p.working_days)} · ₹{formatINR(p.per_day)}/{tr({ en: "day", hi: "din", mr: "दिवस", kn: "ದಿನ", ta: "நாள்", te: "రోజు" })}</dd></>}
          <p className="v4-calc-head">{tr({ en: "Money", hi: "Paise", mr: "पैसे", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" })}</p>
        </>}
        <dt>{collect ? tr({ en: "Monthly amount", hi: "Mahine ki rakam", mr: "महिन्याची रक्कम", kn: "ತಿಂಗಳ ಮೊತ್ತ", ta: "மாதத் தொகை", te: "నెల మొత్తం" }) : tr({ en: "Agreed monthly pay", hi: "Tay tankhwah", mr: "ठरलेला पगार", kn: "ಒಪ್ಪಿದ ಸಂಬಳ", ta: "ஒப்புக்கொண்ட சம்பளம்", te: "ఒప్పుకున్న జీతం" })}</dt><dd>₹{formatINR(p.monthly_pay)}</dd>
        <dt>{t("advance")} {why(LESS)}</dt><dd className="out" data-testid="calc-advance">− ₹{formatINR(p.advances)}</dd>
        <dt>{collect ? tr({ en: "Fine / extra", hi: "Jurmana / extra", mr: "दंड / जास्तीचे", kn: "ದಂಡ / ಹೆಚ್ಚುವರಿ", ta: "அபராதம் / கூடுதல்", te: "జరిమానా / అదనం" }) : t("extra")} {why(ADDS)}</dt><dd className="in" data-testid="calc-extra">+ ₹{formatINR(p.extras)}</dd>
        {!collect && (p.deduct_leave
          ? <><dt>{t("leaveDeduction")} {why({ en: `(${p.excess_leave} extra days × ₹${formatINR(p.per_day)})`, hi: `(${p.excess_leave} zyada din × ₹${formatINR(p.per_day)})`, mr: `(${p.excess_leave} जास्त दिवस × ₹${formatINR(p.per_day)})`, kn: `(${p.excess_leave} ಹೆಚ್ಚು ದಿನ × ₹${formatINR(p.per_day)})`, ta: `(${p.excess_leave} கூடுதல் நாள் × ₹${formatINR(p.per_day)})`, te: `(${p.excess_leave} ఎక్కువ రోజులు × ₹${formatINR(p.per_day)})` })}</dt><dd className="out" data-testid="calc-leave-cut">− ₹{formatINR(p.leave_deduction)}</dd></>
          : <><dt className="sub">{tr({ en: "Leave cut", hi: "Chutti ka paisa", mr: "सुट्टीची कपात", kn: "ರಜೆ ಕಡಿತ", ta: "லீவு பிடித்தம்", te: "సెలవు కోత" })} {why({ en: "(off for this house)", hi: "(is ghar ke liye band)", mr: "(या घरासाठी बंद)", kn: "(ಈ ಮನೆಗೆ ಆಫ್)", ta: "(இந்த வீட்டுக்கு இல்லை)", te: "(ఈ ఇంటికి లేదు)" })}</dt><dd className="muted">—</dd></>)}
        <dt className="tot">{tr({ en: "Due this month", hi: "Is mahine banta", mr: "या महिन्याचे देय", kn: "ಈ ತಿಂಗಳ ಬಾಕಿ", ta: "இந்த மாத நிலுவை", te: "ఈ నెల బాకీ" })}</dt><dd className="tot" data-testid="calc-due">₹{formatINR(p.due)}</dd>
        <dt>{collect ? t("received") : tr({ en: "Salary already received", hi: "Tankhwah mil chuki", mr: "आधीच मिळालेला पगार", kn: "ಈಗಾಗಲೇ ಸಿಕ್ಕ ಸಂಬಳ", ta: "ஏற்கனவே கிடைத்த சம்பளம்", te: "ఇప్పటికే వచ్చిన జీతం" })} {why(LESS)}</dt><dd className="out" data-testid="calc-received">− ₹{formatINR(p.received)}</dd>
        <dt className="tot">{result}</dt><dd className="tot" data-testid="calc-left">₹{formatINR(Math.abs(p.balance))}</dd>
      </dl>
      {terms.length > 1 && (
        <>
          <p className="v4-calc-head">{tr({ en: "Pay changes", hi: "Tankhwah mein badlav", mr: "पगारातील बदल", kn: "ಸಂಬಳದ ಬದಲಾವಣೆ", ta: "சம்பள மாற்றங்கள்", te: "జీతం మార్పులు" })}</p>
          <ul className="v4-terms-list" data-testid="terms-history">
            {terms.map((x) => (
              <li key={x.from_month} className={x.from_month === p.terms_from ? "now" : ""}>
                <span>₹{formatINR(x.monthly_pay)}{t("perMonth")}</span>
                <small>{x.from_month === FROM_START ? t("fromStart") : `${t("from")} ${monthLabelUi(x.from_month, ui)}`}</small>
              </li>
            ))}
          </ul>
          <p className="v4-fine">{tr({ en: "A new pay counts from its month on. Earlier months keep their old figures.", hi: "Nayi tankhwah apne mahine se lagti hai. Pichhle mahine purane hisaab se rehte hain.", mr: "नवा पगार त्या महिन्यापासून लागू. आधीचे महिने जुन्या हिशोबाने.", kn: "ಹೊಸ ಸಂಬಳ ಆ ತಿಂಗಳಿಂದ. ಹಿಂದಿನ ತಿಂಗಳುಗಳು ಹಳೆಯ ಲೆಕ್ಕದಲ್ಲೇ.", ta: "புதிய சம்பளம் அந்த மாதம் முதல். முந்தைய மாதங்கள் பழைய கணக்கிலேயே.", te: "కొత్త జీతం ఆ నెల నుండి. ముందు నెలలు పాత లెక్కలోనే." })}</p>
        </>
      )}
    </>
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
    <div className="v4-cal" role="grid" aria-label={monthLabelUi(month, ui)} data-testid="calendar">
      {dow.map((d, i) => <span key={`d${i}`} className="v4-cal-dow" aria-hidden="true">{d}</span>)}
      {Array.from({ length: lead }, (_, i) => <span key={`b${i}`} className="v4-cal-day blank" />)}
      {Array.from({ length: days }, (_, i) => {
        const d = `${month}-${String(i + 1).padStart(2, "0")}`;
        const k = kindOf(d);
        const future = d > today;
        const label = `${i + 1} · ${k === "work" ? tr({ en: "worked", hi: "kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" }) : k === "leave" ? tr({ en: "leave", hi: "chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" }) : tr({ en: "nothing saved", hi: "kuch nahi", mr: "काही नाही", kn: "ಏನೂ ಉಳಿಸಿಲ್ಲ", ta: "எதுவும் சேமிக்கவில்லை", te: "ఏమీ సేవ్ కాలేదు" })}`;
        return (
          <button key={d} className={`v4-cal-day ${k || (future ? "" : "none")} ${d === today ? "today" : ""} ${future ? "future" : ""}`} disabled={future} onClick={() => onDay(d)} aria-label={label} data-day={k || undefined}>
            <span className="v4-cal-n">{i + 1}</span>
            {k === "work" && <Icon name="check" size={12} />}
            {k === "leave" && <Icon name="leave" size={12} />}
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

/** A short, polite rent / fee reminder in the language the payer reads. */
export function feeReminder(name: string, from: string, month: string, due: number, got: number, balance: number, l: EmployerLang): string {
  const r = (n: number) => `₹${formatINR(n)}`;
  const by = from.trim() ? `\n— ${from.trim()}` : "";
  const head = { en: `Namaste ${name}. ${month}: ${r(due)} due, ${r(got)} received.`, hi: `Namaste ${name}. ${month}: ${r(due)} dena tha, ${r(got)} mila.`, mr: `नमस्कार ${name}. ${month}: ${r(due)} देय, ${r(got)} मिळाले.`, kn: `ನಮಸ್ಕಾರ ${name}. ${month}: ${r(due)} ಕೊಡಬೇಕು, ${r(got)} ಸಿಕ್ಕಿದೆ.`, ta: `வணக்கம் ${name}. ${month}: ${r(due)} செலுத்த வேண்டியது, ${r(got)} கிடைத்தது.`, te: `నమస్కారం ${name}. ${month}: ${r(due)} ఇవ్వాలి, ${r(got)} వచ్చింది.` };
  // Nothing due: never ask them to pay. Paid more: say how much extra.
  const tail = balance > 0
    ? { en: `Balance ${r(balance)}. Please pay when you can.`, hi: `Baaki ${r(balance)}. Kripya jaldi de dijiye.`, mr: `बाकी ${r(balance)}. कृपया लवकर द्या.`, kn: `ಬಾಕಿ ${r(balance)}. ದಯವಿಟ್ಟು ಬೇಗ ಕೊಡಿ.`, ta: `பாக்கி ${r(balance)}. தயவுசெய்து விரைவில் செலுத்துங்கள்.`, te: `బాకీ ${r(balance)}. దయచేసి త్వరగా ఇవ్వండి.` }
    : balance < 0
      ? { en: `Nothing is due; you paid ${r(-balance)} extra. Thank you.`, hi: `Kuch baaki nahi; aapne ${r(-balance)} zyada diye. Dhanyavaad.`, mr: `काही बाकी नाही; तुम्ही ${r(-balance)} जास्त दिले. धन्यवाद.`, kn: `ಏನೂ ಬಾಕಿ ಇಲ್ಲ; ನೀವು ${r(-balance)} ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದೀರಿ. ಧನ್ಯವಾದ.`, ta: `பாக்கி இல்லை; நீங்கள் ${r(-balance)} கூடுதலாகக் கொடுத்தீர்கள். நன்றி.`, te: `బాకీ ఏమీ లేదు; మీరు ${r(-balance)} ఎక్కువ ఇచ్చారు. ధన్యవాదాలు.` }
      : { en: "Fully paid. Thank you.", hi: "Poora mil gaya. Dhanyavaad.", mr: "पूर्ण मिळाले. धन्यवाद.", kn: "ಪೂರ್ತಿ ಸಿಕ್ಕಿದೆ. ಧನ್ಯವಾದ.", ta: "முழுதும் கிடைத்தது. நன்றி.", te: "పూర్తిగా వచ్చింది. ధన్యవాదాలు." };
  return `${head[l] ?? head.en} ${tail[l] ?? tail.en}${by}`;
}

const OTHER_WAY = () => tr({ en: "Send another way", hi: "Dusre tareeke se bhejo", mr: "दुसऱ्या प्रकारे पाठवा", kn: "ಬೇರೆ ರೀತಿಯಲ್ಲಿ ಕಳುಹಿಸಿ", ta: "வேறு வழியில் அனுப்பு", te: "వేరే విధంగా పంపు" });

/** Asked once per person: their WhatsApp number, typed or picked from the phone's contacts. Saving also sends. */
export function WaNumberForm({ name, initial, onSave, onOther, onCancel, saveLabel, otherLabel }: { name: string; initial: string; onSave: (wa: string) => void; onOther: () => void; onCancel: () => void; saveLabel?: string; otherLabel?: string }) {
  const [text, setText] = useState(initial ? showNumber(initial) : "");
  const [bad, setBad] = useState(false);
  const save = (raw: string) => {
    const wa = waNumber(raw);
    if (!wa) { setBad(true); return; }
    onSave(wa);
  };
  const pick = async () => {
    try {
      const c = await pickContactNumber();
      if (!c) return;
      setText(c.phone);
      save(c.phone);
    } catch { /* picker closed */ }
  };
  return (
    <>
      <h2 className="v4-card-title"><span className="kind-badge tone-wa" style={{ width: 34, height: 34 }} aria-hidden="true"><Icon name="phone" size={18} /></span>
        {tr({ en: `${name}'s WhatsApp number`, hi: `${name} ka WhatsApp number`, mr: `${name} यांचा WhatsApp नंबर`, kn: `${name} ಅವರ WhatsApp ನಂಬರ್`, ta: `${name} அவர்களின் WhatsApp எண்`, te: `${name} గారి WhatsApp నంబర్` })}</h2>
      {canPickContact() && (
        <button className="v4-btn primary block" onClick={() => void pick()} data-testid="wa-pick">
          <Icon name="user" size={20} />{tr({ en: "Pick from contacts", hi: "Contacts se chuno", mr: "संपर्कांतून निवडा", kn: "ಸಂಪರ್ಕಗಳಿಂದ ಆರಿಸಿ", ta: "தொடர்புகளில் இருந்து தேர்ந்தெடு", te: "కాంటాక్ట్స్ నుండి ఎంచుకోండి" })}
        </button>
      )}
      <form onSubmit={(e) => { e.preventDefault(); save(text); }}>
        <label className="field">{tr({ en: "Or type the number", hi: "Ya number likho", mr: "किंवा नंबर लिहा", kn: "ಅಥವಾ ನಂಬರ್ ಬರೆಯಿರಿ", ta: "அல்லது எண்ணை எழுது", te: "లేదా నంబర్ రాయండి" })}
          <input type="tel" inputMode="tel" autoComplete="tel" value={text} placeholder="98765 43210" data-testid="wa-input"
            onChange={(e) => { setText(e.target.value); setBad(false); }} aria-invalid={bad} />
        </label>
        {bad && <p className="v4-fine error" role="alert">{tr({ en: "Enter a 10-digit mobile number.", hi: "10 ank ka mobile number likho.", mr: "10 अंकी मोबाईल नंबर लिहा.", kn: "10 ಅಂಕಿಯ ಮೊಬೈಲ್ ನಂಬರ್ ಬರೆಯಿರಿ.", ta: "10 இலக்க மொபைல் எண்ணை எழுதுங்கள்.", te: "10 అంకెల మొబైల్ నంబర్ రాయండి." })}</p>}
        <div className="v4-btn-row">
          <button type="submit" className="v4-btn primary" data-testid="wa-save"><Icon name="check" size={18} />{saveLabel ?? tr({ en: "Save and send", hi: "Save karke bhejo", mr: "जतन करून पाठवा", kn: "ಉಳಿಸಿ ಕಳುಹಿಸಿ", ta: "சேமித்து அனுப்பு", te: "సేవ్ చేసి పంపు" })}</button>
          <button type="button" className="v4-btn" onClick={onCancel}>{t("cancel")}</button>
        </div>
      </form>
      <button className="v4-link" onClick={onOther} data-testid="wa-other">{otherLabel ?? OTHER_WAY()}</button>
    </>
  );
}
