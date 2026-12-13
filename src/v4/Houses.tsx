import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type Household, type ScreenLang, type Worker } from "../lib/types";
import { getUi, tr } from "../lib/i18n";
import { householdLabel, type PhraseFn } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { db, entriesForMonth, paymentsForMonth } from "../lib/db";
import { toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { monthKey } from "../lib/dates";
import { amountLabel, categoriesOf, categoryOf, creditByCustomer, PARTY, SPEND_HEADS, spendPartyId, spendWhat } from "../lib/categories";
import type { PlayOutcome } from "../lib/speech";
import { AddHouseForm } from "../components/Home";
import { JobDetail, MoneyOut, PersonDetail } from "../components/People";
import { HousePage } from "./HousePage";
import { enginesInOrder, isSpendParty, partyFor, splitParties } from "./Work";
import { Avatar, Icon } from "./icons";

type Tr = Record<ScreenLang, string>;
type Tab = "houses" | "fees" | "customers" | "people" | "spend";
const inr = (n: number) => `₹${formatINR(n)}`;

/** The second tab: the people her money comes from (houses, tenants, students, customers), the people she pays,
 *  and her expenses. Only the lists that fit her work, or that already have something in them, are shown. Each
 *  row is a name and one status; the details are one tap away. */
export function Houses({ sel, worker, households, say }: { sel: string | null; worker: Worker; households: Household[]; say: (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome> }) {
  const l = getUi();
  const [q, setQ] = useState("");
  const [picked, setTab] = useState<Tab | null>(null);
  const [adding, setAdding] = useState(false);
  const ledger = useLiveQuery(() => db.ledger.toArray(), [], []);
  const services = useLiveQuery(() => db.services.toArray(), [], []);
  const month = monthKey(new Date());
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPayments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const engines = enginesInOrder(worker);
  const customers = useMemo(() => creditByCustomer(services), [services]);

  const selJob = sel?.startsWith("job/") ? decodeURIComponent(sel.slice(4)) : null;
  const selHouse = sel && !selJob ? households.find((h) => h.id === sel) : undefined;
  const { salary, fees } = splitParties(households, engines);
  if (selHouse && isEmployer(selHouse)) {
    return <><HousePage id={selHouse.id} worker={worker} households={households} say={say} collect={fees.some((h) => h.id === selHouse.id)} /><div className="v4-moneyout"><MoneyOut h={selHouse} /></div></>;
  }
  if (selHouse || selJob || sel) {
    return (
      <div className="v4-page v4-classic-detail">
        <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
        {selHouse ? <PersonDetail h={selHouse} /> : selJob ? <JobDetail jobKey={selJob} /> : <p className="v4-card">{tr({ en: "Not found.", hi: "Nahi mila.", mr: "सापडले नाही.", kn: "ಸಿಗಲಿಲ್ಲ.", ta: "கிடைக்கவில்லை.", te: "దొరకలేదు." })}</p>}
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
    if ((e === "jobs" || e === "credit") && !tabs.some((x) => x.id === "customers")) tabs.push({ id: "customers", label: PARTY.customer.many, count: customers.length });
    if (e === "spend") tabs.push({ id: "spend", label: PARTY.expense.many, count: SPEND_HEADS.length });
  }
  // Only this profile's own kind of work (anything saved earlier under another kind stays in Records).
  // People she pays: part of running a business or a household job, never of personal expenses.
  if (people.length && !engines.includes("spend")) tabs.push({ id: "people", label: { en: "People you pay", hi: "Jinhe dena hai", mr: "ज्यांना द्यायचे", kn: "ನೀವು ಕೊಡಬೇಕಾದವರು", ta: "நீங்கள் தர வேண்டியவர்கள்", te: "మీరు ఇవ్వాల్సిన వారు" }, count: people.length });
  const tab: Tab = picked && tabs.some((x) => x.id === picked) ? picked : tabs[0]?.id ?? "houses";
  const current = tabs.find((x) => x.id === tab);
  const title = tabs.length === 1 && current ? tr(current.label) : tr(PARTY[categoryOf(categoriesOf(worker)[0]).party].many);
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
  const canAdd = tab === "houses" || tab === "fees" || tab === "people";
  const feeCat = categoriesOf(worker).map(categoryOf).find((c) => c.engine === "fees");
  const spendHeads = SPEND_HEADS.map((x) => {
    const id = spendPartyId(x.id);
    const spent = ledger.filter((r) => r.party_id === id && r.kind === "payment_out" && !r.deleted && r.date.startsWith(month)).reduce((a, r) => a + r.amount, 0);
    // The names she used under this heading ("College fees, School fees").
    const whats = [...new Set(ledger.filter((r) => r.party_id === id && r.kind === "payment_out" && !r.deleted && r.date.startsWith(month)).map(spendWhat).filter(Boolean))].join(", ");
    return { x, id, spent, whats };
  }).filter((r) => r.spent > 0).sort((a, b) => b.spent - a.spent);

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

  return (
    <div className="v4-page" data-testid="houses">
      <header className="v4-page-head">
        <h1>{title}</h1>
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

        {tab === "customers" && (customers.length ? customers.filter((c) => match(c.name)).map((c) => (
          <li key={c.key}>
            <a className="v4-row" href={`#/people/job/${encodeURIComponent(c.key)}`} data-testid={`job-${c.key}`}>
              <Avatar name={c.name} size={48} kind="person" />
              <span className="v4-row-main"><span className="v4-row-title">{c.name}</span></span>
              {c.left > 0 ? <span className="v4-pill owed">{inr(c.left)} {tr({ en: "due", hi: "baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "பாக்கி", te: "బాకీ" })}</span>
                : <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದೆ", ta: "கிடைத்தது", te: "వచ్చింది" })}</span>}
              <Icon name="right" className="chev" />
            </a>
          </li>
        )) : empty({ en: "No customers yet. Use Add job on Today.", hi: "Abhi koi customer nahi. Aaj page par Kaam jodo dabaiye.", mr: "अजून ग्राहक नाहीत. आज पानावर काम जोडा दाबा.", kn: "ಇನ್ನೂ ಗ್ರಾಹಕರಿಲ್ಲ. ಇವತ್ತು ಪುಟದಲ್ಲಿ ಕೆಲಸ ಸೇರಿಸಿ ಒತ್ತಿ.", ta: "இன்னும் வாடிக்கையாளர்கள் இல்லை. இன்று பக்கத்தில் வேலை சேர் தொடுங்கள்.", te: "ఇంకా కస్టమర్లు లేరు. ఈరోజు పేజీలో పని చేర్చు నొక్కండి." }))}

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

        {/* Where the money went this month, most first; only what she spent on. */}
        {tab === "spend" && !spendHeads.length && <li className="v4-empty" data-testid="spend-none">{tr({ en: "Nothing spent this month yet. Tap the mic and say what you spent.", hi: "Is mahine abhi koi kharcha nahi. Mic dabaakar boliye kya kharcha kiya.", mr: "या महिन्यात अजून खर्च नाही. माइक दाबून सांगा काय खर्च केला.", kn: "ಈ ತಿಂಗಳು ಇನ್ನೂ ಖರ್ಚಿಲ್ಲ. ಮೈಕ್ ಒತ್ತಿ ಏನು ಖರ್ಚು ಮಾಡಿದಿರಿ ಎಂದು ಹೇಳಿ.", ta: "இந்த மாதம் இன்னும் செலவு இல்லை. மைக்கைத் தொட்டு என்ன செலவு என்று சொல்லுங்கள்.", te: "ఈ నెల ఇంకా ఖర్చు లేదు. మైక్ నొక్కి ఏమి ఖర్చు చేశారో చెప్పండి." })}</li>}
        {tab === "spend" && spendHeads.map(({ x, id, spent, whats }) => {
          const inner = <>
            <span className={`kind-badge ${spent > 0 ? "tone-out" : "tone-muted"}`} style={{ width: 48, height: 48 }}><Icon name={x.icon as "coins"} size={24} /></span>
            <span className="v4-row-main"><span className="v4-row-title">{tr(x.name)}</span>{whats && <span className="v4-row-sub">{whats}</span>}</span>
            <span className={spent > 0 ? "amt out" : "amt v4-zero"}>{inr(spent)}</span>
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
      {tab === "spend" && spendHeads.length > 0 && <p className="v4-fine">{tr({ en: "This month.", hi: "Is mahine ka.", mr: "या महिन्याचा.", kn: "ಈ ತಿಂಗಳು.", ta: "இந்த மாதம்.", te: "ఈ నెల." })}</p>}
    </div>
  );
}
