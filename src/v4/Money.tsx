import { useLiveQuery } from "dexie-react-hooks";
import { loadAll, recordsHref } from "../lib/records";
import { paidOut, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import type { Household, ScreenLang, Worker } from "../lib/types";
import { monthKey, monthLabelUi } from "../lib/dates";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { householdLabel } from "../lib/phrases";
import { ENGINE_INFO, moneyWords, PARTY, SPEND_HEADS, spendPartyId, type Engine } from "../lib/categories";
import { partyFor } from "./Work";
import { Avatar, Icon, KindBadge } from "./icons";
import { MONEY } from "./labels";
import { moneyFigures } from "./moneyFigures";

type Tr = Record<ScreenLang, string>;
const inr = (n: number) => `₹${formatINR(n)}`;

/** Hisaab (reference screen 04): one big number on a black card with how many people it is owed by, what came
 *  in and what went out, then "Your Hisaab": one row per kind of work, each opening its own list. Every figure
 *  appears once; the period is chosen once at the top. */
export function Money({ query, worker }: { query: Record<string, string>; worker: Worker }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const period = query.period ?? thisMonth;
  const focus = (query.engine || "") as Engine | "";
  const href = (p: string, e: string) => `#/overview?period=${p}${e ? `&engine=${e}` : ""}`;
  const setPeriod = (p: string) => { window.location.hash = href(p, focus); };
  if (!data) return <div className="v4-page" aria-busy="true" />;

  const { engines, primary, month, salaryRows, feeRows, owingCustomers, owingJobs, servicePending, owingPeople, received, spendRows, spent, hero, parts } = moneyFigures(data, worker, period, thisMonth);
  // A diary with nothing in it shows that, not a made-up ₹0 (blueprint §5).
  const empty = !data.entries.length && !data.payments.length && !data.services.length && !data.ledger.length;
  const none = <span className="v4-row-none">{tr({ en: "Nothing yet", hi: "Abhi kuch nahi", mr: "अजून काही नाही", kn: "ಇನ್ನೂ ಏನೂ ಇಲ್ಲ", ta: "இன்னும் இல்லை", te: "ఇంకా ఏమీ లేదు" })}</span>;
  const ml = monthLabelUi(month, l);
  const po = paidOut(data.ledger, null, period);
  const tp = toPay(data.ledger);
  const owedBy = [...new Set(tp.items.filter((s) => s.left > 0).map((s) => s.o.party_id))].filter((id) => !id.startsWith("spend-"));
  const spendOnly = engines.every((e) => e === "spend");

  const monthList = (rows: { h: Household; p: ReturnType<typeof computePayday> }[], title: Tr, collect: boolean) => rows.length > 0 && (
    <section className="v4-sec" data-testid={collect ? "ov-fees" : "ov-expected"}>
      <div className="v4-sec-head"><h2>{tr(title)} · {ml}</h2></div>
      <ul className="v4-list cards">
        {rows.map(({ h, p }) => {
          const pct = p.due > 0 ? Math.min(100, Math.round((p.received / p.due) * 100)) : p.received > 0 ? 100 : 0;
          return (
            <li key={h.id}>
              <a className="v4-row v4-house-money" href={`#/people/${encodeURIComponent(h.id)}`}>
                <Avatar name={h.display_name} size={44} />
                <span className="v4-row-main">
                  <span className="v4-row-title">{householdLabel(h, l)}</span>
                  <span className="v4-row-sub">{inr(p.received)} / {inr(p.due)}</span>
                  <span className="v4-progress" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                </span>
                <span className="v4-row-end">
                  {p.pending > 0
                    ? <span className="amt owed">{inr(p.pending)}</span>
                    : <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದೆ", ta: "கிடைத்தது", te: "వచ్చింది" })}</span>}
                </span>
              </a>
            </li>
          );
        })}
      </ul>
    </section>
  );

  const serviceList = (testid: string, list: { key: string; name: string; left: number }[], credit: boolean, title: Tr) => (
    <section className="v4-sec" key={testid} data-testid={testid}>
      <div className="v4-sec-head"><h2>{tr(title)}</h2><span className="v4-pill muted">{tr({ en: "till today", hi: "aaj tak", mr: "आजपर्यंत", kn: "ಇವತ್ತಿನವರೆಗೆ", ta: "இன்று வரை", te: "ఈరోజు వరకు" })}</span></div>
      <ul className="v4-list cards">
        {list.slice(0, 20).map((c) => (
          <li key={c.key}>
            <a className="v4-row" href={`#/people/job/${encodeURIComponent(c.key)}`}>
              <Avatar name={c.name} size={44} kind={credit ? "person" : "job"} />
              <span className="v4-row-main"><span className="v4-row-title">{c.name}</span></span>
              <span className="amt owed">{inr(c.left)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );

  // One kind of work's own list: opened from its row under "Your Hisaab".
  const engineSection = (e: Engine) => {
        if (e === "salary") return <div key="salary">{monthList(salaryRows, PARTY[partyFor(worker, "salary")].many, false)}</div>;
    if (e === "fees") return <div key="fees">{monthList(feeRows, PARTY[partyFor(worker, "fees")].many, true)}</div>;
    if (e === "spend") return (
      <section className="v4-sec" key="spend" data-testid="ov-spend">
        <div className="v4-sec-head"><h2>{tr({ en: "Where it went", hi: "Paisa kahan gaya", mr: "पैसे कुठे गेले", kn: "ಹಣ ಎಲ್ಲಿ ಹೋಯ್ತು", ta: "பணம் எங்கே போனது", te: "డబ్బు ఎక్కడికి పోయింది" })}</h2></div>
        <ul className="v4-list cards">
          {SPEND_HEADS.map((x) => ({ x, n: spendRows.filter((r) => r.party_id === spendPartyId(x.id)).reduce((a, r) => a + r.amount, 0) })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n).map(({ x, n }) => (
            <li key={x.id}><div className="v4-row">
              <span className="kind-badge tone-out" style={{ width: 44, height: 44 }}><Icon name={x.icon as "coins"} size={22} /></span>
              <span className="v4-row-main"><span className="v4-row-title">{tr(x.name)}</span></span>
              <span className="amt out">{inr(n)}</span>
            </div></li>
          ))}
          {spent === 0 && <li className="v4-empty">{tr({ en: "Nothing spent in this period.", hi: "Is samay koi kharcha nahi.", mr: "या काळात खर्च नाही.", kn: "ಈ ಅವಧಿಯಲ್ಲಿ ಖರ್ಚಿಲ್ಲ.", ta: "இந்தக் காலத்தில் செலவு இல்லை.", te: "ఈ కాలంలో ఖర్చు లేదు." })}</li>}
        </ul>
      </section>
    );
    // Credit book: who still owes, most first. Jobs: what is still to come, per job. Never one mixed list.
    if (e === "credit" && owingCustomers.length > 0) return serviceList("ov-customers", owingCustomers, true,
      { en: "Customers who owe", hi: "Jinka udhaar baaki hai", mr: "ज्यांची उधारी बाकी आहे", kn: "ಸಾಲ ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರು", ta: "கடன் பாக்கி உள்ள வாடிக்கையாளர்கள்", te: "అప్పు బాకీ ఉన్న కస్టమర్లు" });
    if (e === "jobs" && owingJobs.length > 0) return serviceList("ov-jobs", owingJobs, false,
      { en: "Jobs still to be paid", hi: "Kaam jinka paisa baaki hai", mr: "पैसे बाकी असलेली कामे", kn: "ಹಣ ಬಾಕಿ ಇರುವ ಕೆಲಸಗಳು", ta: "பணம் பாக்கி உள்ள வேலைகள்", te: "డబ్బు బాకీ ఉన్న పనులు" });
    return null;
  };
  const shown: Engine[] = [...engines, ...(["credit", "jobs"] as const).filter((e) => !engines.includes(e))];
  const creditLeft = owingCustomers.reduce((a, c) => a + c.left, 0);
  const engineAmount: Record<Engine, number> = {
    salary: salaryRows.reduce((a, x) => a + x.p.pending, 0),
    fees: feeRows.reduce((a, x) => a + x.p.pending, 0),
    credit: engines.includes("credit") ? creditLeft : 0,
    jobs: engines.includes("credit") ? servicePending - creditLeft : servicePending,
    spend: spent,
  };
  const pick = shown.includes(focus as Engine) ? (focus as Engine) : null;

  return (
    <div className="v4-page" data-testid="money">
      <header className="v4-page-head"><h1>{tr(MONEY)}</h1></header>
      <div className="v4-seg" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}>
        {([[thisMonth, { en: "This month", hi: "Is mahine", mr: "हा महिना", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }], [lastMonth, { en: "Last month", hi: "Pichhla", mr: "मागचा", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }], ["", { en: "All", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }]] as const).map(([v, t]) => (
          <button key={v || "all"} className={period === v ? "on" : ""} aria-pressed={period === v} onClick={() => setPeriod(v)} data-testid={`ov-period-${v || "all"}`}>{tr(t)}</button>
        ))}
      </div>

      {pick ? (
        <>
          <a className="v4-back" href={href(period, "")} data-testid="ov-back"><Icon name="left" size={20} />{tr(MONEY)}</a>
          <div data-testid={`ov-engine-${pick}`}>
            {engineSection(pick) || <p className="v4-empty">{tr({ en: "Nothing still to get here.", hi: "Yahan kuch baaki nahi.", mr: "इथे काही बाकी नाही.", kn: "ಇಲ್ಲಿ ಏನೂ ಬಾಕಿ ಇಲ್ಲ.", ta: "இங்கே எதுவும் பாக்கி இல்லை.", te: "ఇక్కడ ఏమీ బాకీ లేదు." })}</p>}
          </div>
        </>
      ) : <>
      <section className="v4-hero ink" style={{ marginTop: 14 }} data-testid="ov-hero">
        <p className="v4-hero-label">{tr(hero.label)}</p>
        {empty
          ? <p className="v4-hero-none" data-testid="ov-to-get">{tr({ en: "Nothing written yet.", hi: "Abhi kuch nahi likha.", mr: "अजून काही लिहिले नाही.", kn: "ಇನ್ನೂ ಏನೂ ಬರೆದಿಲ್ಲ.", ta: "இன்னும் எதுவும் எழுதவில்லை.", te: "ఇంకా ఏమీ రాయలేదు." })}</p>
          : <p className="v4-hero-amt" data-testid="ov-to-get">{inr(hero.amount)}</p>}
        {!empty && hero.tone === "owed" && owingPeople > 0 && (
          <p className="v4-hero-across" data-testid="ov-across">{owingPeople === 1
            ? tr({ en: "From 1 person", hi: "1 vyakti se", mr: "1 व्यक्तीकडून", kn: "1 ವ್ಯಕ್ತಿಯಿಂದ", ta: "1 நபரிடமிருந்து", te: "1 వ్యక్తి నుండి" })
            : tr({ en: `Across ${owingPeople} people`, hi: `${owingPeople} logon se`, mr: `${owingPeople} लोकांकडून`, kn: `${owingPeople} ಜನರಿಂದ`, ta: `${owingPeople} பேரிடமிருந்து`, te: `${owingPeople} మంది నుండి` })}</p>
        )}
        {hero.tone === "owed" && parts.length > 1 && (
          <div className="v4-hero-stats" data-testid="ov-parts">
            {parts.map((p) => <div key={p.key}><small>{tr(p.label)}</small><b>{inr(p.amount)}</b></div>)}
          </div>
        )}
      </section>

      {!spendOnly && (
        <div className="v4-tiles two" style={{ marginTop: 14 }}>
          <a className="v4-tile" href={recordsHref({ dir: "in", period })} data-testid="ov-received">
            <KindBadge kind="in" size={34} />
            <span className="v4-tile-label">{tr(moneyWords(primary === "spend" ? "salary" : primary).got)}</span>
            <span className="v4-tile-amt amt in">{inr(received)}</span>
          </a>
          <a className="v4-tile" href={recordsHref({ kind: "paid", period })} data-testid="ov-paid">
            <KindBadge kind="out" size={34} />
            <span className="v4-tile-label">{tr({ en: "Paid out", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" })}</span>
            {po.recorded ? <span className="v4-tile-amt amt out">{inr(po.total)}</span> : none}
          </a>
        </div>
      )}

      <section className="v4-sec" data-testid="ov-engines">
        <div className="v4-sec-head"><h2>{tr({ en: "Your Hisaab", hi: "Aapka hisaab", mr: "तुमचा हिशोब", kn: "ನಿಮ್ಮ ಲೆಕ್ಕ", ta: "உங்கள் கணக்கு", te: "మీ లెక్క" })}</h2></div>
        <ul className="v4-group v4-list">
          {shown.map((e) => (
            <li key={e}>
              <a className="v4-row" href={href(period, e)} data-testid={`ov-open-${e}`}>
                <span className="kind-badge tone-out" style={{ width: 44, height: 44 }} aria-hidden="true"><Icon name={ENGINE_INFO[e].icon} size={22} /></span>
                <span className="v4-row-main">
                  <span className="v4-row-title">{tr(ENGINE_INFO[e].name)}</span>
                  <span className="v4-row-sub">{tr(ENGINE_INFO[e].line)}</span>
                </span>
                {engineAmount[e] > 0 && <span className={`amt ${e === "spend" ? "out" : "owed"}`}>{inr(engineAmount[e])}</span>}
                <Icon name="right" size={20} />
              </a>
            </li>
          ))}
        </ul>
      </section>

      {owedBy.length > 0 && (
        <section className="v4-sec">
          <div className="v4-sec-head"><h2>{tr({ en: "You still owe", hi: "Aapko dena baaki", mr: "तुम्हाला द्यायचे बाकी", kn: "ನೀವು ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "நீங்கள் இன்னும் கொடுக்க வேண்டியது", te: "మీరు ఇంకా ఇవ్వాల్సింది" })}</h2></div>
          <ul className="v4-list cards">
            {owedBy.map((id) => {
              const h = data.households.find((x) => x.id === id);
              const left = tp.items.filter((s) => s.o.party_id === id).reduce((a, s) => a + s.left, 0);
              return (
                <li key={id}>
                  <a className="v4-row" href={`#/people/${encodeURIComponent(id)}`}>
                    <Avatar name={h?.display_name ?? "?"} size={44} kind="person" />
                    <span className="v4-row-main"><span className="v4-row-title">{h ? householdLabel(h, l) : "?"}</span></span>
                    <span className="amt owed">{inr(left)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      </>}

      <a className="v4-btn block" href={recordsHref({ period })} data-testid="ov-all-entries"><Icon name="list" size={20} />{tr({ en: "See every entry", hi: "Saari entries dekho", mr: "सर्व नोंदी पाहा", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳನ್ನು ನೋಡಿ", ta: "எல்லாப் பதிவுகளையும் பாருங்கள்", te: "అన్ని నమోదులు చూడండి" })}</a>
    </div>
  );
}
