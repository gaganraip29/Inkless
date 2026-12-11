// Reports (blueprint §8.6, master prompt §20): simple answers for a chosen period, read only from the saved
// records (buildRows) and the same money figures Hisaab shows (moneyFigures). Nothing here is estimated: a figure
// that is not recorded says so, and still-to-get is shown only for a whole month, where it is worked out.
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { ScreenLang, Worker } from "../lib/types";
import { buildRows, loadAll, recordsHref, type RecordRow } from "../lib/records";
import { addDays, iso, monthKey, monthLabelUi } from "../lib/dates";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { SPEND_HEADS, spendPartyId } from "../lib/categories";
import { dateLocale } from "../lib/langs";
import { Icon, KindBadge } from "./icons";
import { REPORTS } from "./labels";
import { moneyFigures } from "./moneyFigures";
import { previewMessage } from "./SharePreview";

type Tr = Record<ScreenLang, string>;
const inr = (n: number) => `₹${formatINR(n)}`;

type Period = "week" | "month" | "last" | "all" | "custom";
const PERIODS: [Period, Tr][] = [
  ["week", { en: "This week", hi: "Is hafte", mr: "हा आठवडा", kn: "ಈ ವಾರ", ta: "இந்த வாரம்", te: "ఈ వారం" }],
  ["month", { en: "This month", hi: "Is mahine", mr: "हा महिना", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }],
  ["last", { en: "Last month", hi: "Pichhla mahina", mr: "मागचा महिना", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }],
  ["all", { en: "All", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }],
  ["custom", { en: "Choose dates", hi: "Taareekh chuno", mr: "तारखा निवडा", kn: "ದಿನಾಂಕ ಆರಿಸಿ", ta: "தேதி தேர்வு", te: "తేదీలు ఎంచుకోండి" }],
];

/** The first and last day of a period, inclusive ("" = no limit). */
function range(p: Period, q: Record<string, string>, now = new Date()): { from: string; to: string; month: string | null } {
  const today = iso(now);
  if (p === "week") return { from: iso(addDays(now, -((now.getDay() + 6) % 7))), to: today, month: null };
  if (p === "month") return { from: `${monthKey(now)}-01`, to: today, month: monthKey(now) };
  if (p === "last") {
    const m = monthKey(new Date(now.getFullYear(), now.getMonth() - 1, 1));
    return { from: `${m}-01`, to: `${m}-31`, month: m };
  }
  if (p === "custom") return { from: q.from ?? "", to: q.to ?? "", month: null };
  return { from: "", to: "", month: null };
}

const sum = (rows: RecordRow[]) => rows.reduce((a, r) => a + (r.amount ?? 0), 0);

