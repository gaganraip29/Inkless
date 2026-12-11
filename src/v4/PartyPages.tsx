// The pages for everyone who is not a monthly house or fee-payer (blueprint Screen 14, "adaptive actions"):
//   CustomerPage   a credit-book customer (Add credit, Got payment) or a job/vehicle (Add job, Got payment)
//   PayeePage      a person she has to pay (Paid, Still to pay)
//   SpendHeadPage  an expense head such as Ration: money spent, never a person
// MoneyOutCard is the "to pay / paid" list, also shown under a house she owes money to.
import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type Household, type LedgerEntry, type ScreenLang } from "../lib/types";
import { getUi, t, tr } from "../lib/i18n";
import { householdLabel } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { db, deleteLedger, liveServices, saveLedgerDraft, saveSpend, uid } from "../lib/db";
import { advancesIn, openObligations, paidOut, toPay } from "../lib/ledger";
import { iso, monthKey } from "../lib/dates";
import { nameKey, type ServiceJob } from "../lib/services";
import { SPEND_HEADS } from "../lib/categories";
import { recordsHref } from "../lib/records";
import { itemsLine } from "../lib/items";
import { timeOf, whenLabel } from "../lib/when";
import { Avatar, Icon, KindBadge, type IconName } from "./icons";
import { CreditPick, Toast, useGotPayment, useToast } from "./Work";

type Tr = Record<ScreenLang, string>;
const inr = (n: number) => `₹${formatINR(n)}`;
const BACK: Tr = { en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" };
const CANCEL: Tr = { en: "Cancel", hi: "Rehne do", mr: "रद्द", kn: "ರದ್ದು", ta: "ரத்து", te: "రద్దు" };
const SAVE: Tr = { en: "Save", hi: "Save karo", mr: "जतन करा", kn: "ಉಳಿಸಿ", ta: "சேமி", te: "సేవ్ చేయి" };
const AMOUNT: Tr = { en: "Amount (₹)", hi: "Rakam (₹)", mr: "रक्कम (₹)", kn: "ಮೊತ್ತ (₹)", ta: "தொகை (₹)", te: "మొత్తం (₹)" };
const NOTHING_YET: Tr = { en: "Nothing written yet.", hi: "Abhi kuch nahi likha.", mr: "अजून काही लिहिले नाही.", kn: "ಇನ್ನೂ ಏನೂ ಬರೆದಿಲ್ಲ.", ta: "இன்னும் எதுவும் எழுதவில்லை.", te: "ఇంకా ఏమీ రాయలేదు." };

/** One amount and Save/Cancel, inside a card (bigger than the one-line QuickAmount on Today). */
function AmountForm({ title, initial, onSave, onCancel, testid }: { title: string; initial?: number; onSave: (n: number) => Promise<void>; onCancel: () => void; testid: string }) {
  const [v, setV] = useState(initial ? String(initial) : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const n = Number(v.replace(/[^\d]/g, ""));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!(n > 0) || busy) return;
    setBusy(true); setErr(false);
    try { await onSave(n); } catch { setErr(true); } finally { setBusy(false); }
  };
  return (
    <form className="v4-card v4-amount-form" onSubmit={(e) => void submit(e)} data-testid={testid}>
      <label className="field">{title}
        <input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" autoFocus data-testid={`${testid}-amount`} placeholder="₹" />
      </label>
      {err && <p className="v4-note warn" role="alert"><Icon name="info" size={18} />{tr({ en: "Could not save. Nothing was changed.", hi: "Save nahi hua. Kuch nahi badla.", mr: "जतन झाले नाही. काही बदलले नाही.", kn: "ಉಳಿಸಲಾಗಲಿಲ್ಲ. ಏನೂ ಬದಲಾಗಿಲ್ಲ.", ta: "சேமிக்க முடியவில்லை. எதுவும் மாறவில்லை.", te: "సేవ్ కాలేదు. ఏమీ మారలేదు." })}</p>}
      <div className="v4-btn-row">
        <button type="submit" className="v4-btn primary" disabled={!(n > 0) || busy} data-testid={`${testid}-save`}><Icon name="check" size={20} />{tr(SAVE)}</button>
        <button type="button" className="v4-btn" onClick={onCancel}><Icon name="x" size={18} />{tr(CANCEL)}</button>
      </div>
    </form>
  );
}

