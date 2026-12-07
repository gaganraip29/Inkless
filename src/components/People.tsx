import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type Household, type Worker } from "../lib/types";
import { getUi, tr } from "../lib/i18n";
import { householdLabel, type PhraseFn } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { db, deleteLedger, saveLedgerDraft, uid, entriesForMonth, paymentsForMonth } from "../lib/db";
import { advancesIn, openObligations, paidOut, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { iso, monthKey } from "../lib/dates";
import { nameKey, copy } from "../lib/services";
import { HouseholdPage } from "./HouseholdPage";
import { AddHouseForm } from "./Home";
import { DirPill, Figure, fmtDate } from "./ui";
import { recordsHref } from "../lib/records";
import type { PlayOutcome } from "../lib/speech";
import { MoneyTable } from "./MoneyTable";
import { jobsTable } from "../lib/present";

type Tab = "all" | "households" | "people" | "jobs";

/** People & jobs: find or add households, people and service jobs; the selected one's history and totals. */
export function People({ sel, worker, households, say }: { sel: string | null; worker: Worker; households: Household[]; say: (fn: PhraseFn, kind?: "answer") => Promise<PlayOutcome> }) {
  const l = getUi();
  const [q, setQ] = useState("");
  const [tab, setTab] = useState<Tab>("all");
  const [adding, setAdding] = useState<"employer" | "person" | null>(null);
  const ledger = useLiveQuery(() => db.ledger.toArray(), [], []);
  const services = useLiveQuery(() => db.services.toArray(), [], []);
  const month = monthKey(new Date());
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPayments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const jobs = useMemo(() => {
    const m = new Map<string, { key: string; name: string; count: number; received: number; charged: number }>();
    for (const j of services) {
      const k = nameKey(j.name);
      const cur = m.get(k) ?? { key: k, name: j.name, count: 0, received: 0, charged: 0 };
      cur.count++; cur.received += j.received ?? 0; cur.charged += j.charged ?? 0;
      m.set(k, cur);
    }
    return [...m.values()];
  }, [services]);
  const match = (s: string) => !q.trim() || s.toLowerCase().includes(q.trim().toLowerCase());
  const shownHouses = households.filter((h) => (tab === "all" || (tab === "households" ? isEmployer(h) : tab === "people" ? !isEmployer(h) : false)) && match(`${h.display_name} ${h.aliases.join(" ")}`));
  const shownJobs = tab === "all" || tab === "jobs" ? jobs.filter((j) => match(j.name)) : [];
  const selJob = sel?.startsWith("job/") ? decodeURIComponent(sel.slice(4)) : null;
  const selHouse = sel && !selJob ? households.find((h) => h.id === sel) : undefined;

  const list = (
    <div className="people-list">
      <header className="page-head">
        <h1>{tr({ en: "People & jobs", hi: "Log aur kaam", mr: "लोक आणि कामे" })}</h1>
      </header>
      <label className="field">{tr({ en: "Find", hi: "Khojein", mr: "शोधा" })}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: "Name", hi: "Naam", mr: "नाव" })} data-testid="people-search" />
      </label>
      <div className="seg" role="group">
        {(["all", "households", "people", "jobs"] as Tab[]).map((x) => (
          <button key={x} className={`seg-btn ${tab === x ? "on" : ""}`} aria-pressed={tab === x} onClick={() => setTab(x)}>
            {tr({ all: { en: "All", hi: "Sab", mr: "सगळे" }, households: { en: "Households", hi: "Ghar", mr: "घरं" }, people: { en: "People", hi: "Log", mr: "लोक" }, jobs: { en: "Jobs", hi: "Kaam", mr: "कामे" } }[x])}
          </button>
        ))}
      </div>
      <div className="row wrap">
        <button className="small-btn" onClick={() => setAdding(adding === "employer" ? null : "employer")} aria-expanded={adding === "employer"} data-testid="add-household">＋ {tr({ en: "Household", hi: "Ghar", mr: "घर" })}</button>
        <button className="small-btn" onClick={() => setAdding(adding === "person" ? null : "person")} aria-expanded={adding === "person"} data-testid="add-person">＋ {tr({ en: "Person", hi: "Vyakti", mr: "व्यक्ती" })}</button>
      </div>
      {adding && <div className="card"><AddHouseForm role={adding} onAdded={(id) => { setAdding(null); window.location.hash = `#/people/${encodeURIComponent(id)}`; }} /></div>}
      <ul className="plist" aria-label={tr({ en: "People and jobs", hi: "Log aur kaam", mr: "लोक आणि कामे" })}>
        {shownHouses.map((h) => {
          const tp = toPay(ledger, h.id);
          const pd = isEmployer(h) ? computePayday(h, monthEntries, month, monthPayments) : null;
          return (
            <li key={h.id}>
              <a href={`#/people/${encodeURIComponent(h.id)}`} className={`pitem ${selHouse?.id === h.id ? "on" : ""}`} aria-current={selHouse?.id === h.id ? "page" : undefined} data-testid={`person-${h.id}`}>
                <span className="pname">{isEmployer(h) ? "🏠" : "👤"} {householdLabel(h, l)}</span>
                <span className="pmeta">
                  {pd && <span>{tr({ en: "Due", hi: "Banta", mr: "देय" })} ₹{formatINR(pd.received ? pd.pending : pd.due)}</span>}
                  {tp.left > 0 && <span className="dir-text-owed">◷ {tr({ en: "To pay", hi: "Dena", mr: "द्यायचे" })} ₹{formatINR(tp.left)}</span>}
                </span>
              </a>
            </li>
          );
        })}
        {shownJobs.map((j) => (
          <li key={j.key}>
            <a href={`#/people/job/${encodeURIComponent(j.key)}`} className={`pitem ${selJob === j.key ? "on" : ""}`} data-testid={`job-${j.key}`}>
              <span className="pname">🛠 {j.name}</span>
              <span className="pmeta"><span>{j.count}×</span> <span className="dir-text-in">↓ {tr({ en: "Received", hi: "Mila", mr: "मिळाले" })} ₹{formatINR(j.received)}</span></span>
            </a>
          </li>
        ))}
        {!shownHouses.length && !shownJobs.length && <li className="muted">{tr({ en: "Nobody found.", hi: "Koi nahi mila.", mr: "कोणी सापडले नाही." })}</li>}
      </ul>
    </div>
  );

  let detail = null;
  if (selHouse) detail = isEmployer(selHouse)
    ? <div><HouseholdPage id={selHouse.id} worker={worker} households={households} say={say} /><MoneyOut h={selHouse} /></div>
    : <PersonDetail h={selHouse} />;
  else if (selJob) detail = <JobDetail jobKey={selJob} />;
  else if (sel) detail = <p className="card">{tr({ en: "Not found.", hi: "Nahi mila.", mr: "सापडले नाही." })}</p>;

  return (
    <div className={`people ${sel ? "has-detail" : ""}`}>
      <div className="people-col">{list}</div>
      <div className="people-detail">
        {sel && <a className="back only-phone" href="#/people">← {tr({ en: "People & jobs", hi: "Log aur kaam", mr: "लोक आणि कामे" })}</a>}
        {detail ?? <p className="empty only-wide">{tr({ en: "Choose a person or job to see their history and totals.", hi: "Kisi vyakti ya kaam ko chuniye.", mr: "व्यक्ती किंवा काम निवडा." })}</p>}
      </div>
    </div>
  );
}

