import { useLiveQuery } from "dexie-react-hooks";
import { loadAll, recordsHref } from "../lib/records";
import { advancesIn, paidOut, salaryIn, serviceIn, serviceOutstanding, toPay } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { isEmployer } from "../lib/types";
import { monthKey, monthLabel } from "../lib/dates";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { householdLabel } from "../lib/phrases";
import { MoneyTable } from "./MoneyTable";
import { overviewTable } from "../lib/present";

/** Overview: received, paid, still to receive and still to pay for a clearly labelled period. */
export function Overview({ query }: { query: Record<string, string> }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const now = new Date();
  const thisMonth = monthKey(now);
  const lastMonth = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
  const period = query.period ?? thisMonth;
  const setPeriod = (p: string) => { window.location.hash = `#/overview?period=${p}`; };
  if (!data) return <p className="muted">…</p>;
  const month = period || thisMonth; // salary is calculated per month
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
  const label = period === "" ? tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" }) : monthLabel(period, l === "hi" ? "en" : l);
  return (
    <div className="overview">
      <header className="page-head">
        <h1>{tr({ en: "Overview", hi: "Saransh", mr: "आढावा", kn: "ಸಾರಾಂಶ", ta: "சுருக்கம்", te: "సారాంశం" })}</h1>
        <div className="seg" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}>
          {([[thisMonth, { en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }], [lastMonth, { en: "Last month", hi: "Pichhle mahine", mr: "मागचा महिना", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }], ["", { en: "All dates", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" }]] as const).map(([v, t]) => (
            <button key={v || "all"} className={`seg-btn ${period === v ? "on" : ""}`} aria-pressed={period === v} onClick={() => setPeriod(v)} data-testid={`ov-period-${v || "all"}`}>{tr(t)}</button>
          ))}
        </div>
      </header>
      <p className="period-label" data-testid="ov-period">{tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}: <strong>{label}</strong></p>
      {/* plan.md T5: each figure, its amount, and the records it opens */}
      <MoneyTable testid="ov" hideCaption model={overviewTable([
        { key: "received", label: `${tr({ en: "Received (cash)", hi: "Mila (nakad)", mr: "मिळाले (रोख)", kn: "ಸಿಕ್ಕಿದ್ದು (ನಗದು)", ta: "கிடைத்தது (பணம்)", te: "వచ్చింది (నగదు)" })} — ${tr({ en: "advances", hi: "advance", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" })} ₹${formatINR(ai.total)}, ${tr({ en: "salary", hi: "tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" })} ₹${formatINR(si.total)}, ${tr({ en: "jobs", hi: "kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" })} ₹${formatINR(sv.total)}`,
          amount: received, dir: "in", opens: { text: tr({ en: "Records: money in", hi: "Records: mila paisa", mr: "नोंदी: मिळालेले", kn: "ದಾಖಲೆಗಳು: ಬಂದ ಹಣ", ta: "பதிவுகள்: வந்த பணம்", te: "రికార్డులు: వచ్చిన డబ్బు" }), href: recordsHref({ dir: "in", period }) } },
        { key: "paid", label: tr({ en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" }), amount: po.total, dir: "out", opens: { text: tr({ en: "Records: payments", hi: "Records: diya paisa", mr: "नोंदी: दिलेले", kn: "ದಾಖಲೆಗಳು: ಕೊಟ್ಟ ಹಣ", ta: "பதிவுகள்: கொடுத்த பணம்", te: "రికార్డులు: ఇచ్చిన డబ్బు" }), href: recordsHref({ kind: "paid", period }) } },
        { key: "to-receive", label: `${tr({ en: "Still to receive", hi: "Abhi milna baaki", mr: "अजून मिळायचे", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" })} — ${tr({ en: "salary", hi: "tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" })} ₹${formatINR(salaryPending)} (${monthLabel(month, l === "hi" ? "en" : l)}), ${tr({ en: "jobs", hi: "kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" })} ₹${formatINR(so.total)}`,
          amount: salaryPending + so.total, dir: "in", opens: { text: tr({ en: "Statement per household", hi: "Har ghar ka hisaab", mr: "प्रत्येक घराचा हिशोब", kn: "ಪ್ರತಿ ಮನೆಯ ಲೆಕ್ಕ", ta: "ஒவ்வொரு வீட்டின் கணக்கு", te: "ప్రతి ఇంటి లెక్క" }), href: "#ov-expected" } },
        { key: "to-pay", label: `${tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "இன்னும் கொடுக்க வேண்டும்", te: "ఇంకా ఇవ్వాలి" })} (${tr({ en: "as of today", hi: "aaj tak", mr: "आजपर्यंत", kn: "ಇವತ್ತಿನವರೆಗೆ", ta: "இன்று வரை", te: "ఈరోజు వరకు" })})`, amount: tp.recorded ? tp.left : null, dir: "owed",
          opens: { text: tr({ en: "Records: open debts", hi: "Records: baaki dena", mr: "नोंदी: बाकी देणे", kn: "ದಾಖಲೆಗಳು: ಬಾಕಿ ಸಾಲ", ta: "பதிவுகள்: நிலுவைக் கடன்", te: "రికార్డులు: బాకీ అప్పులు" }), href: recordsHref({ kind: "to_pay", open: "1" }) } },
        { key: "expected", label: tr({ en: "Expected salary (not cash)", hi: "Banti tankhwah (nakad nahi)", mr: "अपेक्षित पगार (रोख नाही)", kn: "ಬರಬೇಕಾದ ಸಂಬಳ (ನಗದು ಅಲ್ಲ)", ta: "வர வேண்டிய சம்பளம் (கையில் இல்லை)", te: "రావాల్సిన జీతం (నగదు కాదు)" }), amount: expected, dir: "expected",
          opens: { text: tr({ en: "Per household", hi: "Har ghar", mr: "प्रत्येक घर", kn: "ಪ್ರತಿ ಮನೆಗೆ", ta: "ஒவ்வொரு வீட்டிற்கும்", te: "ప్రతి ఇంటికి" }), href: "#ov-expected" } },
      ], l, `${tr({ en: "Overview", hi: "Saransh", mr: "आढावा", kn: "ಸಾರಾಂಶ", ta: "சுருக்கம்", te: "సారాంశం" })} · ${label}`)} />
      <section className="card expected" id="ov-expected" data-testid="ov-expected">
        <h2>{tr({ en: "Expected salary (not cash)", hi: "Banti tankhwah (nakad nahi)", mr: "अपेक्षित पगार (रोख नाही)", kn: "ಬರಬೇಕಾದ ಸಂಬಳ (ನಗದು ಅಲ್ಲ)", ta: "வர வேண்டிய சம்பளம் (கையில் இல்லை)", te: "రావాల్సిన జీతం (నగదు కాదు)" })} · {monthLabel(month, l === "hi" ? "en" : l)}</h2>
        <p className="muted small">{tr({ en: "What the households owe for the month, before advances. Cash actually received is counted above.", hi: "Mahine ki banti tankhwah, advance se pehle. Asli mila paisa upar gina hai.", mr: "महिन्याचा देय पगार, उचलीपूर्वी. प्रत्यक्ष मिळालेले पैसे वर धरले आहेत.", kn: "ಅಡ್ವಾನ್ಸ್ ಕಳೆಯುವ ಮೊದಲು ಮನೆಗಳು ಈ ತಿಂಗಳು ಕೊಡಬೇಕಾದ್ದು. ಕೈಗೆ ಸಿಕ್ಕ ಹಣ ಮೇಲೆ ಎಣಿಸಲಾಗಿದೆ.", ta: "அட்வான்ஸ் கழிப்பதற்கு முன் வீடுகள் இந்த மாதம் தர வேண்டியது. கையில் கிடைத்த பணம் மேலே கணக்கிடப்பட்டுள்ளது.", te: "అడ్వాన్స్ తీసివేయక ముందు ఇళ్ళు ఈ నెల ఇవ్వాల్సింది. చేతికి వచ్చిన డబ్బు పైన లెక్కించబడింది." })}</p>
        <table className="rec-table">
          <thead><tr><th>{tr({ en: "Household", hi: "Ghar", mr: "घर", kn: "ಮನೆ", ta: "வீடு", te: "ఇల్లు" })}</th><th className="num">{tr({ en: "Expected", hi: "Banta", mr: "अपेक्षित", kn: "ಬರಬೇಕಾದ್ದು", ta: "வர வேண்டியது", te: "రావాల్సింది" })}</th><th className="num">{tr({ en: "Due after advances", hi: "Advance ke baad", mr: "उचलीनंतर देय", kn: "ಅಡ್ವಾನ್ಸ್ ನಂತರ ಬಾಕಿ", ta: "அட்வான்ஸுக்குப் பின் நிலுவை", te: "అడ్వాన్స్ తర్వాత బాకీ" })}</th><th className="num">{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}</th><th className="num">{tr({ en: "Still to receive", hi: "Baaki", mr: "बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" })}</th></tr></thead>
          <tbody>
            {paydays.map(({ h, p }) => (
              <tr key={h.id}>
                <td data-label=""><a href={`#/people/${encodeURIComponent(h.id)}`}>{householdLabel(h, l)}</a></td>
                <td className="num" data-label={tr({ en: "Expected", hi: "Banta", mr: "अपेक्षित", kn: "ಬರಬೇಕಾದ್ದು", ta: "வர வேண்டியது", te: "రావాల్సింది" })}>₹{formatINR(p.monthly_pay + p.extras - p.leave_deduction)}</td>
                <td className="num" data-label={tr({ en: "Due", hi: "Banta", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" })}>₹{formatINR(p.due)}</td>
                <td className="num" data-label={tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}>₹{formatINR(p.received)}</td>
                <td className="num" data-label={tr({ en: "Still to receive", hi: "Baaki", mr: "बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" })}><strong>₹{formatINR(p.pending)}</strong></td>
              </tr>
            ))}
            {!paydays.length && <tr><td colSpan={5} className="muted">{tr({ en: "No households yet.", hi: "Abhi koi ghar nahi.", mr: "अजून घर नाही.", kn: "ಇನ್ನೂ ಮನೆಗಳಿಲ್ಲ.", ta: "இன்னும் வீடுகள் இல்லை.", te: "ఇంకా ఇళ్ళు లేవు." })}</td></tr>}
          </tbody>
          {paydays.length > 1 && <tfoot><tr><th scope="row">{tr({ en: "Total", hi: "Kul", mr: "एकूण", kn: "ಒಟ್ಟು", ta: "மொத்தம்", te: "మొత్తం" })}</th><td className="num">₹{formatINR(expected)}</td><td /><td /><td className="num"><strong>₹{formatINR(salaryPending)}</strong></td></tr></tfoot>}
        </table>
      </section>
      {tp.items.some((s) => s.left > 0) && (
        <section className="card">
          <h2>{tr({ en: "Still to pay, by person", hi: "Kisko kitna dena baaki", mr: "कोणाला किती द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು, ವ್ಯಕ್ತಿವಾರು", ta: "இன்னும் கொடுக்க வேண்டியது, நபர்வாரியாக", te: "ఇంకా ఇవ్వాల్సింది, వ్యక్తి వారీగా" })}</h2>
          <ul className="ledger-list">
            {[...new Set(tp.items.filter((s) => s.left > 0).map((s) => s.o.party_id))].map((id) => {
              const h = data.households.find((x) => x.id === id);
              const left = tp.items.filter((s) => s.o.party_id === id).reduce((a, s) => a + s.left, 0);
              return <li key={id}><a href={`#/people/${encodeURIComponent(id)}`}>{h ? householdLabel(h, l) : "?"}</a><strong className="dir-text-owed">₹{formatINR(left)}</strong></li>;
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