/** The big figure at the top of a page, with what it is made of under it. */
function Hero({ kind, label, amount, stats, testid = "party-card" }: { kind: string; label: string; amount: number | null; stats: { label: string; value: number | null; testid: string }[]; testid?: string }) {
  return (
    // Centred, like the person page (reference screen 03): the label, the one number, then what it is made of.
    <section className={`v4-hero center ${kind === "in" ? "settled" : ""}`} data-testid={testid}>
      <p className="v4-hero-label">{label}</p>
      {/* Nothing recorded is not ₹0 (blueprint §5). */}
      {amount === null ? <p className="v4-hero-none" data-testid="party-total">{tr(NOTHING_YET)}</p> : <p className="v4-hero-amt" data-testid="party-total">{inr(amount)}</p>}
      {stats.length > 0 && (
        <div className="v4-hero-stats">
          {stats.map((s) => <div key={s.testid}><small>{s.label}</small><b data-testid={s.testid}>{s.value === null ? "—" : inr(s.value)}</b></div>)}
        </div>
      )}
    </section>
  );
}

function Action({ icon, kind, label, onClick, testid, open }: { icon?: IconName; kind?: string; label: string; onClick: () => void; testid: string; open?: boolean }) {
  return (
    <button className="v4-action" onClick={onClick} aria-expanded={open} data-testid={testid}>
      {kind ? <KindBadge kind={kind} size={42} /> : <span className="kind-badge tone-brand" style={{ width: 42, height: 42 }} aria-hidden="true"><Icon name={icon ?? "plus"} size={21} /></span>}
      {label}
    </button>
  );
}

// ------------------------------------------------------------------ customers and jobs

/** One money movement on a customer's or a job's page: udhaar/price given, or money received. */
type Move = { id: string; kind: "credit" | "job" | "in"; amount: number; date: string; time: string | null; what: string };

