// The parts of the screens that depend on her kind of work (lib/categories.ts). Today shows one card per kind
// of work she picked, in the order she picked them; nothing else is added.
//   salary  Today's work: one "Done" per house (in Today.tsx itself)
//   fees    This month: who has not paid yet, one "Got" per name
//   jobs    Add job + today's jobs
//   credit  Add credit + who owes the most, one "Got" per customer
//   spend   One tap per head (Ration, Rent…) and an amount
import { fmtTime, timeOf, whenLabel } from "../lib/when";
import { itemsLine } from "../lib/items";
import { openEntries, planPayback, type OpenEntry } from "../lib/payback";
import { useState, type FormEvent } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Household, ScreenLang, Worker } from "../lib/types";
import { isEmployer } from "../lib/types";
import { getUi, tr } from "../lib/i18n";
import { addPayment, db, liveServices, deleteLedger, deletePayment, entriesForMonth, paymentsForMonth, saveServiceBatch, saveSpend, uid } from "../lib/db";
import { iso, monthKey } from "../lib/dates";
import { computePayday } from "../lib/payday";
import { householdLabel } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { categoriesOf, categoryOf, creditByCustomer, PARTY, SPEND_HEADS, spendPartyId, type Engine, type PartyKind } from "../lib/categories";
import { nameKey, type ServiceJob } from "../lib/services";
import { tone } from "../lib/speech";
import { haptic } from "../lib/haptics";
import { Avatar, Icon, type IconName } from "./icons";

type Tr = Record<ScreenLang, string>;
const inr = (n: number) => `₹${formatINR(n)}`;

/** Her kinds of work, in the order she picked them, each once. */
export function enginesInOrder(w: Pick<Worker, "categories"> | null | undefined): Engine[] {
  return [...new Set(categoriesOf(w).map((c) => categoryOf(c).engine))];
}

/** The party word for one engine: "Tenants" for a PG owner, "Students" for a tutor… */
export function partyFor(w: Pick<Worker, "categories"> | null | undefined, e: Engine): PartyKind {
  const c = categoriesOf(w).map(categoryOf).find((x) => x.engine === e);
  return c?.party ?? (e === "fees" ? "student" : e === "jobs" || e === "credit" ? "customer" : e === "spend" ? "expense" : "house");
}

export const isSpendParty = (h: Household) => h.id.startsWith("spend-");

/** Houses she works at vs. people who pay her a monthly fee. With only one of the two kinds of work, every
 *  household is that kind (older records have no `collect` mark). Nothing she saved is ever hidden. */
export function splitParties(households: Household[], engines: Engine[]): { salary: Household[]; fees: Household[] } {
  const employers = households.filter(isEmployer);
  const hasSalary = engines.includes("salary"), hasFees = engines.includes("fees");
  const isFee = (h: Household) => hasFees && (h.collect === true || !hasSalary);
  return { fees: employers.filter(isFee), salary: employers.filter((h) => !isFee(h)) };
}

/** A small "Got / Spent" button that opens an amount box in place. */
export function QuickAmount({ label, initial, onSave, testid, icon = "plus" }: { label: string; initial?: number; onSave: (n: number) => Promise<void>; testid: string; icon?: IconName }) {
  const [open, setOpen] = useState(false);
  const [v, setV] = useState("");
  const [busy, setBusy] = useState(false);
  const n = Number(v.replace(/[^\d]/g, ""));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!(n > 0) || busy) return;
    setBusy(true);
    try { await onSave(n); setOpen(false); } finally { setBusy(false); }
  };
  if (!open) return <button className="v4-done" onClick={() => { setV(initial ? String(initial) : ""); setOpen(true); }} data-testid={testid}><Icon name={icon} size={20} />{label}</button>;
  return (
    <form className="v4-quick" onSubmit={(e) => void submit(e)}>
      <span className="v4-quick-rs" aria-hidden="true">₹</span>
      <input value={v} onChange={(e) => setV(e.target.value)} inputMode="numeric" autoFocus aria-label={label} data-testid={`${testid}-amount`} />
      <button type="submit" className="v4-done" disabled={!(n > 0) || busy} data-testid={`${testid}-save`}><Icon name="check" size={20} />OK</button>
      <button type="button" className="v4-undo" onClick={() => setOpen(false)} aria-label={tr({ en: "Cancel", hi: "Rehne do", mr: "रद्द", kn: "ರದ್ದು", ta: "ரத்து", te: "రద్దు" })}><Icon name="x" size={18} /></button>
    </form>
  );
}

