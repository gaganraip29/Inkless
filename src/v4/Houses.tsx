import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type Household, type Worker } from "../lib/types";
import { getUi, tr } from "../lib/i18n";
import { householdLabel, taskLabelUi, type PhraseFn } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { db, entriesForMonth, paymentsForMonth } from "../lib/db";
import { toPay } from "../lib/ledger";
import { computePayday, termsFor } from "../lib/payday";
import { monthKey } from "../lib/dates";
import { nameKey } from "../lib/services";
import type { PlayOutcome } from "../lib/speech";
import { AddHouseForm } from "../components/Home";
import { JobDetail, MoneyOut, PersonDetail } from "../components/People";
import { HousePage } from "./HousePage";
import { Avatar, Icon } from "./icons";

type Tab = "houses" | "people" | "jobs";

/** Houses: every home she works at (and, once she has them, people she owes and service jobs). */
export function Houses({ sel, worker, households, say }: { sel: string | null; worker: Worker; households: Household[]; say: (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome> }) {
  const l = getUi();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("houses");
  const [adding, setAdding] = useState<"employer" | "person" | null>(null);
  const ledger = useLiveQuery(() => db.ledger.toArray(), [], []);
  const services = useLiveQuery(() => db.services.toArray(), [], []);
  const month = monthKey(new Date());
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPayments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const jobs = useMemo(() => {
    const m = new Map<string, { key: string; name: string; count: number; received: number }>();
    for (const j of services) {
      const k = nameKey(j.name);
      const cur = m.get(k) ?? { key: k, name: j.name, count: 0, received: 0 };
      cur.count++; cur.received += j.received ?? 0;
      m.set(k, cur);
    }
    return [...m.values()];
  }, [services]);

  const selJob = sel?.startsWith("job/") ? decodeURIComponent(sel.slice(4)) : null;
  const selHouse = sel && !selJob ? households.find((h) => h.id === sel) : undefined;
  if (selHouse && isEmployer(selHouse)) {
    return <><HousePage id={selHouse.id} worker={worker} households={households} say={say} /><div className="v4-moneyout"><MoneyOut h={selHouse} /></div></>;
  }
  if (selHouse || selJob || sel) {
    return (
      <div className="v4-page v4-classic-detail">
        <a className="v4-back" href="#/people"><Icon name="left" size={20} />{tr({ en: "Houses", hi: "Ghar", mr: "घरं" })}</a>
        {selHouse ? <PersonDetail h={selHouse} /> : selJob ? <JobDetail jobKey={selJob} /> : <p className="v4-card">{tr({ en: "Not found.", hi: "Nahi mila.", mr: "सापडले नाही." })}</p>}
      </div>
    );
  }

  const employers = households.filter(isEmployer);
  const people = households.filter((h) => !isEmployer(h));
  const showTabs = people.length > 0 || jobs.length > 0;
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
  const total = employers.length + people.length + jobs.length;
  const title = showTabs ? tr({ en: "Houses & people", hi: "Ghar aur log", mr: "घरं आणि लोक" }) : tr({ en: "Houses", hi: "Ghar", mr: "घरं" });

  return (
    <div className="v4-page" data-testid="houses">
      <header className="v4-page-head">
        <h1>{title}</h1>
        <button className="v4-btn primary small" onClick={() => setAdding(adding ? null : tab === "people" ? "person" : "employer")} aria-expanded={!!adding}
          data-testid={tab === "people" ? "add-person" : "add-household"}>
          <Icon name={adding ? "x" : "plus"} size={20} />{adding ? tr({ en: "Close", hi: "Band", mr: "बंद" }) : tab === "people" ? tr({ en: "Person", hi: "Vyakti", mr: "व्यक्ती" }) : tr({ en: "Add house", hi: "Ghar jodo", mr: "घर जोडा" })}
        </button>
      </header>

      {adding && (
        <section className="v4-card v4-add-card">
          <h2 className="v4-card-title"><Icon name={adding === "person" ? "user" : "house"} size={22} />{adding === "person" ? tr({ en: "Add a person", hi: "Vyakti jodiye", mr: "व्यक्ती जोडा" }) : tr({ en: "Add a house", hi: "Ghar jodiye", mr: "घर जोडा" })}</h2>
          <AddHouseForm role={adding} onAdded={(id) => { setAdding(null); window.location.hash = `#/people/${encodeURIComponent(id)}`; }} />
        </section>
      )}

      {showTabs && (
        <div className="v4-seg" role="tablist">
          {(["houses", "people", "jobs"] as Tab[]).map((x) => (
            <button key={x} role="tab" aria-selected={tab === x} className={tab === x ? "on" : ""} onClick={() => { setTab(x); setAdding(null); }}>
              {tr({ houses: { en: "Houses", hi: "Ghar", mr: "घरं" }, people: { en: "People", hi: "Log", mr: "लोक" }, jobs: { en: "Jobs", hi: "Kaam", mr: "कामे" } }[x])}
            </button>
          ))}
        </div>
      )}
      {total > 6 && (
        <label className="v4-search" style={{ marginTop: 12 }}>
          <Icon name="search" size={20} />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: "Find by name", hi: "Naam se khojein", mr: "नावाने शोधा" })} data-testid="people-search" aria-label={tr({ en: "Find", hi: "Khojein", mr: "शोधा" })} />
        </label>
      )}

      {tab === "houses" && (
        employers.length === 0 ? (
          <div className="v4-empty">
            <span className="v4-empty-ic"><Icon name="house" size={36} /></span>
            <strong>{tr({ en: "No houses yet", hi: "Abhi koi ghar nahi", mr: "अजून घर नाही" })}</strong>
            {tr({ en: "Add the homes you work at. Then tap the mic and say what you did.", hi: "Jin gharon mein kaam karti hain unhe jodiye. Phir mic dabakar boliye.", mr: "ज्या घरांमध्ये काम करता ती जोडा. मग माइक दाबून सांगा." })}
            {!adding && <button className="v4-btn primary" onClick={() => setAdding("employer")}><Icon name="plus" size={20} />{tr({ en: "Add house", hi: "Ghar jodo", mr: "घर जोडा" })}</button>}
          </div>
        ) : (
          <ul className="v4-list cards" style={{ marginTop: 12 }} aria-label={title}>
            {employers.filter((h) => match(`${h.display_name} ${h.aliases.join(" ")}`)).map((h) => {
              const pd = computePayday(h, monthEntries, month, monthPayments);
              const tm = termsFor(h, month);
              const tasks = h.agreed_tasks.slice(0, 3).map((x) => taskLabelUi(x, l)).join(", ");
              const left = pd.pending;
              const owes = toPay(ledger, h.id).left;
              return (
                <li key={h.id}>
                  <a className="v4-row" href={`#/people/${encodeURIComponent(h.id)}`} data-testid={`person-${h.id}`}>
                    <Avatar name={h.display_name} size={48} />
                    <span className="v4-row-main">
                      <span className="v4-row-title">{householdLabel(h, l)}</span>
                      <span className="v4-row-sub">₹{formatINR(tm.monthly_pay)}{tr({ en: " a month", hi: " mahina", mr: " महिना" })}{tasks ? ` · ${tasks}` : ""}</span>
                      <span className="v4-row-pills">
                        {left > 0
                          ? <span className="v4-pill owed">₹{formatINR(left)} {tr({ en: "still to get", hi: "milna baaki", mr: "मिळायचे बाकी" })}</span>
                          : pd.received > 0 ? <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid this month", hi: "Is mahine mil gaya", mr: "या महिन्याचे मिळाले" })}</span>
                            : null}
                        <span className="v4-pill muted">{pd.days_worked} {tr({ en: "days worked", hi: "din kaam", mr: "दिवस काम" })}</span>
                        {owes > 0 && <span className="v4-pill out">{tr({ en: "You owe", hi: "Dena", mr: "द्यायचे" })} ₹{formatINR(owes)}</span>}
                      </span>
                    </span>
                    <Icon name="right" className="chev" />
                  </a>
                </li>
              );
            })}
          </ul>
        )
      )}

      {tab === "people" && (
        <ul className="v4-list cards" style={{ marginTop: 12 }}>
          {people.filter((h) => match(`${h.display_name} ${h.aliases.join(" ")}`)).map((h) => {
            const tp = toPay(ledger, h.id);
            return (
              <li key={h.id}>
                <a className="v4-row" href={`#/people/${encodeURIComponent(h.id)}`} data-testid={`person-${h.id}`}>
                  <Avatar name={h.display_name} size={48} kind="person" />
                  <span className="v4-row-main"><span className="v4-row-title">{householdLabel(h, l)}</span></span>
                  {tp.left > 0 && <span className="v4-pill owed">{tr({ en: "To pay", hi: "Dena", mr: "द्यायचे" })} ₹{formatINR(tp.left)}</span>}
                  <Icon name="right" className="chev" />
                </a>
              </li>
            );
          })}
          {!people.length && <li className="v4-empty">{tr({ en: "Nobody yet. Add someone you owe money to.", hi: "Abhi koi nahi.", mr: "अजून कोणी नाही." })}</li>}
        </ul>
      )}

      {tab === "jobs" && (
        <ul className="v4-list cards" style={{ marginTop: 12 }}>
          {jobs.filter((j) => match(j.name)).map((j) => (
            <li key={j.key}>
              <a className="v4-row" href={`#/people/job/${encodeURIComponent(j.key)}`} data-testid={`job-${j.key}`}>
                <Avatar name={j.name} size={48} kind="job" />
                <span className="v4-row-main">
                  <span className="v4-row-title">{j.name}</span>
                  <span className="v4-row-sub">{j.count} {tr({ en: j.count === 1 ? "time" : "times", hi: "baar", mr: "वेळा" })}</span>
                </span>
                <span className="v4-pill in">₹{formatINR(j.received)}</span>
                <Icon name="right" className="chev" />
              </a>
            </li>
          ))}
          {!jobs.length && <li className="v4-empty">{tr({ en: "No service jobs yet.", hi: "Abhi koi kaam nahi.", mr: "अजून कामे नाहीत." })}</li>}
        </ul>
      )}
    </div>
  );
}
