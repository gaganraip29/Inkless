import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type Household, type ScreenLang, type Worker } from "../lib/types";
import { getUi, tr } from "../lib/i18n";
import { householdLabel, type PhraseFn } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { db, liveServices, entriesForMonth, paymentsForMonth } from "../lib/db";
import { toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { monthKey } from "../lib/dates";
import { amountLabel, categoriesOf, categoryOf, creditByCustomer, PARTY, SPEND_HEADS, spendPartyId } from "../lib/categories";
import type { PlayOutcome } from "../lib/speech";
import { AddHouseForm } from "../components/Home";
import { CustomerPage, MoneyOutCard, PayeePage, SpendHeadPage } from "./PartyPages";
import { whenLabel } from "../lib/when";
import { nameKey } from "../lib/services";
import { HousePage } from "./HousePage";
import { enginesInOrder, isSpendParty, partyFor, splitParties } from "./Work";
import { Avatar, Icon } from "./icons";
import { peopleLabel } from "./labels";
import { creditNameSet } from "./moneyFigures";

type Tr = Record<ScreenLang, string>;
type Tab = "houses" | "fees" | "customers" | "jobs" | "people" | "spend";
const inr = (n: number) => `₹${formatINR(n)}`;
const JOBS: Tr = { en: "Jobs", hi: "Kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" };
const ADD_JOB: Tr = { en: "Add job", hi: "Kaam jodo", mr: "काम जोडा", kn: "ಕೆಲಸ ಸೇರಿಸಿ", ta: "வேலை சேர்", te: "పని చేర్చు" };
const ADD_CREDIT: Tr = { en: "Add credit", hi: "Udhaar likho", mr: "उधारी लिहा", kn: "ಸಾಲ ಬರೆಯಿರಿ", ta: "கடன் எழுது", te: "అప్పు రాయి" };

/** The second tab: the people her money comes from (houses, tenants, students, customers), the people she pays,
 *  and her expenses. Only the lists that fit her work, or that already have something in them, are shown. Each
 *  row is a name and one status; the details are one tap away. */
export function Houses({ sel, worker, households, say, onAddJob }: { sel: string | null; worker: Worker; households: Household[]; say: (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome>; onAddJob: (credit: boolean, name?: string) => void }) {
  const l = getUi();
  const [q, setQ] = useState("");
  const [picked, setTab] = useState<Tab | null>(null);
  const [adding, setAdding] = useState(false);
  const ledger = useLiveQuery(() => db.ledger.toArray(), [], []);
  const services = useLiveQuery(() => liveServices(), [], []);
  const month = monthKey(new Date());
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPayments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const engines = enginesInOrder(worker);
  // A customer and a job are different things (blueprint Screen 12): a garage's "Activa" is a job, not a customer.
  // A name is a customer when any of its entries is udhaar, as on Today and in Money (moneyFigures.ts).
  const creditNames = useMemo(() => creditNameSet(services, engines), [services, engines.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  const customers = useMemo(() => creditByCustomer(services.filter((j) => creditNames.has(nameKey(j.name)))), [services, creditNames]);
  const jobs = useMemo(() => creditByCustomer(services.filter((j) => !creditNames.has(nameKey(j.name)))), [services, creditNames]);

  const selJob = sel?.startsWith("job/") ? decodeURIComponent(sel.slice(4)) : null;
  const selHouse = sel && !selJob ? households.find((h) => h.id === sel) : undefined;
  const { salary, fees } = splitParties(households, engines);
  if (selHouse && isEmployer(selHouse)) {
    return <><HousePage id={selHouse.id} worker={worker} households={households} say={say} collect={fees.some((h) => h.id === selHouse.id)} /><div className="v4-moneyout"><MoneyOutCard h={selHouse} /></div></>;
  }
  if (selHouse) return isSpendParty(selHouse) ? <SpendHeadPage h={selHouse} /> : <PayeePage h={selHouse} />;
  if (selJob) return <CustomerPage jobKey={selJob} credit={customers.some((c) => c.key === selJob)} onAdd={onAddJob} />;
  if (sel) {
    return (
      <div className="v4-page">
        <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
        <div className="v4-empty">{tr({ en: "Not found.", hi: "Nahi mila.", mr: "सापडले नाही.", kn: "ಸಿಗಲಿಲ್ಲ.", ta: "கிடைக்கவில்லை.", te: "దొరకలేదు." })}</div>
      </div>
    );
  }

  const people = households.filter((h) => !isEmployer(h) && !isSpendParty(h));
  const salaryParty = PARTY[partyFor(worker, "salary")];
  const feeParty = PARTY[partyFor(worker, "fees")];
  const tabs: { id: Tab; label: Tr; count: number }[] = [];
  for (const e of engines) {
    if (e === "salary" && !tabs.some((x) => x.id === "houses")) tabs.push({ id: "houses", label: salaryParty.many, count: salary.length });
    if (e === "fees") tabs.push({ id: "fees", label: feeParty.many, count: fees.length });
    if (e === "credit" && !tabs.some((x) => x.id === "customers")) tabs.push({ id: "customers", label: PARTY.customer.many, count: customers.length });
    if (e === "jobs") tabs.push({ id: "jobs", label: JOBS, count: jobs.length });
    if (e === "spend") tabs.push({ id: "spend", label: PARTY.expense.many, count: SPEND_HEADS.length });
  }
  // Saved earlier under another kind of work: still shown, never hidden.
  if (salary.length && !tabs.some((x) => x.id === "houses")) tabs.push({ id: "houses", label: salaryParty.many, count: salary.length });
  if (customers.length && !tabs.some((x) => x.id === "customers")) tabs.push({ id: "customers", label: PARTY.customer.many, count: customers.length });
  if (jobs.length && !tabs.some((x) => x.id === "jobs")) tabs.push({ id: "jobs", label: JOBS, count: jobs.length });
  if (people.length) tabs.push({ id: "people", label: { en: "People you pay", hi: "Jinhe dena hai", mr: "ज्यांना द्यायचे", kn: "ನೀವು ಕೊಡಬೇಕಾದವರು", ta: "நீங்கள் தர வேண்டியவர்கள்", te: "మీరు ఇవ్వాల్సిన వారు" }, count: people.length });
  const tab: Tab = picked && tabs.some((x) => x.id === picked) ? picked : tabs[0]?.id ?? "houses";
  const current = tabs.find((x) => x.id === tab);
  const title = tr(peopleLabel(worker));
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
  const canAdd = tab === "houses" || tab === "fees" || tab === "people";
  // Customers and jobs are added the way they are on Today: an entry, checked before it is saved.
  const addEntry = tab === "customers" || tab === "jobs";
  const feeCat = categoriesOf(worker).map(categoryOf).find((c) => c.engine === "fees");

  const addLabel: Tr = tab === "people" ? { en: "Add person", hi: "Vyakti jodo", mr: "व्यक्ती जोडा", kn: "ವ್ಯಕ್ತಿ ಸೇರಿಸಿ", ta: "நபரைச் சேர்", te: "వ్యక్తిని చేర్చు" }
    : { en: `Add ${(tab === "fees" ? feeParty : salaryParty).one.en.toLowerCase()}`, hi: `${(tab === "fees" ? feeParty : salaryParty).one.hi} jodo`, mr: `${(tab === "fees" ? feeParty : salaryParty).one.mr} जोडा`, kn: `${(tab === "fees" ? feeParty : salaryParty).one.kn} ಸೇರಿಸಿ`, ta: `${(tab === "fees" ? feeParty : salaryParty).one.ta} சேர்`, te: `${(tab === "fees" ? feeParty : salaryParty).one.te} చేర్చు` };

  const monthRow = (h: Household, collect: boolean) => {
    const pd = computePayday(h, monthEntries, month, monthPayments);
    const owes = toPay(ledger, h.id).left;
    return (
      <li key={h.id}>
        <a className="v4-row" href={`#/people/${encodeURIComponent(h.id)}`} data-testid={`person-${h.id}`}>
          <Avatar name={h.display_name} size={48} />
          <span className="v4-row-main">
            <span className="v4-row-title">{householdLabel(h, l)}</span>
            {owes > 0 && <span className="v4-row-sub">{tr({ en: "You owe", hi: "Aapko dena", mr: "तुम्हाला द्यायचे", kn: "ನೀವು ಕೊಡಬೇಕು", ta: "நீங்கள் தர வேண்டியது", te: "మీరు ఇవ్వాలి" })} {inr(owes)}</span>}
          </span>
          {pd.pending > 0
            ? <span className="v4-pill owed">{inr(pd.pending)} {collect ? tr({ en: "due", hi: "baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "பாக்கி", te: "బాకీ" }) : tr({ en: "to get", hi: "milna", mr: "मिळायचे", kn: "ಸಿಗಬೇಕು", ta: "பாக்கி", te: "రావాలి" })}</span>
            : pd.due > 0 ? <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದೆ", ta: "கிடைத்தது", te: "వచ్చింది" })}</span> : null}
          <Icon name="right" className="chev" />
        </a>
      </li>
    );
  };
  const empty = (text: Tr) => <li className="v4-empty">{tr(text)}</li>;
  // A customer (a person, udhaar) or a job (a vehicle, a repair): different words and pictures, one kind of row.
  const serviceRow = (c: { key: string; name: string; given: number; paid: number; left: number; last: string }, credit: boolean) => (
    <li key={c.key}>
      <a className="v4-row" href={`#/people/job/${encodeURIComponent(c.key)}`} data-testid={`job-${c.key}`}>
        <Avatar name={c.name} size={48} kind={credit ? "person" : "job"} />
        <span className="v4-row-main">
          <span className="v4-row-title">{c.name}</span>
          {c.last && <span className="v4-row-sub">{whenLabel(c.last, null, l)}</span>}
        </span>
        {c.left > 0 ? <span className="v4-pill owed">{inr(c.left)} {tr({ en: "due", hi: "baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "பாக்கி", te: "బాకీ" })}</span>
          : c.given > 0 ? <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದೆ", ta: "கிடைத்தது", te: "వచ్చింది" })}</span>
          : c.paid > 0 ? <span className="v4-pill in">+{inr(c.paid)}</span> : null}
        <Icon name="right" className="chev" />
      </a>
    </li>
  );

  return (
    <div className="v4-page" data-testid="houses">
      <header className="v4-page-head">
        <h1>{title}</h1>
        {addEntry && (
          <button className="v4-btn primary small" onClick={() => onAddJob(tab === "customers")} data-testid="add-entry-people">
            <Icon name="plus" size={20} />{tab === "customers" ? tr(ADD_CREDIT) : tr(ADD_JOB)}
          </button>
        )}
        {canAdd && (
          <button className="v4-btn primary small" onClick={() => setAdding(!adding)} aria-expanded={adding} data-testid={tab === "people" ? "add-person" : "add-household"}>
            <Icon name={adding ? "x" : "plus"} size={20} />{adding ? tr({ en: "Close", hi: "Band", mr: "बंद", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" }) : tr(addLabel)}
          </button>
        )}
      </header>

      {adding && canAdd && (
        <section className="v4-card v4-add-card">
          <h2 className="v4-card-title"><Icon name={tab === "houses" && salaryParty === PARTY.house ? "house" : "user"} size={22} />{tr(addLabel)}</h2>
          <AddHouseForm role={tab === "people" ? "person" : "employer"} collect={tab === "fees"}
            nameLabel={tab === "fees" ? `${tr(feeParty.one)} · ${tr({ en: "Name", hi: "Naam", mr: "नाव", kn: "ಹೆಸರು", ta: "பெயர்", te: "పేరు" })}` : undefined}
            payLabel={tab === "fees" && feeCat ? tr(amountLabel(feeCat)) : undefined}
            onAdded={(id) => { setAdding(false); window.location.hash = `#/people/${encodeURIComponent(id)}`; }} />
        </section>
      )}

      {tabs.length > 1 && (
        <div className="v4-seg" role="tablist">
          {tabs.map((x) => (
            <button key={x.id} role="tab" aria-selected={tab === x.id} className={tab === x.id ? "on" : ""} onClick={() => { setTab(x.id); setAdding(false); setQ(""); }} data-testid={`tab-${x.id}`}>{tr(x.label)}</button>
          ))}
        </div>
      )}
      {(current?.count ?? 0) > 6 && (
        <label className="v4-search" style={{ marginTop: 12 }}>
          <Icon name="search" size={20} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: "Find by name", hi: "Naam se khojein", mr: "नावाने शोधा", kn: "ಹೆಸರಿನಿಂದ ಹುಡುಕಿ", ta: "பெயரால் தேடு", te: "పేరుతో వెతుకు" })} data-testid="people-search" aria-label={tr({ en: "Find", hi: "Khojein", mr: "शोधा", kn: "ಹುಡುಕಿ", ta: "தேடு", te: "వెతుకు" })} />
        </label>
      )}

      <ul className="v4-list cards" style={{ marginTop: 12 }} aria-label={current ? tr(current.label) : title}>
        {tab === "houses" && (salary.length ? salary.filter((h) => match(`${h.display_name} ${h.aliases.join(" ")}`)).map((h) => monthRow(h, false))
          : empty({ en: "Nobody added yet. Tap Add above.", hi: "Abhi koi nahi. Upar Jodo dabaiye.", mr: "अजून कोणी नाही. वर जोडा दाबा.", kn: "ಇನ್ನೂ ಯಾರೂ ಇಲ್ಲ. ಮೇಲೆ ಸೇರಿಸಿ ಒತ್ತಿ.", ta: "இன்னும் யாரும் இல்லை. மேலே சேர் தொடுங்கள்.", te: "ఇంకా ఎవరూ లేరు. పైన చేర్చు నొక్కండి." }))}

        {tab === "fees" && (fees.length ? fees.filter((h) => match(`${h.display_name} ${h.aliases.join(" ")}`)).map((h) => monthRow(h, true))
          : empty({ en: "Nobody added yet. Tap Add above.", hi: "Abhi koi nahi. Upar Jodo dabaiye.", mr: "अजून कोणी नाही. वर जोडा दाबा.", kn: "ಇನ್ನೂ ಯಾರೂ ಇಲ್ಲ. ಮೇಲೆ ಸೇರಿಸಿ ಒತ್ತಿ.", ta: "இன்னும் யாரும் இல்லை. மேலே சேர் தொடுங்கள்.", te: "ఇంకా ఎవరూ లేరు. పైన చేర్చు నొక్కండి." }))}

        {tab === "customers" && (customers.length ? customers.filter((c) => match(c.name)).map((c) => serviceRow(c, true))
          : empty({ en: "No customers yet. Tap Add credit above.", hi: "Abhi koi grahak nahi. Upar Udhaar likho dabaiye.", mr: "अजून ग्राहक नाहीत. वर उधारी लिहा दाबा.", kn: "ಇನ್ನೂ ಗ್ರಾಹಕರಿಲ್ಲ. ಮೇಲೆ ಸಾಲ ಬರೆಯಿರಿ ಒತ್ತಿ.", ta: "இன்னும் வாடிக்கையாளர்கள் இல்லை. மேலே கடன் எழுது தொடுங்கள்.", te: "ఇంకా కస్టమర్లు లేరు. పైన అప్పు రాయి నొక్కండి." }))}

        {tab === "jobs" && (jobs.length ? jobs.filter((c) => match(c.name)).map((c) => serviceRow(c, false))
          : empty({ en: "No jobs yet. Tap Add job above.", hi: "Abhi koi kaam nahi. Upar Kaam jodo dabaiye.", mr: "अजून काम नाही. वर काम जोडा दाबा.", kn: "ಇನ್ನೂ ಕೆಲಸ ಇಲ್ಲ. ಮೇಲೆ ಕೆಲಸ ಸೇರಿಸಿ ಒತ್ತಿ.", ta: "இன்னும் வேலை இல்லை. மேலே வேலை சேர் தொடுங்கள்.", te: "ఇంకా పని లేదు. పైన పని చేర్చు నొక్కండి." }))}

        {tab === "people" && people.filter((h) => match(`${h.display_name} ${h.aliases.join(" ")}`)).map((h) => {
          const tp = toPay(ledger, h.id);
          return (
            <li key={h.id}>
              <a className="v4-row" href={`#/people/${encodeURIComponent(h.id)}`} data-testid={`person-${h.id}`}>
                <Avatar name={h.display_name} size={48} kind="person" />
                <span className="v4-row-main"><span className="v4-row-title">{householdLabel(h, l)}</span></span>
                {tp.left > 0 && <span className="v4-pill owed">{tr({ en: "To pay", hi: "Dena", mr: "द्यायचे", kn: "ಕೊಡಬೇಕು", ta: "கொடுக்க வேண்டும்", te: "ఇవ్వాలి" })} {inr(tp.left)}</span>}
                <Icon name="right" className="chev" />
              </a>
            </li>
          );
        })}

        {tab === "spend" && SPEND_HEADS.map((x) => {
          const id = spendPartyId(x.id);
          const rows = ledger.filter((r) => r.party_id === id && r.kind === "payment_out" && !r.deleted && r.date.startsWith(month));
          const spent = rows.reduce((a, r) => a + r.amount, 0);
          const inner = <>
            <span className="kind-badge tone-out" style={{ width: 48, height: 48 }}><Icon name={x.icon as "coins"} size={24} /></span>
            <span className="v4-row-main"><span className="v4-row-title">{tr(x.name)}</span></span>
            {rows.length ? <span className="amt out">{inr(spent)}</span> : <span className="v4-row-none">{tr({ en: "Nothing yet", hi: "Abhi kuch nahi", mr: "अजून काही नाही", kn: "ಇನ್ನೂ ಏನೂ ಇಲ್ಲ", ta: "இன்னும் இல்லை", te: "ఇంకా ఏమీ లేదు" })}</span>}
          </>;
          // A head with no spending yet has no page.
          return (
            <li key={x.id}>
              {households.some((h) => h.id === id)
                ? <a className="v4-row" href={`#/people/${encodeURIComponent(id)}`} data-testid={`spend-row-${x.id}`}>{inner}<Icon name="right" className="chev" /></a>
                : <div className="v4-row" data-testid={`spend-row-${x.id}`}>{inner}</div>}
            </li>
          );
        })}
      </ul>
      {tab === "spend" && <p className="v4-fine">{tr({ en: "This month. Add spending on Today.", hi: "Is mahine ka. Kharcha Aaj page par jodiye.", mr: "या महिन्याचा. खर्च आज पानावर जोडा.", kn: "ಈ ತಿಂಗಳು. ಖರ್ಚನ್ನು ಇವತ್ತು ಪುಟದಲ್ಲಿ ಸೇರಿಸಿ.", ta: "இந்த மாதம். செலவை இன்று பக்கத்தில் சேருங்கள்.", te: "ఈ నెల. ఖర్చు ఈరోజు పేజీలో చేర్చండి." })}</p>}
    </div>
  );
}
