import { useLiveQuery } from "dexie-react-hooks";
import { loadAll, recordsHref } from "../lib/records";
import { advancesIn, paidOut, salaryIn, serviceIn, serviceOutstanding, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { isEmployer } from "../lib/types";
import { monthKey, monthLabel } from "../lib/dates";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { householdLabel } from "../lib/phrases";
import { Avatar, Icon, KindBadge } from "./icons";

/** Money: what is still to get, what came in, what went out — for one clearly named period. */
export function Money({ query }: { query: Record<string, string> }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const period = query.period ?? thisMonth;
  const setPeriod = (p: string) => { window.location.hash = `#/overview?period=${p}`; };
  if (!data) return <div className="v4-page" aria-busy="true" />;
  const month = period || thisMonth; // salary is worked out per month
  const ml = monthLabel(month, l === "hi" ? "en" : l);
  const ai = advancesIn(data.entries, null, period);
  const si = salaryIn(data.payments, null, period);
  const sv = serviceIn(data.services, period);
  const received = ai.total + si.total + sv.total;
  const po = paidOut(data.ledger, null, period);
  const tp = toPay(data.ledger);
  const employers = data.households.filter(isEmployer);
  const paydays = employers.map((h) => ({ h, p: computePayday(h, data.entries, month, data.payments) }));
  const salaryPending = paydays.reduce((a, x) => a + x.p.pending, 0);
  const expected = paydays.reduce((a, x) => a + x.p.monthly_pay + x.p.extras - x.p.leave_deduction, 0);
  const so = serviceOutstanding(data.services, period);
  const toGet = salaryPending + so.total;
  const label = period === "" ? tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा" }) : monthLabel(period, l === "hi" ? "en" : l);
  const owedBy = [...new Set(tp.items.filter((s) => s.left > 0).map((s) => s.o.party_id))];

  return (
    <div className="v4-page" data-testid="money">
      <header className="v4-page-head"><h1>{tr({ en: "Money", hi: "Paisa", mr: "पैसे" })}</h1></header>
      <div className="v4-seg" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी" })}>
        {([[thisMonth, { en: "This month", hi: "Is mahine", mr: "हा महिना" }], [lastMonth, { en: "Last month", hi: "Pichhla", mr: "मागचा" }], ["", { en: "All", hi: "Sab", mr: "सर्व" }]] as const).map(([v, t]) => (
          <button key={v || "all"} className={period === v ? "on" : ""} aria-pressed={period === v} onClick={() => setPeriod(v)} data-testid={`ov-period-${v || "all"}`}>{tr(t)}</button>
        ))}
      </div>
      <p className="v4-fine v4-period" data-testid="ov-period"><Icon name="calendar" size={16} />{label}</p>

      <section className={`v4-hero ${toGet === 0 && received > 0 ? "settled" : ""}`}>
        <p className="v4-hero-label">{tr({ en: "Still to get", hi: "Abhi milna baaki", mr: "अजून मिळायचे" })}{period === "" ? ` · ${ml}` : ""}</p>
        <p className="v4-hero-amt" data-testid="ov-to-get">₹{formatINR(toGet)}</p>
        <div className="v4-hero-stats">
          <div><small>{tr({ en: "Salary", hi: "Tankhwah", mr: "पगार" })}</small><b>₹{formatINR(salaryPending)}</b></div>
          <div><small>{tr({ en: "Jobs", hi: "Kaam", mr: "कामे" })}</small><b>₹{formatINR(so.total)}</b></div>
          <div><small>{tr({ en: "Expected", hi: "Banta", mr: "अपेक्षित" })}</small><b>₹{formatINR(expected)}</b></div>
        </div>
      </section>

      <div className="v4-tiles" style={{ marginTop: 14 }}>
        <a className="v4-tile" href={recordsHref({ dir: "in", period })} data-testid="ov-received">
          <KindBadge kind="in" size={34} />
          <span className="v4-tile-label">{tr({ en: "Received", hi: "Mila", mr: "मिळाले" })}</span>
          <span className="v4-tile-amt amt in">₹{formatINR(received)}</span>
        </a>
        <a className="v4-tile" href={recordsHref({ kind: "paid", period })} data-testid="ov-paid">
          <KindBadge kind="out" size={34} />
          <span className="v4-tile-label">{tr({ en: "Paid out", hi: "Diya", mr: "दिले" })}</span>
          <span className="v4-tile-amt amt out">₹{formatINR(po.total)}</span>
        </a>
        <a className="v4-tile" href={recordsHref({ kind: "to_pay", open: "1" })} data-testid="ov-to-pay">
          <KindBadge kind="owed" size={34} />
          <span className="v4-tile-label">{tr({ en: "You owe", hi: "Dena baaki", mr: "द्यायचे" })}</span>
          <span className="v4-tile-amt amt owed">{tp.recorded ? `₹${formatINR(tp.left)}` : "—"}</span>
        </a>
      </div>
      {received > 0 && (
        <p className="v4-fine">{tr({ en: "Received", hi: "Mila", mr: "मिळाले" })}: {tr({ en: "salary", hi: "tankhwah", mr: "पगार" })} ₹{formatINR(si.total)} · {tr({ en: "advances", hi: "advance", mr: "उचल" })} ₹{formatINR(ai.total)} · {tr({ en: "jobs", hi: "kaam", mr: "कामे" })} ₹{formatINR(sv.total)}</p>
      )}

      <section className="v4-sec" id="ov-expected" data-testid="ov-expected">
        <div className="v4-sec-head"><h2>{tr({ en: "Each house", hi: "Har ghar", mr: "प्रत्येक घर" })} · {ml}</h2></div>
        {!paydays.length && <div className="v4-empty">{tr({ en: "No houses yet.", hi: "Abhi koi ghar nahi.", mr: "अजून घर नाही." })}</div>}
        <ul className="v4-list cards">
          {paydays.map(({ h, p }) => {
            const pct = p.due > 0 ? Math.min(100, Math.round((p.received / p.due) * 100)) : p.received > 0 ? 100 : 0;
            return (
              <li key={h.id}>
                <a className="v4-row v4-house-money" href={`#/people/${encodeURIComponent(h.id)}`}>
                  <Avatar name={h.display_name} size={44} />
                  <span className="v4-row-main">
                    <span className="v4-row-title">{householdLabel(h, l)}</span>
                    <span className="v4-row-sub">{tr({ en: "Got", hi: "Mila", mr: "मिळाले" })} ₹{formatINR(p.received)} / ₹{formatINR(p.due)}</span>
                    <span className="v4-progress" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                  </span>
                  <span className="v4-row-end">
                    {p.pending > 0
                      ? <><span className="amt owed">₹{formatINR(p.pending)}</span><small className="v4-row-sub">{tr({ en: "to get", hi: "baaki", mr: "बाकी" })}</small></>
                      : <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले" })}</span>}
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      </section>

      {owedBy.length > 0 && (
        <section className="v4-sec">
          <div className="v4-sec-head"><h2>{tr({ en: "You still owe", hi: "Aapko dena baaki", mr: "तुम्हाला द्यायचे बाकी" })}</h2></div>
          <ul className="v4-list cards">
            {owedBy.map((id) => {
              const h = data.households.find((x) => x.id === id);
              const left = tp.items.filter((s) => s.o.party_id === id).reduce((a, s) => a + s.left, 0);
              return (
                <li key={id}>
                  <a className="v4-row" href={`#/people/${encodeURIComponent(id)}`}>
                    <Avatar name={h?.display_name ?? "?"} size={44} kind="person" />
                    <span className="v4-row-main"><span className="v4-row-title">{h ? householdLabel(h, l) : "?"}</span></span>
                    <span className="amt owed">₹{formatINR(left)}</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <a className="v4-btn block" href={recordsHref({ period })} data-testid="ov-all-entries"><Icon name="list" size={20} />{tr({ en: "See every entry", hi: "Saari entries dekho", mr: "सर्व नोंदी पाहा" })}</a>
    </div>
  );
}