export function Toast({ text }: { text: string }) {
  return text ? <div className="toast" role="status">{text}</div> : null;
}
export function useToast(): [string, (s: string) => void] {
  const [t, setT] = useState("");
  return [t, (s: string) => { setT(s); tone("saved"); haptic("success"); setTimeout(() => setT(""), 2200); }];
}

// ---------------------------------------------------------------- fees: PG rent, tuition, gym, school van

export function FeesCard({ parties, party }: { parties: Household[]; party: PartyKind }) {
  const l = getUi();
  const now = new Date();
  const month = monthKey(now);
  const entries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const payments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const [toast, say] = useToast();
  const [last, setLast] = useState<string | null>(null);
  const rows = parties.map((h) => ({ h, p: computePayday(h, entries, month, payments) }))
    .sort((a, b) => (b.p.pending > 0 ? 1 : 0) - (a.p.pending > 0 ? 1 : 0) || a.h.created_at.localeCompare(b.h.created_at));
  const paid = rows.filter((r) => r.p.pending === 0 && r.p.due > 0).length;
  const got = async (h: Household, said: number, due: number) => {
    // More than was due this month: what was due is saved, and she is told.
    const n = due > 0 && said > due ? due : said;
    const p = await addPayment({ household_id: h.id, pay_month: month, date: iso(now), amount: n, note: "tap" });
    if (n < said) {
      say(tr({ en: `${h.display_name}: only ${inr(due)} was due, saved ${inr(due)}`, hi: `${h.display_name} ka sirf ${inr(due)} banta tha: ${inr(due)} likha`, mr: `${h.display_name}: फक्त ${inr(due)} बाकी होते, ${inr(due)} लिहिले`, kn: `${h.display_name}: ${inr(due)} ಮಾತ್ರ ಬಾಕಿ ಇತ್ತು, ${inr(due)} ಬರೆದೆ`, ta: `${h.display_name}: ${inr(due)} மட்டுமே பாக்கி, ${inr(due)} எழுதினேன்`, te: `${h.display_name}: ${inr(due)} మాత్రమే బాకీ, ${inr(due)} రాశాను` }));
      setLast(p.id);
      return;
    }
    say(tr({ en: `Saved: got ${inr(n)} from ${h.display_name}`, hi: `Save hua: ${h.display_name} se ${inr(n)} mila`, mr: `जतन: ${h.display_name} कडून ${inr(n)} मिळाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${h.display_name} ಅವರಿಂದ ${inr(n)} ಸಿಕ್ಕಿತು`, ta: `சேமிக்கப்பட்டது: ${h.display_name} இடமிருந்து ${inr(n)} கிடைத்தது`, te: `సేవ్ అయింది: ${h.display_name} నుండి ${inr(n)} వచ్చింది` }));
    setLast(p.id);
  };
  return (
    <section className="v4-card" aria-labelledby="fees-h" data-testid="fees-card">
      <Toast text={toast} />
      <div className="v4-sec-head">
        <h2 id="fees-h">{tr(PARTY[party].many)}</h2>
        {rows.length > 0 && <span className="v4-pill brand">{tr({ en: `${paid}/${rows.length} paid`, hi: `${paid}/${rows.length} diye`, mr: `${paid}/${rows.length} दिले`, kn: `${paid}/${rows.length} ಕೊಟ್ಟರು`, ta: `${paid}/${rows.length} செலுத்தினர்`, te: `${paid}/${rows.length} చెల్లించారు` })}</span>}
      </div>
      <ul className="v4-list v4-today" data-testid="fees-list">
        {rows.map(({ h, p }) => (
          <li key={h.id} className="v4-today-row" data-testid={`fee-${h.id}`}>
            <Avatar name={h.display_name} />
            <div className="v4-row-main">
              <a className="v4-row-title" href={`#/people/${encodeURIComponent(h.id)}`}>{householdLabel(h, l)}</a>
              <span className="v4-row-sub">{p.pending > 0
                ? tr({ en: `${inr(p.pending)} due`, hi: `${inr(p.pending)} baaki`, mr: `${inr(p.pending)} बाकी`, kn: `${inr(p.pending)} ಬಾಕಿ`, ta: `${inr(p.pending)} பாக்கி`, te: `${inr(p.pending)} బాకీ` })
                : p.due > 0 ? tr({ en: "Paid this month", hi: "Is mahine diya", mr: "या महिन्याचे दिले", kn: "ಈ ತಿಂಗಳು ಕೊಟ್ಟಿದ್ದಾರೆ", ta: "இந்த மாதம் செலுத்தினர்", te: "ఈ నెల చెల్లించారు" })
                  : tr({ en: "No monthly amount set", hi: "Mahine ki rakam nahi likhi", mr: "महिन्याची रक्कम नाही", kn: "ತಿಂಗಳ ಮೊತ್ತ ಇಲ್ಲ", ta: "மாதத் தொகை இல்லை", te: "నెల మొత్తం లేదు" })}</span>
            </div>
            {p.pending > 0
              ? <QuickAmount label={tr({ en: "Got", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿತು", ta: "கிடைத்தது", te: "వచ్చింది" })} initial={p.pending} onSave={(n) => got(h, n, p.pending)} testid="fee-got" icon="check" />
              : p.due > 0 ? <span className="v4-done is-done"><Icon name="check" size={20} />{tr({ en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟರು", ta: "செலுத்தினர்", te: "చెల్లించారు" })}</span> : null}
          </li>
        ))}
        {!rows.length && <li className="v4-empty">{tr({ en: "Nobody added yet. Add them on the second tab.", hi: "Abhi koi nahi joda. Doosre tab mein jodiye.", mr: "अजून कोणी जोडले नाही. दुसऱ्या टॅबमध्ये जोडा.", kn: "ಇನ್ನೂ ಯಾರನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ಎರಡನೇ ಟ್ಯಾಬ್‌ನಲ್ಲಿ ಸೇರಿಸಿ.", ta: "இன்னும் யாரும் சேர்க்கப்படவில்லை. இரண்டாவது தாவலில் சேருங்கள்.", te: "ఇంకా ఎవరినీ చేర్చలేదు. రెండో ట్యాబ్‌లో చేర్చండి." })}</li>}
      </ul>
      {last && <p className="v4-fine"><button className="v4-text-btn" onClick={() => { void deletePayment(last); setLast(null); }} data-testid="fee-undo">{tr({ en: "Undo last", hi: "Pichhla wapas lo", mr: "शेवटचे परत घ्या", kn: "ಕೊನೆಯದು ರದ್ದು", ta: "கடைசியைத் திரும்பப் பெறு", te: "చివరిది రద్దు" })}</button></p>}
    </section>
  );
}

// ---------------------------------------------------------------- jobs (garage, electrician, laundry) and credit (kirana, shop)

type Picking = { name: string; amount: number; open: OpenEntry[] };

/** "Mila" for jobs and the credit book, from Today and from a customer's page alike. On the credit book it works like
 *  saying it: more than he owes saves what he owes; part of it, with several udhaar open, asks which one it is for. */
export function useGotPayment(credit: boolean, all: ServiceJob[]) {
  const [toast, say] = useToast();
  const [picking, setPicking] = useState<Picking | null>(null);
  const save = async (name: string, n: number, settles: string[]) => {
    await saveServiceBatch({ id: uid("job"), date: iso(new Date()), raw: "(tap)", language: getUi(), ...(credit ? { credit: true } : {}), rows: [{ name, charged: null, received: n, unspecified: null, ...(settles.length ? { settles } : {}) }] });
  };
  const pay = async (name: string, n: number) => {
    const open = credit ? openEntries(all, name) : [];
    const before = open.reduce((a, e) => a + e.left, 0);
    if (credit && before > 0 && n > before) {
      await save(name, before, open.map((e) => e.id));
      say(tr({ en: `${name} owed only ${inr(before)}: saved ${inr(before)}`, hi: `${name} pe sirf ${inr(before)} baaki tha: ${inr(before)} likha`, mr: `${name} यांच्याकडे फक्त ${inr(before)} बाकी होते: ${inr(before)} लिहिले`, kn: `${name} ಅವರಿಂದ ${inr(before)} ಮಾತ್ರ ಬಾಕಿ ಇತ್ತು: ${inr(before)} ಬರೆದೆ`, ta: `${name} இடம் ${inr(before)} மட்டுமே பாக்கி: ${inr(before)} எழுதினேன்`, te: `${name} నుండి ${inr(before)} మాత్రమే బాకీ: ${inr(before)} రాశాను` }));
      return;
    }
    if (credit && open.length > 1 && n < before) { setPicking({ name, amount: n, open }); return; }
    await save(name, n, planPayback(n, open).cleared.map((c) => c.id));
    say(tr({ en: `Saved: got ${inr(n)} from ${name}`, hi: `Save hua: ${name} se ${inr(n)} mila`, mr: `जतन: ${name} कडून ${inr(n)} मिळाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${name} ಅವರಿಂದ ${inr(n)} ಸಿಕ್ಕಿತು`, ta: `சேமிக்கப்பட்டது: ${name} இடமிருந்து ${inr(n)} கிடைத்தது`, te: `సేవ్ అయింది: ${name} నుండి ${inr(n)} వచ్చింది` }));
  };
  const pick = async (i: number | "all") => {
    if (!picking) return;
    const { name, amount, open } = picking;
    setPicking(null);
    await save(name, amount, planPayback(amount, open, i === "all" ? [] : [open[i].id]).cleared.map((c) => c.id));
    say(tr({ en: `Saved: got ${inr(amount)} from ${name}`, hi: `Save hua: ${name} se ${inr(amount)} mila`, mr: `जतन: ${name} कडून ${inr(amount)} मिळाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${name} ಅವರಿಂದ ${inr(amount)} ಸಿಕ್ಕಿತು`, ta: `சேமிக்கப்பட்டது: ${name} இடமிருந்து ${inr(amount)} கிடைத்தது`, te: `సేవ్ అయింది: ${name} నుండి ${inr(amount)} వచ్చింది` }));
  };
  return { toast, pay, picking, pick, setPicking };
}

/** Which udhaar a part payment is for: each open one, or all of them oldest first. */
export function CreditPick({ picking, onPick, onCancel }: { picking: Picking; onPick: (i: number | "all") => void; onCancel: () => void }) {
  return (
    <div className="v4-pick" role="group" data-testid="credit-pick" aria-label={tr({ en: "Which credit is it for?", hi: "Kis udhaar ke liye?", mr: "कोणत्या उधारीसाठी?", kn: "ಯಾವ ಸಾಲಕ್ಕೆ?", ta: "எந்தக் கடனுக்கு?", te: "ఏ అప్పుకు?" })}>
        <p className="v4-pick-q">{tr({ en: `${inr(picking.amount)}: which credit is it for?`, hi: `${inr(picking.amount)} kis udhaar ke liye?`, mr: `${inr(picking.amount)} कोणत्या उधारीसाठी?`, kn: `${inr(picking.amount)} ಯಾವ ಸಾಲಕ್ಕೆ?`, ta: `${inr(picking.amount)} எந்தக் கடனுக்கு?`, te: `${inr(picking.amount)} ఏ అప్పుకు?` })}</p>
        {picking.open.map((e, i) => (
          <button key={e.id} className="v4-btn" onClick={() => onPick(i)} data-testid="credit-pick-one">
            <span>{whenLabel(e.date, e.time ?? null, getUi())}</span>
            <span className="v4-pick-what">{e.items?.length ? itemsLine(e.items) : ""}</span>
            <strong>{inr(e.left)}</strong>
          </button>
        ))}
        <button className="v4-btn" onClick={() => onPick("all")} data-testid="credit-pick-all">{tr({ en: "All, oldest first", hi: "Sab, purane pehle", mr: "सगळे, जुने आधी", kn: "ಎಲ್ಲಾ, ಹಳೆಯದು ಮೊದಲು", ta: "எல்லாம், பழையது முதலில்", te: "అన్నీ, పాతవి ముందు" })}</button>
        <button className="v4-link" onClick={onCancel}>{tr({ en: "Cancel", hi: "Rehne do", mr: "रद्द", kn: "ರದ್ದು", ta: "ரத்து", te: "రద్దు" })}</button>
      </div>
  );
}

export function JobsCard({ engine, onAdd }: { engine: "jobs" | "credit"; onAdd: () => void }) {
  const today = iso(new Date());
  const all = useLiveQuery(() => liveServices(), [], []);
  const todays = all.filter((j) => j.date === today);
  const owe = creditByCustomer(all).filter((c) => c.left > 0);
  // The last udhaar each one took: what and when ("2 × Bun maska · 1 × Chai · 11 Dec, 5:00 pm").
  const lastCredit = (key: string) => all.filter((j) => j.charged != null && nameKey(j.name) === key)
    .sort((a, b) => b.date.localeCompare(a.date) || (timeOf(b) ?? "").localeCompare(timeOf(a) ?? "") || b.id.localeCompare(a.id))[0];
  const lastLine = (key: string) => {
    const j = lastCredit(key);
    if (!j) return "";
    const t = timeOf(j);
    return [j.items?.length ? itemsLine(j.items) : "", whenLabel(j.date, t, getUi())].filter(Boolean).join(" · ");
  };
  const credit = engine === "credit";
  const { toast, pay, picking, pick, setPicking } = useGotPayment(credit, all);
  const head: Tr = credit
    ? { en: "Credit book", hi: "Udhaar khata", mr: "उधारी वही", kn: "ಸಾಲದ ಪುಸ್ತಕ", ta: "கடன் புத்தகம்", te: "అప్పుల పుస్తకం" }
    : { en: "Today's jobs", hi: "Aaj ke kaam", mr: "आजची कामे", kn: "ಇವತ್ತಿನ ಕೆಲಸಗಳು", ta: "இன்றைய வேலைகள்", te: "ఈరోజు పనులు" };
  return (
    <section className="v4-card" aria-labelledby={`${engine}-h`} data-testid={`${engine}-card`}>
      <Toast text={toast} />
      <div className="v4-sec-head"><h2 id={`${engine}-h`}>{tr(head)}</h2></div>
      <button className="v4-btn primary block" onClick={onAdd} data-testid="add-job">
        <Icon name="plus" size={22} />{credit
          ? tr({ en: "Write credit or payment", hi: "Udhaar ya payment likho", mr: "उधारी किंवा पैसे लिहा", kn: "ಸಾಲ ಅಥವಾ ಹಣ ಬರೆಯಿರಿ", ta: "கடன் அல்லது பணம் எழுது", te: "అప్పు లేదా డబ్బు రాయి" })
          : tr({ en: "Add job", hi: "Kaam jodo", mr: "काम जोडा", kn: "ಕೆಲಸ ಸೇರಿಸಿ", ta: "வேலை சேர்", te: "పని చేర్చు" })}
      </button>
      {credit ? (
        <>
          <p className="v4-label" style={{ margin: "14px 0 4px" }}>{tr({ en: "Who owes you", hi: "Kiska udhaar baaki", mr: "कोणाची उधारी बाकी", kn: "ಯಾರು ಸಾಲ ಕೊಡಬೇಕು", ta: "யார் கடன் தர வேண்டும்", te: "ఎవరు అప్పు ఇవ్వాలి" })}</p>
          <ul className="v4-list v4-today" data-testid="credit-list">
            {owe.slice(0, 6).map((c) => (
              <li key={c.key} className="v4-today-row">
                <Avatar name={c.name} kind="person" />
                <div className="v4-row-main">
                  <a className="v4-row-title" href={`#/people/job/${encodeURIComponent(c.key)}`}>{c.name}</a>
                  <span className="v4-row-sub amt owed">{inr(c.left)}</span>
                  {lastLine(c.key) && <span className="v4-row-sub" data-testid="credit-items">{lastLine(c.key)}</span>}
                </div>
                <QuickAmount label={tr({ en: "Got", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿತು", ta: "கிடைத்தது", te: "వచ్చింది" })} initial={c.left} onSave={(n) => pay(c.name, n)} testid="credit-got" icon="check" />
                {picking?.name === c.name && <CreditPick picking={picking} onPick={(i) => void pick(i)} onCancel={() => setPicking(null)} />}
              </li>
            ))}
            {!owe.length && <li className="v4-empty">{tr({ en: "Nobody owes you money.", hi: "Kisi ka udhaar baaki nahi.", mr: "कोणाची उधारी बाकी नाही.", kn: "ಯಾರೂ ಸಾಲ ಕೊಡಬೇಕಿಲ್ಲ.", ta: "யாரும் கடன் தர வேண்டியதில்லை.", te: "ఎవరూ అప్పు ఇవ్వాల్సింది లేదు." })}</li>}
          </ul>
        </>
      ) : (
        <ul className="v4-list plain" data-testid="jobs-today" style={{ marginTop: 10 }}>
          {todays.map((j) => (
            <li key={j.id}>
              <div className="v4-row">
                <Avatar name={j.name} kind="job" size={40} />
                <div className="v4-row-main">
                  <span className="v4-row-title">{j.name}</span>
                  {(j.items?.length || timeOf(j)) ? <span className="v4-row-sub" data-testid="job-items">{[timeOf(j) ? fmtTime(timeOf(j)!) : "", j.items?.length ? itemsLine(j.items) : ""].filter(Boolean).join(" · ")}</span> : null}
                  <span className="v4-row-sub">{j.charged != null && <>{tr({ en: "Charged", hi: "Liya", mr: "घेतले", kn: "ಕೇಳಿದ್ದು", ta: "கேட்டது", te: "అడిగింది" })} {inr(j.charged)} · </>}{tr({ en: "Got", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })} {inr(j.received ?? 0)}</span>
                </div>
              </div>
            </li>
          ))}
          {!todays.length && <li className="v4-empty">{tr({ en: "No jobs written today.", hi: "Aaj koi kaam nahi likha.", mr: "आज काम लिहिले नाही.", kn: "ಇವತ್ತು ಕೆಲಸ ಬರೆದಿಲ್ಲ.", ta: "இன்று வேலை எழுதவில்லை.", te: "ఈరోజు పని రాయలేదు." })}</li>}
        </ul>
      )}
    </section>
  );
}

// ---------------------------------------------------------------- personal expenses

export function SpendCard() {
  const l = getUi();
  const today = iso(new Date());
  const ledger = useLiveQuery(() => db.ledger.where("date").equals(today).toArray(), [today], []);
  const [head, setHead] = useState<string | null>(null);
  const [toast, say] = useToast();
  const spends = ledger.filter((r) => r.party_id.startsWith("spend-") && r.kind === "payment_out" && !r.deleted);
  const total = spends.reduce((a, r) => a + r.amount, 0);
  const nameOf = (party: string) => {
    const h = SPEND_HEADS.find((x) => spendPartyId(x.id) === party);
    return h ? tr(h.name) : party.slice(6);
  };
  const save = async (id: string, n: number) => {
    const h = SPEND_HEADS.find((x) => x.id === id)!;
    await saveSpend(id, h.name.en, n, today, l);
    setHead(null);
    say(tr({ en: `Saved: ${inr(n)} on ${tr(h.name)}`, hi: `Save hua: ${tr(h.name)} par ${inr(n)}`, mr: `जतन: ${tr(h.name)} वर ${inr(n)}`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${tr(h.name)} ${inr(n)}`, ta: `சேமிக்கப்பட்டது: ${tr(h.name)} ${inr(n)}`, te: `సేవ్ అయింది: ${tr(h.name)} ${inr(n)}` }));
  };
  return (
    <section className="v4-card" aria-labelledby="spend-h" data-testid="spend-card">
      <Toast text={toast} />
      <div className="v4-sec-head">
        <h2 id="spend-h">{tr({ en: "Spent today", hi: "Aaj ka kharcha", mr: "आजचा खर्च", kn: "ಇವತ್ತಿನ ಖರ್ಚು", ta: "இன்றைய செலவு", te: "ఈరోజు ఖర్చు" })}</h2>
        <span className="v4-pill out">{inr(total)}</span>
      </div>
      <div className="v4-heads" role="group" aria-label={tr({ en: "What for", hi: "Kis cheez par", mr: "कशावर", kn: "ಯಾವುದಕ್ಕೆ", ta: "எதற்கு", te: "దేనికి" })}>
        {SPEND_HEADS.map((h) => (
          <button key={h.id} className={`v4-head ${head === h.id ? "on" : ""}`} aria-pressed={head === h.id} onClick={() => setHead(head === h.id ? null : h.id)} data-testid={`spend-${h.id}`}>
            <Icon name={h.icon as IconName} size={24} /><span>{tr(h.name)}</span>
          </button>
        ))}
      </div>
      {head && (
        <div className="v4-spend-amt">
          <QuickAmount key={head} label={tr(SPEND_HEADS.find((x) => x.id === head)!.name)} onSave={(n) => save(head, n)} testid="spend-save" />
        </div>
      )}
      {spends.length > 0 && (
        <ul className="v4-list plain" style={{ marginTop: 10 }}>
          {spends.map((r) => (
            <li key={r.id}><div className="v4-row">
              <span className="v4-row-main"><span className="v4-row-title">{nameOf(r.party_id)}</span>
                {(timeOf(r) || r.items?.length) && <span className="v4-row-sub" data-testid="spend-detail">{[timeOf(r) ? fmtTime(timeOf(r)!) : "", r.items?.length ? itemsLine(r.items) : ""].filter(Boolean).join(" · ")}</span>}</span>
              <span className="amt out">{inr(r.amount)}</span>
              <button className="v4-undo" onClick={() => void deleteLedger(r.id)} data-testid="spend-undo">{tr({ en: "Undo", hi: "Wapas lo", mr: "परत घ्या", kn: "ರದ್ದು", ta: "செயல்தவிர்", te: "రద్దు" })}</button>
            </div></li>
          ))}
        </ul>
      )}
    </section>
  );
}