/** Money going out for one person: figures, the records behind them, and manual entry. */
export function PersonDetail({ h }: { h: Household }) {
  const l = getUi();
  const ledger = useLiveQuery(() => db.ledger.where("party_id").equals(h.id).toArray(), [h.id], []);
  const entries = useLiveQuery(() => db.entries.where("household_id").equals(h.id).toArray(), [h.id], []);
  const tp = toPay(ledger, h.id);
  const po = paidOut(ledger, h.id);
  const ai = advancesIn(entries, h.id);
  return (
    <div className="person-detail">
      <h1>👤 {householdLabel(h, l)}</h1>
      <div className="figures">
        <Figure label={tr({ en: "Left to pay", hi: "Dena baaki", mr: "द्यायचे बाकी" })} amount={tp.recorded ? tp.left : null} dir="owed" href={recordsHref({ party: h.id, kind: "to_pay" })} testid="person-to-pay" />
        <Figure label={tr({ en: "Already paid", hi: "Diya ja chuka", mr: "आधीच दिले" })} amount={po.recorded ? po.total : null} dir="out" href={recordsHref({ party: h.id, kind: "paid" })} testid="person-paid" />
        <Figure label={tr({ en: "Received from them", hi: "Unse mila", mr: "त्यांच्याकडून मिळाले" })} amount={ai.recorded ? ai.total : null} dir="in" href={recordsHref({ party: h.id, dir: "in" })} />
      </div>
      <MoneyOut h={h} />
    </div>
  );
}

