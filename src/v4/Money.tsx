import { useLiveQuery } from "dexie-react-hooks";
import { loadAll, recordsHref } from "../lib/records";
import { advancesIn, paidOut, salaryIn, serviceIn, serviceOutstanding, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import type { Household, ScreenLang, Worker } from "../lib/types";
import { monthKey, monthLabelUi } from "../lib/dates";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { householdLabel } from "../lib/phrases";
import { creditByCustomer, moneyWords, PARTY, SPEND_HEADS, spendPartyId } from "../lib/categories";
import { enginesInOrder, partyFor, splitParties } from "./Work";
import { Avatar, Icon, KindBadge } from "./icons";

type Tr = Record<ScreenLang, string>;
const inr = (n: number) => `₹${formatINR(n)}`;

/** Money: one big number for her kind of work, what came in and what went out, then one list per kind of
 *  work. Every figure appears once; the period is chosen once at the top. */
export function Money({ query, worker }: { query: Record<string, string>; worker: Worker }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const period = query.period ?? thisMonth;
  const setPeriod = (p: string) => { window.location.hash = `#/overview?period=${p}`; };
  if (!data) return <div className="v4-page" aria-busy="true" />;

  const engines = enginesInOrder(worker);
  const primary = engines[0] ?? "salary";
  const month = period || thisMonth; // monthly money is worked out per month
  const ml = monthLabelUi(month, l);
  const { salary, fees } = splitParties(data.households, engines);
  const pay = (hs: Household[]) => hs.map((h) => ({ h, p: computePayday(h, data.entries, month, data.payments) }));
  const salaryRows = pay(salary), feeRows = pay(fees);
  const monthlyPending = [...salaryRows, ...feeRows].reduce((a, x) => a + x.p.pending, 0);
  const credit = engines.includes("credit");
  const customers = creditByCustomer(data.services).filter((c) => c.left > 0);
  // A credit book carries over from month to month, so what customers owe is always "till today".
  const servicePending = credit ? customers.reduce((a, c) => a + c.left, 0) : serviceOutstanding(data.services, period).total;
  const toGet = monthlyPending + servicePending;
  const received = advancesIn(data.entries, null, period).total + salaryIn(data.payments, null, period).total + serviceIn(data.services, period).total;
  const inPeriod = (d: string) => !period || d.startsWith(period);
  const spendRows = data.ledger.filter((r) => r.party_id.startsWith("spend-") && r.kind === "payment_out" && !r.deleted && inPeriod(r.date));
  const spent = spendRows.reduce((a, r) => a + r.amount, 0);
  const po = paidOut(data.ledger, null, period);
  const tp = toPay(data.ledger);
  const owedBy = [...new Set(tp.items.filter((s) => s.left > 0).map((s) => s.o.party_id))].filter((id) => !id.startsWith("spend-"));
  const spendOnly = engines.every((e) => e === "spend");
  const hero = primary === "spend" ? { label: moneyWords("spend").toGet, amount: spent, tone: "out" } : { label: moneyWords(primary).toGet, amount: toGet, tone: "owed" };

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

  return (
    <div className="v4-page" data-testid="money">
      <header className="v4-page-head"><h1>{tr({ en: "Money", hi: "Paisa", mr: "पैसे", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" })}</h1></header>
      <div className="v4-seg" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}>
        {([[thisMonth, { en: "This month", hi: "Is mahine", mr: "हा महिना", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }], [lastMonth, { en: "Last month", hi: "Pichhla", mr: "मागचा", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }], ["", { en: "All", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }]] as const).map(([v, t]) => (
          <button key={v || "all"} className={period === v ? "on" : ""} aria-pressed={period === v} onClick={() => setPeriod(v)} data-testid={`ov-period-${v || "all"}`}>{tr(t)}</button>
        ))}
      </div>

      <section className={`v4-hero ${hero.tone === "owed" && toGet === 0 && received > 0 ? "settled" : ""}`} style={{ marginTop: 14 }}>
        <p className="v4-hero-label">{tr(hero.label)}</p>
        <p className="v4-hero-amt" data-testid="ov-to-get">{inr(hero.amount)}</p>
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
            <span className="v4-tile-amt amt out">{inr(po.total)}</span>
          </a>
        </div>
      )}

      {engines.map((e) => {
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
        // jobs and credit: who still owes, most first (shown once even if she picked both)
        if (e === engines.find((x) => x === "jobs" || x === "credit") && customers.length > 0) return (
          <section className="v4-sec" key="customers" data-testid="ov-customers">
            <div className="v4-sec-head"><h2>{tr({ en: "Customers who owe", hi: "Jinka baaki hai", mr: "ज्यांचे बाकी आहे", kn: "ಬಾಕಿ ಇರುವ ಗ್ರಾಹಕರು", ta: "பாக்கி உள்ள வாடிக்கையாளர்கள்", te: "బాకీ ఉన్న కస్టమర్లు" })}</h2></div>
            <ul className="v4-list cards">
              {customers.slice(0, 20).map((c) => (
                <li key={c.key}>
                  <a className="v4-row" href={`#/people/job/${encodeURIComponent(c.key)}`}>
                    <Avatar name={c.name} size={44} kind="person" />
                    <span className="v4-row-main"><span className="v4-row-title">{c.name}</span></span>
                    <span className="amt owed">{inr(c.left)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </section>
        );
        return null;
      })}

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

      <a className="v4-btn block" href={recordsHref({ period })} data-testid="ov-all-entries"><Icon name="list" size={20} />{tr({ en: "See every entry", hi: "Saari entries dekho", mr: "सर्व नोंदी पाहा", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳನ್ನು ನೋಡಿ", ta: "எல்லாப் பதிவுகளையும் பாருங்கள்", te: "అన్ని నమోదులు చూడండి" })}</a>
    </div>
  );
}
