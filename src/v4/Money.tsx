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
  const label = period === "" ? tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" }) : monthLabel(period, l === "hi" ? "en" : l);
  const owedBy = [...new Set(tp.items.filter((s) => s.left > 0).map((s) => s.o.party_id))];

  return (
    <div className="v4-page" data-testid="money">
      <header className="v4-page-head"><h1>{tr({ en: "Money", hi: "Paisa", mr: "पैसे", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" })}</h1></header>
      <div className="v4-seg" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}>
        {([[thisMonth, { en: "This month", hi: "Is mahine", mr: "हा महिना", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }], [lastMonth, { en: "Last month", hi: "Pichhla", mr: "मागचा", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }], ["", { en: "All", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }]] as const).map(([v, t]) => (
          <button key={v || "all"} className={period === v ? "on" : ""} aria-pressed={period === v} onClick={() => setPeriod(v)} data-testid={`ov-period-${v || "all"}`}>{tr(t)}</button>
        ))}
      </div>
      <p className="v4-fine v4-period" data-testid="ov-period"><Icon name="calendar" size={16} />{label}</p>

      <section className={`v4-hero ${toGet === 0 && received > 0 ? "settled" : ""}`}>
        <p className="v4-hero-label">{tr({ en: "Still to get", hi: "Abhi milna baaki", mr: "अजून मिळायचे", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" })}{period === "" ? ` · ${ml}` : ""}</p>
        <p className="v4-hero-amt" data-testid="ov-to-get">₹{formatINR(toGet)}</p>
        <div className="v4-hero-stats">
          <div><small>{tr({ en: "Salary", hi: "Tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" })}</small><b>₹{formatINR(salaryPending)}</b></div>
          <div><small>{tr({ en: "Jobs", hi: "Kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" })}</small><b>₹{formatINR(so.total)}</b></div>
          <div><small>{tr({ en: "Expected", hi: "Banta", mr: "अपेक्षित", kn: "ಬರಬೇಕಾದ್ದು", ta: "வர வேண்டியது", te: "రావాల్సింది" })}</small><b>₹{formatINR(expected)}</b></div>
        </div>
      </section>

      <div className="v4-tiles" style={{ marginTop: 14 }}>
        <a className="v4-tile" href={recordsHref({ dir: "in", period })} data-testid="ov-received">
          <KindBadge kind="in" size={34} />
          <span className="v4-tile-label">{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}</span>
          <span className="v4-tile-amt amt in">₹{formatINR(received)}</span>
        </a>
        <a className="v4-tile" href={recordsHref({ kind: "paid", period })} data-testid="ov-paid">
          <KindBadge kind="out" size={34} />
          <span className="v4-tile-label">{tr({ en: "Paid out", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" })}</span>
          <span className="v4-tile-amt amt out">₹{formatINR(po.total)}</span>
        </a>
        <a className="v4-tile" href={recordsHref({ kind: "to_pay", open: "1" })} data-testid="ov-to-pay">
          <KindBadge kind="owed" size={34} />
          <span className="v4-tile-label">{tr({ en: "You owe", hi: "Dena baaki", mr: "द्यायचे", kn: "ನೀವು ಕೊಡಬೇಕು", ta: "நீங்கள் கொடுக்க வேண்டும்", te: "మీరు ఇవ్వాలి" })}</span>
          <span className="v4-tile-amt amt owed">{tp.recorded ? `₹${formatINR(tp.left)}` : "—"}</span>
        </a>
      </div>
      {received > 0 && (
        <p className="v4-fine">{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}: {tr({ en: "salary", hi: "tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" })} ₹{formatINR(si.total)} · {tr({ en: "advances", hi: "advance", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" })} ₹{formatINR(ai.total)} · {tr({ en: "jobs", hi: "kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" })} ₹{formatINR(sv.total)}</p>
      )}

      <section className="v4-sec" id="ov-expected" data-testid="ov-expected">
        <div className="v4-sec-head"><h2>{tr({ en: "Each house", hi: "Har ghar", mr: "प्रत्येक घर", kn: "ಪ್ರತಿ ಮನೆ", ta: "ஒவ்வொரு வீடும்", te: "ప్రతి ఇల్లు" })} · {ml}</h2></div>
        {!paydays.length && <div className="v4-empty">{tr({ en: "No houses yet.", hi: "Abhi koi ghar nahi.", mr: "अजून घर नाही.", kn: "ಇನ್ನೂ ಮನೆಗಳಿಲ್ಲ.", ta: "இன்னும் வீடுகள் இல்லை.", te: "ఇంకా ఇళ్ళు లేవు." })}</div>}
        <ul className="v4-list cards">
          {paydays.map(({ h, p }) => {
            const pct = p.due > 0 ? Math.min(100, Math.round((p.received / p.due) * 100)) : p.received > 0 ? 100 : 0;
            return (
              <li key={h.id}>
                <a className="v4-row v4-house-money" href={`#/people/${encodeURIComponent(h.id)}`}>
                  <Avatar name={h.display_name} size={44} />
                  <span className="v4-row-main">
                    <span className="v4-row-title">{householdLabel(h, l)}</span>
                    <span className="v4-row-sub">{tr({ en: "Got", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })} ₹{formatINR(p.received)} / ₹{formatINR(p.due)}</span>
                    <span className="v4-progress" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
                  </span>
                  <span className="v4-row-end">
                    {p.pending > 0
                      ? <><span className="amt owed">₹{formatINR(p.pending)}</span><small className="v4-row-sub">{tr({ en: "to get", hi: "baaki", mr: "बाकी", kn: "ಸಿಗಬೇಕು", ta: "பாக்கி", te: "రావాలి" })}</small></>
                      : <span className="v4-pill in"><Icon name="check" size={14} />{tr({ en: "Paid", hi: "Mil gaya", mr: "मिळाले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" })}</span>}
                  </span>
                </a>
              </li>
            );
          })}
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
                    <span className="amt owed">₹{formatINR(left)}</span>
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
