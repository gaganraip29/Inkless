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
import { cleanItems, whenText } from "../lib/shopItems";
import type { ServiceJob } from "../lib/services";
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
        <h1>{tr({ en: "People & jobs", hi: "Log aur kaam", mr: "लोक आणि कामे", kn: "ಜನರು ಮತ್ತು ಕೆಲಸಗಳು", ta: "ஆட்கள் & வேலைகள்", te: "వ్యక్తులు & పనులు" })}</h1>
      </header>
      <label className="field">{tr({ en: "Find", hi: "Khojein", mr: "शोधा", kn: "ಹುಡುಕಿ", ta: "தேடு", te: "వెతుకు" })}
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tr({ en: "Name", hi: "Naam", mr: "नाव", kn: "ಹೆಸರು", ta: "பெயர்", te: "పేరు" })} data-testid="people-search" />
      </label>
      <div className="seg" role="group">
        {(["all", "households", "people", "jobs"] as Tab[]).map((x) => (
          <button key={x} className={`seg-btn ${tab === x ? "on" : ""}`} aria-pressed={tab === x} onClick={() => setTab(x)}>
            {tr({ all: { en: "All", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }, households: { en: "Households", hi: "Ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" }, people: { en: "People", hi: "Log", mr: "लोक", kn: "ಜನರು", ta: "ஆட்கள்", te: "వ్యక్తులు" }, jobs: { en: "Jobs", hi: "Kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" } }[x])}
          </button>
        ))}
      </div>
      <div className="row wrap">
        <button className="small-btn" onClick={() => setAdding(adding === "employer" ? null : "employer")} aria-expanded={adding === "employer"} data-testid="add-household">＋ {tr({ en: "Household", hi: "Ghar", mr: "घर", kn: "ಮನೆ", ta: "வீடு", te: "ఇల్లు" })}</button>
        <button className="small-btn" onClick={() => setAdding(adding === "person" ? null : "person")} aria-expanded={adding === "person"} data-testid="add-person">＋ {tr({ en: "Person", hi: "Vyakti", mr: "व्यक्ती", kn: "ವ್ಯಕ್ತಿ", ta: "நபர்", te: "వ్యక్తి" })}</button>
      </div>
      {adding && <div className="card"><AddHouseForm role={adding} onAdded={(id) => { setAdding(null); window.location.hash = `#/people/${encodeURIComponent(id)}`; }} /></div>}
      <ul className="plist" aria-label={tr({ en: "People and jobs", hi: "Log aur kaam", mr: "लोक आणि कामे", kn: "ಜನರು ಮತ್ತು ಕೆಲಸಗಳು", ta: "ஆட்கள் மற்றும் வேலைகள்", te: "వ్యక్తులు మరియు పనులు" })}>
        {shownHouses.map((h) => {
          const tp = toPay(ledger, h.id);
          const pd = isEmployer(h) ? computePayday(h, monthEntries, month, monthPayments) : null;
          return (
            <li key={h.id}>
              <a href={`#/people/${encodeURIComponent(h.id)}`} className={`pitem ${selHouse?.id === h.id ? "on" : ""}`} aria-current={selHouse?.id === h.id ? "page" : undefined} data-testid={`person-${h.id}`}>
                <span className="pname">{isEmployer(h) ? "🏠" : "👤"} {householdLabel(h, l)}</span>
                <span className="pmeta">
                  {pd && <span>{tr({ en: "Due", hi: "Banta", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" })} ₹{formatINR(pd.received ? pd.pending : pd.due)}</span>}
                  {tp.left > 0 && <span className="dir-text-owed">◷ {tr({ en: "To pay", hi: "Dena", mr: "द्यायचे", kn: "ಕೊಡಬೇಕು", ta: "கொடுக்க வேண்டும்", te: "ఇవ్వాలి" })} ₹{formatINR(tp.left)}</span>}
                </span>
              </a>
            </li>
          );
        })}
        {shownJobs.map((j) => (
          <li key={j.key}>
            <a href={`#/people/job/${encodeURIComponent(j.key)}`} className={`pitem ${selJob === j.key ? "on" : ""}`} data-testid={`job-${j.key}`}>
              <span className="pname">🛠 {j.name}</span>
              <span className="pmeta"><span>{j.count}×</span> <span className="dir-text-in">↓ {tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })} ₹{formatINR(j.received)}</span></span>
            </a>
          </li>
        ))}
        {!shownHouses.length && !shownJobs.length && <li className="muted">{tr({ en: "Nobody found.", hi: "Koi nahi mila.", mr: "कोणी सापडले नाही.", kn: "ಯಾರೂ ಸಿಗಲಿಲ್ಲ.", ta: "யாரும் கிடைக்கவில்லை.", te: "ఎవరూ దొరకలేదు." })}</li>}
      </ul>
    </div>
  );

  let detail = null;
  if (selHouse) detail = isEmployer(selHouse)
    ? <div><HouseholdPage id={selHouse.id} worker={worker} households={households} say={say} /><MoneyOut h={selHouse} /></div>
    : <PersonDetail h={selHouse} />;
  else if (selJob) detail = <JobDetail jobKey={selJob} />;
  else if (sel) detail = <p className="card">{tr({ en: "Not found.", hi: "Nahi mila.", mr: "सापडले नाही.", kn: "ಸಿಗಲಿಲ್ಲ.", ta: "கிடைக்கவில்லை.", te: "దొరకలేదు." })}</p>;

  return (
    <div className={`people ${sel ? "has-detail" : ""}`}>
      <div className="people-col">{list}</div>
      <div className="people-detail">
        {sel && <a className="back only-phone" href="#/people">← {tr({ en: "People & jobs", hi: "Log aur kaam", mr: "लोक आणि कामे", kn: "ಜನರು ಮತ್ತು ಕೆಲಸಗಳು", ta: "ஆட்கள் & வேலைகள்", te: "వ్యక్తులు & పనులు" })}</a>}
        {detail ?? <p className="empty only-wide">{tr({ en: "Choose a person or job to see their history and totals.", hi: "Kisi vyakti ya kaam ko chuniye.", mr: "व्यक्ती किंवा काम निवडा.", kn: "ಇತಿಹಾಸ ಮತ್ತು ಒಟ್ಟು ನೋಡಲು ವ್ಯಕ್ತಿ ಅಥವಾ ಕೆಲಸ ಆರಿಸಿ.", ta: "வரலாறும் மொத்தமும் பார்க்க ஒரு நபரையோ வேலையையோ தேர்ந்தெடுங்கள்.", te: "చరిత్ర, మొత్తం చూడడానికి ఒక వ్యక్తిని లేదా పనిని ఎంచుకోండి." })}</p>}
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
        <Figure label={tr({ en: "Left to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಕೊಡಲು ಉಳಿದದ್ದು", ta: "கொடுக்க மீதம்", te: "ఇవ్వడానికి మిగిలింది" })} amount={tp.recorded ? tp.left : null} dir="owed" href={recordsHref({ party: h.id, kind: "to_pay" })} testid="person-to-pay" />
        <Figure label={tr({ en: "Already paid", hi: "Diya ja chuka", mr: "आधीच दिले", kn: "ಈಗಾಗಲೇ ಕೊಟ್ಟಿದ್ದು", ta: "ஏற்கனவே கொடுத்தது", te: "ఇప్పటికే ఇచ్చింది" })} amount={po.recorded ? po.total : null} dir="out" href={recordsHref({ party: h.id, kind: "paid" })} testid="person-paid" />
        <Figure label={tr({ en: "Received from them", hi: "Unse mila", mr: "त्यांच्याकडून मिळाले", kn: "ಅವರಿಂದ ಸಿಕ್ಕಿದ್ದು", ta: "அவர்களிடமிருந்து கிடைத்தது", te: "వారి నుండి వచ్చింది" })} amount={ai.recorded ? ai.total : null} dir="in" href={recordsHref({ party: h.id, dir: "in" })} />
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
    return <div className="row wrap money-out-actions"><button className="small-btn" onClick={() => setForm("obligation")}>＋ {tr({ en: "Money I owe them", hi: "Inhe dena hai", mr: "यांना द्यायचे आहे", kn: "ನಾನು ಅವರಿಗೆ ಕೊಡಬೇಕಾದ ಹಣ", ta: "நான் அவர்களுக்குக் கொடுக்க வேண்டிய பணம்", te: "నేను వారికి ఇవ్వాల్సిన డబ్బు" })}</button></div>;
  }
  return (
    <section className="card money-out" data-testid="money-out">
      <h2>{tr({ en: "Money to pay / paid", hi: "Dena hai / diya", mr: "द्यायचे / दिले", kn: "ಕೊಡಬೇಕಾದ್ದು / ಕೊಟ್ಟಿದ್ದು", ta: "கொடுக்க வேண்டியது / கொடுத்தது", te: "ఇవ్వాల్సింది / ఇచ్చింది" })}</h2>
      <div className="row wrap">
        <button className="small-btn" onClick={() => setForm(form === "obligation" ? null : "obligation")} aria-expanded={form === "obligation"} data-testid="add-to-pay">◷ {tr({ en: "＋ To pay", hi: "＋ Dena hai", mr: "＋ द्यायचे", kn: "＋ ಕೊಡಬೇಕು", ta: "＋ கொடுக்க வேண்டும்", te: "＋ ఇవ్వాలి" })}</button>
        <button className="small-btn" onClick={() => setForm(form === "payment_out" ? null : "payment_out")} aria-expanded={form === "payment_out"} data-testid="add-paid">↑ {tr({ en: "＋ Paid", hi: "＋ Diya", mr: "＋ दिले", kn: "＋ ಕೊಟ್ಟಿದೆ", ta: "＋ கொடுத்தது", te: "＋ ఇచ్చింది" })}</button>
      </div>
      {form && (
        <form className="entry-form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
          <label className="field">{tr({ en: "Amount (₹)", hi: "Rakam (₹)", mr: "रक्कम (₹)", kn: "ಮೊತ್ತ (₹)", ta: "தொகை (₹)", te: "మొత్తం (₹)" })}
            <input autoFocus type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="money-out-amount" />
          </label>
          {form === "payment_out" && open.length === 1 && <p className="muted small">{tr({ en: "Counts against", hi: "Is bakaya mein", mr: "या बाकीत", kn: "ಇದರಿಂದ ಕಳೆಯಿರಿ", ta: "இதிலிருந்து கழி", te: "దీని నుండి తీసివేయి" })} ₹{formatINR(open[0].o.amount)} ({fmtDate(open[0].o.date)})</p>}
          {err && <p className="voice-line warn" role="alert">{tr({ en: "Could not save. Nothing was changed.", hi: "Save nahi hua. Kuch nahi badla.", mr: "जतन झाले नाही. काही बदलले नाही.", kn: "ಉಳಿಸಲು ಆಗಲಿಲ್ಲ. ಏನೂ ಬದಲಾಗಿಲ್ಲ.", ta: "சேமிக்க முடியவில்லை. எதுவும் மாறவில்லை.", te: "సేవ్ చేయలేకపోయాం. ఏమీ మారలేదు." })}</p>}
          <div className="row"><button className="small-btn primary" type="submit" disabled={busy || !(Number(amount) > 0)} data-testid="money-out-save">{tr({ en: "💾 Save", hi: "💾 Save", mr: "💾 जतन", kn: "💾 ಉಳಿಸಿ", ta: "💾 சேமி", te: "💾 సేవ్ చేయి" })}</button>
            <button className="small-btn" type="button" onClick={() => setForm(null)}>{tr({ en: "Cancel", hi: "Chhodo", mr: "रद्द", kn: "ರದ್ದು ಮಾಡಿ", ta: "ரத்து செய்", te: "రద్దు చేయి" })}</button></div>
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
              {r.kind === "obligation" && <small className="muted">{st ? `${tr({ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" })} ₹${formatINR(st.left)}` : tr({ en: "settled", hi: "chuk gaya", mr: "चुकते", kn: "ತೀರಿದೆ", ta: "தீர்ந்தது", te: "తీరింది" })}</small>}
              {r.kind === "payment_out" && r.settles && <small className="muted">{tr({ en: "against money owed", hi: "bakaya mein", mr: "बाकीत", kn: "ಕೊಡಬೇಕಾದ ಹಣದಿಂದ", ta: "கொடுக்க வேண்டிய பணத்திலிருந்து", te: "ఇవ్వాల్సిన డబ్బు నుండి" })}</small>}
              <button className="small-btn" aria-label={tr({ en: "Delete", hi: "Hatao", mr: "काढा", kn: "ಅಳಿಸಿ", ta: "நீக்கு", te: "తొలగించు" })} onClick={() => void deleteLedger(r.id)}>🗑️</button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** A shop customer's slate: each thing with its price ("-" when none was said), when, and what is still owed. */
function ShopList({ rows }: { rows: ServiceJob[] }) {
  const today = iso(new Date());
  const sorted = [...rows].sort((a, b) => (b.date + (b.at ?? "")).localeCompare(a.date + (a.at ?? "")));
  const taken = rows.reduce((a, j) => a + (j.charged ?? 0), 0), paid = rows.reduce((a, j) => a + (j.received ?? 0), 0);
  const money = (n: number) => `₹${formatINR(n)}`;
  const word = {
    item: tr({ en: "Item", hi: "Saaman", mr: "वस्तू", kn: "ವಸ್ತು", ta: "பொருள்", te: "వస్తువు" }),
    price: tr({ en: "Price", hi: "Daam", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" }),
    qty: tr({ en: "Qty", hi: "Kitna", mr: "नग", kn: "ಸಂಖ್ಯೆ", ta: "எண்", te: "సంఖ్య" }),
    bill: tr({ en: "Bill", hi: "Bill", mr: "बिल", kn: "ಬಿಲ್", ta: "பில்", te: "బిల్లు" }),
    paid: tr({ en: "Paid", hi: "Diye", mr: "दिले", kn: "ಕೊಟ್ಟರು", ta: "கொடுத்தார்", te: "ఇచ్చారు" }),
    owes: tr({ en: "Still owes", hi: "Baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "பாக்கி", te: "బాకీ" }),
    taken: tr({ en: "Taken", hi: "Liya", mr: "घेतले", kn: "ತೆಗೆದುಕೊಂಡದ್ದು", ta: "வாங்கியது", te: "తీసుకున్నది" }),
    credit: tr({ en: "On credit", hi: "Udhaar", mr: "उधारी", kn: "ಸಾಲ", ta: "கடன்", te: "అప్పు" }),
  };
  return (
    <div data-testid="shop-items">
      <div className="v4-card">
        <div className="v4-row"><span className="v4-row-main">{word.taken}</span><span className="amt">{money(taken)}</span></div>
        <div className="v4-row"><span className="v4-row-main">{word.paid}</span><span className="amt in">{money(paid)}</span></div>
        <div className="v4-row"><span className="v4-row-main"><strong>{word.owes}</strong></span><span className="amt owed" data-testid="shop-owes">{money(Math.max(0, taken - paid))}</span></div>
      </div>
      {sorted.map((j) => j.charged ? (
        <div className="v4-card" key={j.id} data-testid="shop-bill">
          <p className="v4-row-sub">{whenText(j, today)}</p>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead><tr><th style={{ textAlign: "left" }}>{word.item}</th><th style={{ textAlign: "center" }}>{word.qty}</th><th style={{ textAlign: "right" }}>{word.price}</th></tr></thead>
            <tbody>
              {(j.items?.length ? cleanItems(j.items) : [{ name: word.credit, qty: null, amount: null }]).map((i, n) => (
                <tr key={n}><td style={{ padding: "6px 0" }}>{i.name}</td><td style={{ textAlign: "center" }}>{i.qty ?? "-"}</td><td style={{ textAlign: "right" }}>{i.amount != null ? money(i.amount) : "-"}</td></tr>
              ))}
            </tbody>
            <tfoot><tr style={{ borderTop: "1px solid var(--line, #ddd)" }}><th style={{ textAlign: "left", paddingTop: 6 }} colSpan={2}>{word.bill}</th><th style={{ textAlign: "right", paddingTop: 6 }}>{money(j.charged)}</th></tr></tfoot>
          </table>
        </div>
      ) : (
        <div className="v4-card" key={j.id}>
          <div className="v4-row"><span className="v4-row-main"><span className="v4-row-title">{word.paid}</span><span className="v4-row-sub">{whenText(j, today)}</span></span><span className="amt in">{money(j.received ?? 0)}</span></div>
        </div>
      ))}
    </div>
  );
}

export function JobDetail({ jobKey }: { jobKey: string }) {
  const l = getUi();
  const services = useLiveQuery(() => db.services.toArray(), [], []);
  const rows = services.filter((j) => nameKey(j.name) === jobKey).sort((a, b) => b.date.localeCompare(a.date));
  if (!rows.length) return <p className="card">{tr({ en: "No jobs saved with this name.", hi: "Is naam se koi kaam nahi.", mr: "या नावाने काम नाही.", kn: "ಈ ಹೆಸರಿನಲ್ಲಿ ಯಾವ ಕೆಲಸವೂ ಉಳಿಸಿಲ್ಲ.", ta: "இந்தப் பெயரில் எந்த வேலையும் சேமிக்கப்படவில்லை.", te: "ఈ పేరుతో ఏ పనీ సేవ్ కాలేదు." })}</p>;
  const received = rows.reduce((a, j) => a + (j.received ?? 0), 0);
  const charged = rows.filter((j) => j.charged != null).reduce((a, j) => a + (j.charged ?? 0), 0);
  const shop = rows.some((j) => j.items?.length); // a shop customer whose things were written
  return (
    <div className="job-detail">
      <h1>{rows[0].name}</h1>
      {!shop && <p className="answer-headline" data-testid="job-received"><span className="hl-figure dir-text-in">₹{formatINR(received)}</span><span className="hl-rest"> · {copy.received[l]}{charged ? ` · ${copy.charged[l]} ₹${formatINR(charged)}` : ""}</span></p>}
      {shop ? <>
        <ShopList rows={rows} />
        <details className="v4-fold" data-testid="full-entries">
          <summary>{tr({ en: "Full entries", hi: "Poori entries", mr: "सर्व नोंदी", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳು", ta: "அனைத்துப் பதிவுகள்", te: "అన్ని నమోదులు" })}</summary>
          <MoneyTable testid="job-table" model={jobsTable(rows, l, rows[0].name, { showJob: false })} />
        </details>
      </> : <>
      {/* plan.md T4: price, received and balance per job */}
      <MoneyTable testid="job-table" model={jobsTable(rows, l, rows[0].name, { showJob: false })} />
      </>}
      <p><a href={recordsHref({ party: `job:${jobKey}` })}>{tr({ en: "View in records", hi: "Records mein dekho", mr: "नोंदींमध्ये पाहा", kn: "ದಾಖಲೆಗಳಲ್ಲಿ ನೋಡಿ", ta: "பதிவுகளில் பாருங்கள்", te: "రికార్డులలో చూడండి" })}</a></p>
    </div>
  );
}