export function Reports({ query, worker }: { query: Record<string, string>; worker: Worker }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const p = (PERIODS.some(([k]) => k === query.p) ? query.p : "month") as Period;
  const [from, setFrom] = useState(query.from ?? "");
  const [to, setTo] = useState(query.to ?? iso(new Date()));
  const go = (next: Period, extra = "") => { window.location.hash = `#/reports?p=${next}${extra}`; };
  if (!data) return <div className="v4-page" aria-busy="true" />;

  const r = range(p, query);
  const inRange = (d: string) => (!r.from || d >= r.from) && (!r.to || d <= r.to);
  const rows = buildRows(data).filter((x) => x.confirmed && !x.deleted && inRange(x.date));
  const isSpend = (x: RecordRow) => !!x.partyId?.startsWith("spend-");
  const got = rows.filter((x) => x.direction === "in" && x.amount != null);
  const paid = rows.filter((x) => x.direction === "out" && !isSpend(x));
  const spent = rows.filter((x) => x.direction === "out" && isSpend(x));
  const credit = rows.filter((x) => x.kind === "credit");
  const toPayNow = rows.filter((x) => x.kind === "to_pay").reduce((a, x) => a + (x.left ?? 0), 0);
  const workDays = new Set(rows.filter((x) => x.kind === "work").map((x) => `${x.partyId}|${x.date}`)).size;
  const leaveDays = new Set(rows.filter((x) => x.kind === "leave").map((x) => `${x.partyId}|${x.date}`)).size;
  const jobs = rows.filter((x) => x.kind === "job").length;
  const thisMonth = monthKey(new Date());
  const f = r.month ? moneyFigures(data, worker, r.month, thisMonth) : null;
  const pending = f && f.hero.tone === "owed" ? f.toGet : null;

  // Who paid her most in this period, as bars with the figure written beside each (the text is the chart).
  const byPerson = new Map<string, number>();
  for (const x of got) byPerson.set(x.partyName, (byPerson.get(x.partyName) ?? 0) + (x.amount ?? 0));
  const people = [...byPerson].sort((a, b) => b[1] - a[1]).slice(0, 8);
  const heads = SPEND_HEADS.map((h) => ({ h, n: sum(spent.filter((x) => x.partyId === spendPartyId(h.id))) })).filter((y) => y.n > 0).sort((a, b) => b.n - a.n);
  const spentOther = sum(spent) - heads.reduce((a, y) => a + y.n, 0);

  const loc = dateLocale(l);
  const fmt = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString(loc, { day: "numeric", month: "short" });
  const periodLine = r.month ? monthLabelUi(r.month, l)
    : p === "all" ? tr({ en: "Everything written so far", hi: "Ab tak ka sab", mr: "आत्तापर्यंतचे सर्व", kn: "ಇಲ್ಲಿಯವರೆಗಿನ ಎಲ್ಲಾ", ta: "இதுவரை எழுதிய எல்லாம்", te: "ఇప్పటి వరకు రాసినవన్నీ" })
      : r.from && r.to ? `${fmt(r.from)} – ${fmt(r.to)}` : "";
  const nothing = rows.length === 0;

  const lines: { key: string; icon: string; label: Tr; value: string; href?: string; show: boolean }[] = [
    { key: "got", icon: "in", label: { en: "Money received", hi: "Paise mile", mr: "मिळालेले पैसे", kn: "ಸಿಕ್ಕ ಹಣ", ta: "கிடைத்த பணம்", te: "వచ్చిన డబ్బు" }, value: inr(sum(got)), href: recordsHref({ dir: "in", ...(r.month ? { period: r.month } : {}) }), show: true },
    { key: "paid", icon: "out", label: { en: "Money paid out", hi: "Paise diye", mr: "दिलेले पैसे", kn: "ಕೊಟ್ಟ ಹಣ", ta: "கொடுத்த பணம்", te: "ఇచ్చిన డబ్బు" }, value: inr(sum(paid)), href: recordsHref({ kind: "paid", ...(r.month ? { period: r.month } : {}) }), show: paid.length > 0 },
    { key: "spent", icon: "out", label: { en: "Spent on the home", hi: "Ghar ka kharcha", mr: "घरखर्च", kn: "ಮನೆ ಖರ್ಚು", ta: "வீட்டுச் செலவு", te: "ఇంటి ఖర్చు" }, value: inr(sum(spent)), show: spent.length > 0 },
    { key: "credit", icon: "owed", label: { en: "Given on credit", hi: "Udhaar diya", mr: "उधार दिले", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು", ta: "கடன் கொடுத்தது", te: "అప్పు ఇచ్చింది" }, value: inr(sum(credit)), show: credit.length > 0 },
    { key: "topay", icon: "owed", label: { en: "You still have to pay", hi: "Aapko dena baaki", mr: "तुम्हाला देणे बाकी", kn: "ನೀವು ಕೊಡಬೇಕಾದದ್ದು", ta: "நீங்கள் கொடுக்க வேண்டியது", te: "మీరు ఇవ్వాల్సింది" }, value: inr(toPayNow), show: toPayNow > 0 },
  ];
  const work: { label: Tr; n: number }[] = [
    { label: { en: "Work days", hi: "Kaam ke din", mr: "कामाचे दिवस", kn: "ಕೆಲಸದ ದಿನಗಳು", ta: "வேலை நாட்கள்", te: "పని రోజులు" }, n: workDays },
    { label: { en: "Leave days", hi: "Chutti ke din", mr: "सुट्टीचे दिवस", kn: "ರಜೆ ದಿನಗಳು", ta: "லீவு நாட்கள்", te: "సెలవు రోజులు" }, n: leaveDays },
    { label: { en: "Jobs done", hi: "Kaam kiye", mr: "केलेली कामे", kn: "ಮಾಡಿದ ಕೆಲಸಗಳು", ta: "செய்த வேலைகள்", te: "చేసిన పనులు" }, n: jobs },
  ].filter((w) => w.n > 0);

  const share = () => {
    const title = `${tr(REPORTS)} · ${periodLine}`;
    const body = [
      `Mera Hisaab · ${worker.name?.trim() || ""} · ${periodLine}`.replace(" ·  ·", " ·"),
      ...lines.filter((x) => x.show).map((x) => `${tr(x.label)}: ${x.value}`),
      ...(pending != null ? [`${tr(f!.hero.label)}: ${inr(pending)}`] : []),
      ...work.map((w) => `${tr(w.label)}: ${w.n}`),
      tr({ en: "From my own record, written on my phone.", hi: "Mere apne record se, mere phone par likha.", mr: "माझ्या स्वतःच्या नोंदीतून, माझ्या फोनवर लिहिलेले.", kn: "ನನ್ನ ಸ್ವಂತ ದಾಖಲೆಯಿಂದ, ನನ್ನ ಫೋನಿನಲ್ಲಿ ಬರೆದದ್ದು.", ta: "என் சொந்தப் பதிவிலிருந்து, என் போனில் எழுதியது.", te: "నా సొంత రికార్డు నుండి, నా ఫోన్‌లో రాసింది." }),
    ];
    previewMessage(body.join("\n"), title);
  };

  return (
    <div className="v4-page" data-testid="reports">
      <header className="v4-page-head"><h1>{tr(REPORTS)}</h1></header>
      <div className="v4-context" role="group" aria-label={tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}>
        {PERIODS.map(([k, label]) => (
          <button key={k} className={`v4-chip ${p === k ? "on" : ""}`} aria-pressed={p === k} onClick={() => go(k)} data-testid={`rep-${k}`}>{tr(label)}</button>
        ))}
      </div>
      {p === "custom" && (
        <form className="v4-card quiet v4-rep-dates" onSubmit={(e) => { e.preventDefault(); go("custom", `&from=${from}&to=${to}`); }}>
          <label className="field">{tr({ en: "From", hi: "Se", mr: "पासून", kn: "ಇಂದ", ta: "முதல்", te: "నుండి" })}<input type="date" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} required /></label>
          <label className="field">{tr({ en: "To", hi: "Tak", mr: "पर्यंत", kn: "ವರೆಗೆ", ta: "வரை", te: "వరకు" })}<input type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} required /></label>
          <button className="v4-btn primary" type="submit">{tr({ en: "Show", hi: "Dikhao", mr: "दाखवा", kn: "ತೋರಿಸಿ", ta: "காட்டு", te: "చూపించు" })}</button>
        </form>
      )}
      {periodLine && <p className="v4-period" data-testid="rep-period"><Icon name="calendar" size={18} />{periodLine}</p>}

      {p === "custom" && (!r.from || !r.to) ? null : nothing ? (
        <div className="v4-empty" data-testid="rep-empty">
          <span className="v4-empty-ic"><Icon name="chart" size={34} /></span>
          <strong>{tr({ en: "Nothing written in this period", hi: "Is samay mein kuch nahi likha", mr: "या काळात काही लिहिले नाही", kn: "ಈ ಅವಧಿಯಲ್ಲಿ ಏನೂ ಬರೆದಿಲ್ಲ", ta: "இந்தக் காலத்தில் எதுவும் எழுதவில்லை", te: "ఈ కాలంలో ఏమీ రాయలేదు" })}</strong>
          {tr({ en: "Tap the mic and say what happened; it will show here.", hi: "Mic dabaakar boliye kya hua; yahan dikhega.", mr: "माइक दाबून काय झाले ते सांगा; इथे दिसेल.", kn: "ಮೈಕ್ ಒತ್ತಿ ಏನಾಯ್ತು ಹೇಳಿ; ಇಲ್ಲಿ ಕಾಣುತ್ತದೆ.", ta: "மைக்கைத் தொட்டு என்ன நடந்தது என்று சொல்லுங்கள்; இங்கே தெரியும்.", te: "మైక్ నొక్కి ఏమైందో చెప్పండి; ఇక్కడ కనిపిస్తుంది." })}
        </div>
      ) : (
        <>
          {pending != null && (
            <section className="v4-hero" data-testid="rep-pending">
              <p className="v4-hero-label"><KindBadge kind="owed" size={30} />{tr(f!.hero.label)}</p>
              <p className="v4-hero-amt">{inr(pending)}</p>
              {f!.parts.length > 1 && <div className="v4-hero-stats">{f!.parts.map((x) => <div key={x.key}><small>{tr(x.label)}</small><b>{inr(x.amount)}</b></div>)}</div>}
            </section>
          )}
          {!r.month && p !== "all" && <p className="v4-fine" data-testid="rep-month-note">{tr({ en: "What is still to get is worked out for a whole month: choose This month or Last month to see it.", hi: "Milna baaki poore mahine ka banta hai: dekhne ke liye Is mahine ya Pichhla mahina chuniye.", mr: "मिळणे बाकी पूर्ण महिन्याचे मोजले जाते: पाहण्यासाठी हा महिना किंवा मागचा महिना निवडा.", kn: "ಬರಬೇಕಾದದ್ದು ಪೂರ್ತಿ ತಿಂಗಳಿಗೆ ಲೆಕ್ಕ: ನೋಡಲು ಈ ತಿಂಗಳು ಅಥವಾ ಹಿಂದಿನ ತಿಂಗಳು ಆರಿಸಿ.", ta: "வர வேண்டியது முழு மாதத்திற்குக் கணக்கிடப்படும்: பார்க்க இந்த மாதம் அல்லது கடந்த மாதம் தேர்ந்தெடுங்கள்.", te: "రావాల్సింది పూర్తి నెలకు లెక్కిస్తారు: చూడడానికి ఈ నెల లేదా గత నెల ఎంచుకోండి." })}</p>}

          <section className="v4-sec" aria-labelledby="rep-money-h">
            <h2 id="rep-money-h">{tr({ en: "Money", hi: "Paise", mr: "पैसे", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" })}</h2>
            <ul className="v4-group v4-list">
              {lines.filter((x) => x.show).map((x) => {
                const inner = <><KindBadge kind={x.icon} size={40} /><span className="v4-item-main">{tr(x.label)}</span><span className="amt" data-testid={`rep-${x.key}`}>{x.value}</span></>;
                return <li key={x.key}>{x.href ? <a className="v4-item" href={x.href}>{inner}</a> : <div className="v4-item static">{inner}</div>}</li>;
              })}
            </ul>
          </section>

          {work.length > 0 && (
            <section className="v4-sec" aria-labelledby="rep-work-h">
              <h2 id="rep-work-h">{tr({ en: "Work", hi: "Kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" })}</h2>
              <div className="v4-tiles" style={{ gridTemplateColumns: `repeat(${work.length}, minmax(0, 1fr))` }}>
                {work.map((w) => <div key={w.label.en} className="v4-tile"><span className="v4-tile-label">{tr(w.label)}</span><span className="v4-tile-amt">{w.n}</span></div>)}
              </div>
            </section>
          )}

          {people.length > 0 && (
            <section className="v4-sec" aria-labelledby="rep-people-h">
              <h2 id="rep-people-h">{tr({ en: "Who paid you", hi: "Kisne kitna diya", mr: "कोणी किती दिले", kn: "ಯಾರು ಎಷ್ಟು ಕೊಟ್ಟರು", ta: "யார் எவ்வளவு கொடுத்தார்கள்", te: "ఎవరు ఎంత ఇచ్చారు" })}</h2>
              <Bars rows={people.map(([name, n]) => ({ key: name, label: name, n }))} />
            </section>
          )}

          {(heads.length > 0 || spentOther > 0) && (
            <section className="v4-sec" aria-labelledby="rep-spend-h">
              <h2 id="rep-spend-h">{tr({ en: "Where the money went", hi: "Paisa kahan gaya", mr: "पैसे कुठे गेले", kn: "ಹಣ ಎಲ್ಲಿ ಹೋಯ್ತು", ta: "பணம் எங்கே போனது", te: "డబ్బు ఎక్కడికి పోయింది" })}</h2>
              <Bars rows={[...heads.map((y) => ({ key: y.h.id, label: tr(y.h.name), n: y.n })), ...(spentOther > 0 ? [{ key: "rest", label: tr(SPEND_HEADS[SPEND_HEADS.length - 1].name), n: spentOther }] : [])]} />
            </section>
          )}

          <div className="v4-main-actions">
            <button className="v4-btn block" onClick={share} data-testid="rep-share"><Icon name="share" size={20} />{tr({ en: "Share this summary", hi: "Ye hisaab bhejo", mr: "हा सारांश पाठवा", kn: "ಈ ಸಾರಾಂಶ ಕಳುಹಿಸಿ", ta: "இந்தச் சுருக்கத்தைப் பகிர்", te: "ఈ సారాంశం పంపు" })}</button>
            <a className="v4-btn ghost block" href={recordsHref({})}><Icon name="list" size={20} />{tr({ en: "See every entry", hi: "Saari entries dekho", mr: "सर्व नोंदी पाहा", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳನ್ನು ನೋಡಿ", ta: "எல்லாப் பதிவுகளையும் பாருங்கள்", te: "అన్ని నమోదులు చూడండి" })}</a>
          </div>
          <p className="v4-fine">{tr({ en: "These are your own records, added up. They are not a legal statement.", hi: "Ye aapke apne records ka jod hai, koi kanooni kaagaz nahi.", mr: "ही तुमच्या स्वतःच्या नोंदींची बेरीज आहे, कायदेशीर कागद नाही.", kn: "ಇವು ನಿಮ್ಮ ಸ್ವಂತ ದಾಖಲೆಗಳ ಮೊತ್ತ, ಕಾನೂನು ಪತ್ರವಲ್ಲ.", ta: "இவை உங்கள் சொந்தப் பதிவுகளின் கூட்டல், சட்ட ஆவணம் அல்ல.", te: "ఇవి మీ సొంత రికార్డుల మొత్తం, చట్టపరమైన పత్రం కాదు." })}</p>
        </>
      )}
    </div>
  );
}

/** A bar per row, longest first, with the label and the exact figure written out: the bar only repeats the text. */
function Bars({ rows }: { rows: { key: string; label: string; n: number }[] }) {
  const max = Math.max(...rows.map((r) => r.n), 1);
  return (
    <ul className="v4-bars-list">
      {rows.map((r) => (
        <li key={r.key}>
          <span className="v4-bar-label">{r.label}</span>
          <span className="amt">{inr(r.n)}</span>
          <span className="v4-bar" aria-hidden="true"><i style={{ width: `${Math.max(3, Math.round((r.n / max) * 100))}%` }} /></span>
        </li>
      ))}
    </ul>
  );
}