export function CustomerPage({ jobKey, credit, onAdd }: { jobKey: string; credit: boolean; onAdd: (credit: boolean, name: string) => void }) {
  const l = getUi();
  const all = useLiveQuery(() => liveServices(), [], [] as ServiceJob[]);
  const rows = all.filter((j) => nameKey(j.name) === jobKey);
  const { toast, pay, picking, pick, setPicking } = useGotPayment(credit, all);
  const [paying, setPaying] = useState(false);
  if (!rows.length) {
    return (
      <div className="v4-page" data-testid="customer-page">
        <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr(BACK)}</a>
        <div className="v4-empty">{tr({ en: "Nothing saved with this name.", hi: "Is naam se kuch nahi likha.", mr: "या नावाने काही नाही.", kn: "ಈ ಹೆಸರಿನಲ್ಲಿ ಏನೂ ಇಲ್ಲ.", ta: "இந்தப் பெயரில் எதுவும் இல்லை.", te: "ఈ పేరుతో ఏమీ లేదు." })}</div>
      </div>
    );
  }
  const name = rows[0].name;
  const given = rows.reduce((a, j) => a + (j.charged ?? 0), 0);
  const paid = rows.reduce((a, j) => a + (j.received ?? 0), 0);
  const left = Math.max(0, given - paid);
  const extra = given > 0 ? Math.max(0, paid - given) : 0;

  const givenWord: Tr = credit
    ? { en: "Credit given", hi: "Udhaar diya", mr: "उधारी दिली", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்த கடன்", te: "ఇచ్చిన అప్పు" }
    : { en: "Price", hi: "Keemat", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" };
  const paidWord: Tr = credit
    ? { en: "Paid back", hi: "Wapas mila", mr: "परत मिळाले", kn: "ವಾಪಸ್ ಸಿಕ್ಕಿದ್ದು", ta: "திரும்பக் கிடைத்தது", te: "తిరిగి వచ్చింది" }
    : { en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" };
  const leftWord: Tr = credit
    ? { en: "Credit still due", hi: "Udhaar baaki", mr: "उधारी बाकी", kn: "ಸಾಲ ಬಾಕಿ", ta: "கடன் பாக்கி", te: "అప్పు బాకీ" }
    : { en: "Still to get", hi: "Milna baaki", mr: "मिळायचे बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" };
  const hero = left > 0 ? { kind: "owed", label: tr(leftWord), amount: left }
    : extra > 0 ? { kind: "in", label: t("paidExtra"), amount: extra }
    : given > 0 ? { kind: "in", label: t("fullyPaid"), amount: 0 }
    : { kind: "in", label: tr(paidWord), amount: paid };

  const moves: Move[] = [];
  for (const j of rows) {
    const what = j.items?.length ? itemsLine(j.items) : ""; // the name is already the page title
    if (j.charged != null) moves.push({ id: `${j.id}c`, kind: credit ? "credit" : "job", amount: j.charged, date: j.date, time: timeOf(j), what });
    if (j.received != null) moves.push({ id: `${j.id}r`, kind: "in", amount: j.received, date: j.date, time: timeOf(j), what: "" });
  }
  moves.sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "") || b.id.localeCompare(a.id));
  const moveTitle = (m: Move) => m.kind === "in" ? tr(paidWord) : m.kind === "job" ? tr({ en: "Job done", hi: "Kaam hua", mr: "काम झाले", kn: "ಕೆಲಸ ಆಯ್ತು", ta: "வேலை முடிந்தது", te: "పని అయింది" }) : tr(givenWord);

  return (
    <div className="v4-page" data-testid="customer-page">
      <Toast text={toast} />
      <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr(BACK)}</a>
      <header className="v4-house-head">
        <Avatar name={name} size={64} kind={credit ? "person" : "job"} />
        <div>
          <h1>{name}</h1>
          <p>{credit
            ? tr({ en: "Customer · credit book", hi: "Grahak · udhaar khata", mr: "ग्राहक · उधारी वही", kn: "ಗ್ರಾಹಕ · ಸಾಲದ ಪುಸ್ತಕ", ta: "வாடிக்கையாளர் · கடன் புத்தகம்", te: "కస్టమర్ · అప్పుల పుస్తకం" })
            : tr({ en: "Job", hi: "Kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" })}</p>
        </div>
      </header>

      <Hero kind={hero.kind} label={hero.label} amount={hero.amount}
        stats={[{ label: tr(givenWord), value: given, testid: "given" }, { label: tr(paidWord), value: paid, testid: "received" }]} />

      <div className="v4-actions-grid two">
        <Action kind={credit ? "credit" : "job"} label={credit
          ? tr({ en: "Add credit", hi: "Udhaar likho", mr: "उधारी लिहा", kn: "ಸಾಲ ಬರೆಯಿರಿ", ta: "கடன் எழுது", te: "అప్పు రాయి" })
          : tr({ en: "Add job", hi: "Kaam jodo", mr: "काम जोडा", kn: "ಕೆಲಸ ಸೇರಿಸಿ", ta: "வேலை சேர்", te: "పని చేర్చు" })}
          onClick={() => onAdd(credit, name)} testid="add-credit" />
        <Action kind="in" label={tr({ en: "Got payment", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" })}
          onClick={() => { setPaying(!paying); setPicking(null); }} open={paying} testid="got-payment" />
      </div>
      {paying && (
        <AmountForm testid="got-form" initial={left || undefined} onCancel={() => setPaying(false)}
          title={tr({ en: `How much did ${name} give?`, hi: `${name} ne kitne diye?`, mr: `${name} यांनी किती दिले?`, kn: `${name} ಎಷ್ಟು ಕೊಟ್ಟರು?`, ta: `${name} எவ்வளவு கொடுத்தார்?`, te: `${name} ఎంత ఇచ్చారు?` })}
          onSave={async (n) => { await pay(name, n); setPaying(false); }} />
      )}
      {picking && <CreditPick picking={picking} onPick={(i) => void pick(i)} onCancel={() => setPicking(null)} />}

      <section className="v4-sec">
        <div className="v4-sec-head"><h2>{t("history")}</h2><span className="v4-pill muted">{moves.length}</span></div>
        <ul className="v4-list cards" data-testid="customer-moves">
          {moves.map((m) => (
            <li key={m.id}>
              <div className="v4-row">
                <KindBadge kind={m.kind} size={40} />
                <span className="v4-row-main">
                  <span className="v4-row-title">{moveTitle(m)}</span>
                  <span className="v4-row-sub">{[m.what, whenLabel(m.date, m.time, l)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className={`amt ${m.kind === "in" ? "in" : m.kind === "credit" ? "owed" : ""}`}>{m.kind === "in" ? "+" : ""}{inr(m.amount)}</span>
              </div>
            </li>
          ))}
        </ul>
        <p className="v4-fine"><a className="v4-link" href={recordsHref({ party: `job:${jobKey}` })}>{tr({ en: "See all entries", hi: "Sab entries dekho", mr: "सगळ्या नोंदी पाहा", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳನ್ನು ನೋಡಿ", ta: "எல்லாப் பதிவுகளையும் பார்", te: "అన్ని నమోదులు చూడండి" })} ›</a></p>
      </section>

      <details className="v4-fold" open>
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="info" size={19} /></span>{t("howCalculated")}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <dl className="v4-calc" data-testid="formula">
            <dt>{tr(givenWord)}</dt><dd>{inr(given)}</dd>
            <dt>{tr(paidWord)} <small className="v4-calc-why">{tr(LESS)}</small></dt><dd className="out">− {inr(paid)}</dd>
            <dt className="tot">{hero.label}</dt><dd className="tot">{inr(left || extra)}</dd>
          </dl>
          {credit && <p className="v4-fine">{tr({ en: "Money he gives back clears the oldest credit first.", hi: "Jo paise wapas milte hain, woh pehle sabse purana udhaar chukaate hain.", mr: "परत मिळालेले पैसे आधी सगळ्यात जुनी उधारी फेडतात.", kn: "ವಾಪಸ್ ಬಂದ ಹಣ ಮೊದಲು ಹಳೆಯ ಸಾಲವನ್ನು ತೀರಿಸುತ್ತದೆ.", ta: "திரும்ப வரும் பணம் முதலில் பழைய கடனை அடைக்கும்.", te: "తిరిగి వచ్చిన డబ్బు ముందు పాత అప్పును తీరుస్తుంది." })}</p>}
        </div>
      </details>
    </div>
  );
}

const LESS: Tr = { en: "(reduces)", hi: "(ghatta hai)", mr: "(कमी होते)", kn: "(ಕಡಿಮೆ ಆಗುತ್ತದೆ)", ta: "(குறையும்)", te: "(తగ్గుతుంది)" };

// ------------------------------------------------------------------ money she pays out

/** "To pay / paid" with one person: what she still owes them, and every payment. Also under a house she owes. */
export function MoneyOutCard({ h, spend = false }: { h: Household; spend?: boolean }) {
  const l = getUi();
  const ledger = useLiveQuery(() => db.ledger.where("party_id").equals(h.id).toArray(), [h.id], [] as LedgerEntry[]);
  const [form, setForm] = useState<"obligation" | "payment_out" | null>(null);
  const [toast, say] = useToast();
  const open = openObligations(ledger, h.id);
  const rows = ledger.filter((r) => !r.deleted).sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "") || b.created_at.localeCompare(a.created_at));
  const save = async (n: number) => {
    if (!form) return;
    if (spend) await saveSpend(h.id.replace(/^spend-/, ""), h.display_name, n, iso(new Date()), l);
    else await saveLedgerDraft({ id: uid("l"), kind: form, party_id: h.id, new_party_name: null, amount: n, date: iso(new Date()), label: "", settles: form === "payment_out" && open.length === 1 ? open[0].o.id : null, raw_text: "(added by hand)", language: l, source: "manual" });
    setForm(null);
    say(t("saved"));
  };
  const toPayWord: Tr = { en: "To pay", hi: "Dena hai", mr: "द्यायचे आहे", kn: "ಕೊಡಬೇಕು", ta: "கொடுக்க வேண்டும்", te: "ఇవ్వాలి" };
  const paidWord: Tr = spend ? { en: "Spent", hi: "Kharch kiya", mr: "खर्च केला", kn: "ಖರ್ಚು ಮಾಡಿದ್ದು", ta: "செலவு செய்தது", te: "ఖర్చు చేసింది" }
    : { en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" };
  const owesTitle: Tr = { en: "Money you owe them", hi: "Inhe dena hai", mr: "यांना द्यायचे आहे", kn: "ಇವರಿಗೆ ಕೊಡಬೇಕು", ta: "இவருக்குத் தர வேண்டும்", te: "వీరికి ఇవ్వాలి" };

  const formEl = form && (
    <AmountForm testid="money-out-form" onCancel={() => setForm(null)} onSave={save}
      title={form === "obligation" ? tr(toPayWord) + " · " + tr(AMOUNT) : tr(paidWord) + " · " + tr(AMOUNT)} />
  );
  // A house with nothing owed to it: one quiet button, not an empty section.
  if (!rows.length && !spend && !form && isEmployer(h)) {
    return (
      <div className="v4-moneyout-empty">
        <Toast text={toast} />
        <button className="v4-btn" onClick={() => setForm("obligation")} data-testid="add-to-pay"><KindBadge kind="to_pay" size={30} />{tr(owesTitle)}</button>
      </div>
    );
  }
  return (
    <section className="v4-sec" data-testid="money-out">
      <Toast text={toast} />
      <div className="v4-sec-head"><h2>{spend ? tr({ en: "Spending", hi: "Kharcha", mr: "खर्च", kn: "ಖರ್ಚು", ta: "செலவு", te: "ఖర్చు" }) : tr({ en: "To pay / paid", hi: "Dena hai / diya", mr: "द्यायचे / दिले", kn: "ಕೊಡಬೇಕಾದ್ದು / ಕೊಟ್ಟಿದ್ದು", ta: "கொடுக்க வேண்டியது / கொடுத்தது", te: "ఇవ్వాల్సింది / ఇచ్చింది" })}</h2></div>
      <div className={`v4-actions-grid ${spend ? "one" : "two"}`}>
        {!spend && <Action kind="to_pay" label={tr({ en: "Add money to pay", hi: "Dena hai likho", mr: "द्यायचे लिहा", kn: "ಕೊಡಬೇಕಾದ್ದು ಬರೆಯಿರಿ", ta: "தர வேண்டியதை எழுது", te: "ఇవ్వాల్సింది రాయి" })} onClick={() => setForm(form === "obligation" ? null : "obligation")} open={form === "obligation"} testid="add-to-pay" />}
        <Action kind="paid" label={spend ? tr({ en: "Add spending", hi: "Kharcha likho", mr: "खर्च लिहा", kn: "ಖರ್ಚು ಬರೆಯಿರಿ", ta: "செலவு எழுது", te: "ఖర్చు రాయి" }) : tr({ en: "Add money paid", hi: "Diya likho", mr: "दिले लिहा", kn: "ಕೊಟ್ಟಿದ್ದು ಬರೆಯಿರಿ", ta: "கொடுத்ததை எழுது", te: "ఇచ్చింది రాయి" })} onClick={() => setForm(form === "payment_out" ? null : "payment_out")} open={form === "payment_out"} testid="add-paid" />
      </div>
      {formEl}
      {form === "payment_out" && !spend && open.length === 1 && <p className="v4-fine">{tr({ en: "Counts against", hi: "Is bakaya mein judega", mr: "या बाकीत धरले जाईल", kn: "ಇದರಿಂದ ಕಳೆಯಲಾಗುತ್ತದೆ", ta: "இதிலிருந்து கழிக்கப்படும்", te: "దీని నుండి తగ్గుతుంది" })}: {inr(open[0].left)}</p>}
      {rows.length === 0 ? <div className="v4-empty">{tr(NOTHING_YET)}</div> : (
        <ul className="v4-list cards" data-testid="money-out-list">
          {rows.map((r) => {
            const st = open.find((s) => s.o.id === r.id);
            const sub = [r.items?.length ? itemsLine(r.items) : "", whenLabel(r.date, r.time ?? null, l),
              r.kind === "obligation" ? (st ? `${tr({ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" })} ${inr(st.left)}` : tr({ en: "cleared", hi: "chuka diya", mr: "फेडले", kn: "ತೀರಿಸಲಾಗಿದೆ", ta: "அடைக்கப்பட்டது", te: "తీర్చారు" })) : ""].filter(Boolean).join(" · ");
            return (
              <li key={r.id}>
                <div className="v4-row">
                  <KindBadge kind={r.kind === "obligation" ? "to_pay" : "paid"} size={40} />
                  <span className="v4-row-main">
                    <span className="v4-row-title">{r.kind === "obligation" ? tr(toPayWord) : tr(paidWord)}</span>
                    <span className="v4-row-sub">{sub}</span>
                  </span>
                  <span className={`amt ${r.kind === "obligation" ? "owed" : "out"}`}>{r.kind === "obligation" ? "" : "−"}{inr(r.amount)}</span>
                  <button className="v4-icon-btn" onClick={() => void deleteLedger(r.id)} aria-label={`${tr({ en: "Delete", hi: "Hatao", mr: "काढा", kn: "ಅಳಿಸಿ", ta: "நீக்கு", te: "తొలగించు" })} ${inr(r.amount)}`} data-testid="money-out-delete"><Icon name="trash" size={19} /></button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

/** Someone she has to pay: what is left to pay comes first (blueprint: "Record amount paid, Check remaining amount"). */
export function PayeePage({ h }: { h: Household }) {
  const l = getUi();
  const ledger = useLiveQuery(() => db.ledger.where("party_id").equals(h.id).toArray(), [h.id], [] as LedgerEntry[]);
  const entries = useLiveQuery(() => db.entries.where("household_id").equals(h.id).toArray(), [h.id], []);
  const tp = toPay(ledger, h.id);
  const po = paidOut(ledger, h.id);
  const ai = advancesIn(entries, h.id);
  const settled = tp.recorded && tp.left === 0;
  return (
    <div className="v4-page" data-testid="payee-page">
      <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr(BACK)}</a>
      <header className="v4-house-head">
        <Avatar name={h.display_name} size={64} kind="person" />
        <div>
          <h1>{householdLabel(h, l)}</h1>
          <p>{tr({ en: "Someone you pay", hi: "Jinhe aap dete hain", mr: "ज्यांना तुम्ही देता", kn: "ನೀವು ಹಣ ಕೊಡುವವರು", ta: "நீங்கள் பணம் தருபவர்", te: "మీరు డబ్బు ఇచ్చేవారు" })}</p>
        </div>
      </header>
      <Hero kind={settled ? "in" : "owed"} amount={tp.recorded ? tp.left : null}
        label={settled ? tr({ en: "All paid", hi: "Sab de diya", mr: "सगळे दिले", kn: "ಎಲ್ಲಾ ಕೊಟ್ಟಾಯ್ತು", ta: "எல்லாம் கொடுத்தாயிற்று", te: "అంతా ఇచ్చేశారు" }) : tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಕೊಡಲು ಬಾಕಿ", ta: "கொடுக்க மீதம்", te: "ఇవ్వాల్సింది మిగిలింది" })}
        stats={[{ label: tr({ en: "Owed in all", hi: "Kul dena tha", mr: "एकूण द्यायचे", kn: "ಒಟ್ಟು ಕೊಡಬೇಕಾದ್ದು", ta: "மொத்தம் தர வேண்டியது", te: "మొత్తం ఇవ్వాల్సింది" }), value: tp.recorded ? tp.owed : null, testid: "owed" },
          { label: tr({ en: "Already paid", hi: "Diya ja chuka", mr: "आधीच दिले", kn: "ಈಗಾಗಲೇ ಕೊಟ್ಟಿದ್ದು", ta: "ஏற்கனவே கொடுத்தது", te: "ఇప్పటికే ఇచ్చింది" }), value: po.recorded ? po.total : null, testid: "paid" }]} />
      {ai.recorded && <p className="v4-note"><KindBadge kind="in" size={26} />{tr({ en: "Received from them", hi: "Unse mila", mr: "त्यांच्याकडून मिळाले", kn: "ಅವರಿಂದ ಸಿಕ್ಕಿದ್ದು", ta: "அவர்களிடமிருந்து கிடைத்தது", te: "వారి నుండి వచ్చింది" })}: {inr(ai.total)}</p>}
      <MoneyOutCard h={h} />
    </div>
  );
}

/** An expense head (Ration, Rent…): what was spent, this month first. Never a person. */
export function SpendHeadPage({ h }: { h: Household }) {
  const ledger = useLiveQuery(() => db.ledger.where("party_id").equals(h.id).toArray(), [h.id], [] as LedgerEntry[]);
  const head = SPEND_HEADS.find((x) => `spend-${x.id}` === h.id);
  const month = monthKey(new Date());
  const spent = paidOut(ledger, h.id, month);
  const ever = paidOut(ledger, h.id);
  return (
    <div className="v4-page" data-testid="spend-page">
      <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr(BACK)}</a>
      <header className="v4-house-head">
        <span className="kind-badge tone-out" style={{ width: 60, height: 60 }} aria-hidden="true"><Icon name={(head?.icon ?? "coins") as IconName} size={30} /></span>
        <div>
          <h1>{head ? tr(head.name) : h.display_name}</h1>
          <p>{tr({ en: "Your spending", hi: "Aapka kharcha", mr: "तुमचा खर्च", kn: "ನಿಮ್ಮ ಖರ್ಚು", ta: "உங்கள் செலவு", te: "మీ ఖర్చు" })}</p>
        </div>
      </header>
      <Hero kind="out" amount={spent.recorded ? spent.total : null} testid="spend-card"
        label={tr({ en: "Spent this month", hi: "Is mahine kharch", mr: "या महिन्यात खर्च", kn: "ಈ ತಿಂಗಳ ಖರ್ಚು", ta: "இந்த மாதச் செலவு", te: "ఈ నెల ఖర్చు" })}
        stats={ever.recorded ? [{ label: tr({ en: "All time", hi: "Ab tak kul", mr: "आतापर्यंत एकूण", kn: "ಇಲ್ಲಿಯವರೆಗೆ ಒಟ್ಟು", ta: "இதுவரை மொத்தம்", te: "ఇప్పటివరకు మొత్తం" }), value: ever.total, testid: "spent-all" }] : []} />
      <MoneyOutCard h={h} spend />
    </div>
  );
}