export function MoneyOut({ h }: { h: Household }) {
  const l = getUi();
  const ledger = useLiveQuery(() => db.ledger.where("party_id").equals(h.id).toArray(), [h.id], []);
  const [form, setForm] = useState<"obligation" | "payment_out" | null>(null);
  const [amount, setAmount] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState(false);
  const open = openObligations(ledger, h.id);
  const rows = [...ledger].filter((r) => !r.deleted).sort((a, b) => b.date.localeCompare(a.date));
  const save = async () => {
    const n = Math.round(Number(amount));
    if (!form || !(n > 0) || busy) return;
    setBusy(true); setErr(false);
    try {
      await saveLedgerDraft({ id: uid("l"), kind: form, party_id: h.id, new_party_name: null, amount: n, date: iso(new Date()), label: "", settles: form === "payment_out" && open.length === 1 ? open[0].o.id : null, raw_text: "(added by hand)", language: l, source: "manual" });
      setForm(null); setAmount("");
    } catch { setErr(true); } finally { setBusy(false); }
  };
  if (!rows.length && isEmployer(h) && !form) {
    return <div className="row wrap money-out-actions"><button className="small-btn" onClick={() => setForm("obligation")}>＋ {tr({ en: "Money I owe them", hi: "Inhe dena hai", mr: "यांना द्यायचे आहे" })}</button></div>;
  }
  return (
    <section className="card money-out" data-testid="money-out">
      <h2>{tr({ en: "Money to pay / paid", hi: "Dena hai / diya", mr: "द्यायचे / दिले" })}</h2>
      <div className="row wrap">
        <button className="small-btn" onClick={() => setForm(form === "obligation" ? null : "obligation")} aria-expanded={form === "obligation"} data-testid="add-to-pay">◷ {tr({ en: "＋ To pay", hi: "＋ Dena hai", mr: "＋ द्यायचे" })}</button>
        <button className="small-btn" onClick={() => setForm(form === "payment_out" ? null : "payment_out")} aria-expanded={form === "payment_out"} data-testid="add-paid">↑ {tr({ en: "＋ Paid", hi: "＋ Diya", mr: "＋ दिले" })}</button>
      </div>
      {form && (
        <form className="entry-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="field">{tr({ en: "Amount (₹)", hi: "Rakam (₹)", mr: "रक्कम (₹)" })}
            <input autoFocus type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="money-out-amount" />
          </label>
          {form === "payment_out" && open.length === 1 && <p className="muted small">{tr({ en: "Counts against", hi: "Is bakaya mein", mr: "या बाकीत" })} ₹{formatINR(open[0].o.amount)} ({fmtDate(open[0].o.date)})</p>}
          {err && <p className="voice-line warn" role="alert">{tr({ en: "Could not save. Nothing was changed.", hi: "Save nahi hua. Kuch nahi badla.", mr: "जतन झाले नाही. काही बदलले नाही." })}</p>}
          <div className="row"><button className="small-btn primary" type="submit" disabled={busy || !(Number(amount) > 0)} data-testid="money-out-save">{tr({ en: "💾 Save", hi: "💾 Save", mr: "💾 जतन" })}</button>
            <button className="small-btn" type="button" onClick={() => setForm(null)}>{tr({ en: "Cancel", hi: "Chhodo", mr: "रद्द" })}</button></div>
        </form>
      )}
      <ul className="ledger-list">
        {rows.map((r) => {
          const st = open.find((s) => s.o.id === r.id);
          return (
            <li key={r.id}>
              <span>{fmtDate(r.date)}</span>
              <DirPill dir={r.kind === "obligation" ? "owed" : "out"} />
              <strong>₹{formatINR(r.amount)}</strong>
              {r.kind === "obligation" && <small className="muted">{st ? `${tr({ en: "left", hi: "baaki", mr: "बाकी" })} ₹${formatINR(st.left)}` : tr({ en: "settled", hi: "chuk gaya", mr: "चुकते" })}</small>}
              {r.kind === "payment_out" && r.settles && <small className="muted">{tr({ en: "against money owed", hi: "bakaya mein", mr: "बाकीत" })}</small>}
              <button className="small-btn" aria-label={tr({ en: "Delete", hi: "Hatao", mr: "काढा" })} onClick={() => void deleteLedger(r.id)}>🗑️</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function JobDetail({ jobKey }: { jobKey: string }) {
  const l = getUi();
  const services = useLiveQuery(() => db.services.toArray(), [], []);
  const rows = services.filter((j) => nameKey(j.name) === jobKey).sort((a, b) => b.date.localeCompare(a.date));
  if (!rows.length) return <p className="card">{tr({ en: "No jobs saved with this name.", hi: "Is naam se koi kaam nahi.", mr: "या नावाने काम नाही." })}</p>;
  const received = rows.reduce((a, j) => a + (j.received ?? 0), 0);
  const charged = rows.filter((j) => j.charged != null).reduce((a, j) => a + (j.charged ?? 0), 0);
  return (
    <div className="job-detail">
      <h1>{rows[0].name}</h1>
      <p className="answer-headline" data-testid="job-received"><span className="hl-figure dir-text-in">₹{formatINR(received)}</span><span className="hl-rest"> · {copy.received[l]}{charged ? ` · ${copy.charged[l]} ₹${formatINR(charged)}` : ""}</span></p>
      {/* plan.md T4: price, received and balance per job */}
      <MoneyTable testid="job-table" model={jobsTable(rows, l, rows[0].name, { showJob: false })} />
      <p><a href={recordsHref({ party: `job:${jobKey}` })}>{tr({ en: "View in records", hi: "Records mein dekho", mr: "नोंदींमध्ये पाहा" })}</a></p>
    </div>
  );
}
