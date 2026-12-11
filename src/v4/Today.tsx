// Today: what she needs every day, with the fewest words. One card per kind of work she picked (houses with a
// one-tap "Done", fees with a one-tap "Got", jobs, credit, expenses), entries still waiting for her OK, and two
// things to try saying. Money totals live on the Money tab only, and the date only in the top bar.
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Entry, Household, ScreenLang, Worker } from "../lib/types";
import { tr, getUi } from "../lib/i18n";
import { addEntries, deleteEntry, editEntry, entriesBetween, uid } from "../lib/db";
import { addDays, iso } from "../lib/dates";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { rupees } from "../lib/present";
import { primaryOf } from "../lib/categories";
import { enginesInOrder, FeesCard, JobsCard, partyFor, SpendCard, splitParties } from "./Work";
import { tone } from "../lib/speech";
import { haptic } from "../lib/haptics";
import { dateLocale } from "../lib/langs";
import { ENGINE_INFO, type Engine } from "../lib/categories";
import { DEMO_QUESTIONS, type Mode } from "../lib/demo";
import { HouseSetup } from "../components/HouseSetup";
import { Icon, KindBadge } from "./icons";
import { PARTY } from "../lib/categories";
import { buildRows, KIND_LABEL, loadAll, recordsHref } from "../lib/records";
import { monthKey, monthLabelUi } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { whenLabel } from "../lib/when";
import { itemsLine } from "../lib/items";
import { moneyFigures } from "./moneyFigures";
import { advancesIn } from "../lib/ledger";
import { BADGE } from "./RecordsPage";


/** What to say, with her own first house in every example. */
export function examples(l: ScreenLang, n: string): string[] {
  return {
    hi: [`${n}, jhaadu bartan ho gaya`, `${n} se ₹300 advance mila`, `${n} ka kitna hua?`],
    en: [`${n}, sweeping and dishes done`, `${n} gave me ₹300 advance`, `How much does ${n} owe me?`],
    mr: [`${n} कडे झाडू भांडी झाली`, `${n} कडून ३०० रुपये उचल घेतली`, `${n} चा हिशोब किती झाला`],
    kn: [`${n} ಮನೆಯಲ್ಲಿ ಕಸ ಪಾತ್ರೆ ಆಯ್ತು`, `${n} 300 ರೂಪಾಯಿ ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು`, `${n} ಲೆಕ್ಕ ಎಷ್ಟು?`],
    ta: [`${n} வீட்டில் பெருக்கல் பாத்திரம் முடிந்தது`, `${n} 300 ரூபாய் அட்வான்ஸ் கொடுத்தாங்க`, `${n} கணக்கு எவ்வளவு?`],
    te: [`${n} ఇంట్లో ఊడ్చడం, గిన్నెలు అయ్యాయి`, `${n} 300 రూపాయలు అడ్వాన్స్ ఇచ్చారు`, `${n} లెక్క ఎంత?`],
  }[l];
}

export function Today({ worker, households, mode, switchMode, submit, onAddJobs }: {
  worker: Worker; households: Household[]; mode: Mode; switchMode: (m: Mode) => Promise<void>; submit: (text: string) => void; onAddJobs: () => void;
}) {
  const l = getUi();
  const now = new Date();
  const today = iso(now);
  const [flash, setFlash] = useState("");
  const engines = enginesInOrder(worker);
  const mine = households.filter((h) => mode === "demo" || !h.demo);
  const split = splitParties(mine, engines);
  const houses = split.salary.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const fees = split.fees.sort((a, b) => a.created_at.localeCompare(b.created_at));
  const todays = useLiveQuery(() => entriesBetween(today, today), [today], []);
  const recent = useLiveQuery(() => entriesBetween(iso(addDays(now, -62)), today), [today], []);
  const waiting = recent.filter((e) => !e.confirmed && !e.deleted);
  const data = useLiveQuery(loadAll, [], null);

  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2200); };
  const name = worker.name?.trim();
  const dateLine = now.toLocaleDateString(dateLocale(l), { weekday: "long", day: "numeric", month: "long" });
  const greet = (
    <div className="v4-greet">
      <p className="v4-greet-date" data-testid="context-line">{dateLine}</p>
      <h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్కారం" })}{name ? `, ${name}` : ""}</h1>
    </div>
  );
  // Several kinds of work: one at a time, chosen with chips in the order she picked them (UX problem 11).
  const contexts = [...engines, ...(mode === "demo" && !engines.includes("salary") ? ["salary" as const] : [])];
  const [ctx, setCtx] = useState<Engine>(() => {
    const saved = localStorage.getItem("mh.todayCtx") as Engine | null;
    return saved && contexts.includes(saved) ? saved : contexts[0];
  });
  const current: Engine = contexts.includes(ctx) ? ctx : contexts[0];
  const pickCtx = (e: Engine) => { setCtx(e); localStorage.setItem("mh.todayCtx", e); haptic("selection"); };
  // Monthly pay or monthly fees with nobody added yet: adding them is the only thing to do.
  const onlyMonthly = engines.every((e) => e === "salary" || e === "fees");
  const primary = primaryOf(worker);

  if (mode !== "demo" && onlyMonthly && !houses.length && !fees.length) {
    const houseWords = primary.party === "house";
    return (
      <div className="v4-page" data-testid="setup">
        {greet}
        <div className="v4-card">
          <div className="v4-empty" style={{ paddingBottom: 6 }}>
            <span className="v4-empty-ic"><Icon name="house" size={38} /></span>
            <p className="v4-label" style={{ margin: "6px 0 0" }}>{tr({ en: "First step", hi: "Pehla kadam", mr: "पहिली पायरी", kn: "ಮೊದಲ ಹೆಜ್ಜೆ", ta: "முதல் படி", te: "మొదటి అడుగు" })}</p>
            <strong>{houseWords
              ? tr({ en: "Add the houses you work at", hi: "Jin gharon mein kaam karti hain, unhe jodiye", mr: "तुम्ही काम करता ती घरं जोडा", kn: "ನೀವು ಕೆಲಸ ಮಾಡುವ ಮನೆಗಳನ್ನು ಸೇರಿಸಿ", ta: "நீங்கள் வேலை செய்யும் வீடுகளைச் சேருங்கள்", te: "మీరు పని చేసే ఇళ్ళు చేర్చండి" })
              : tr({ en: `Add your ${PARTY[primary.party].many.en.toLowerCase()}`, hi: `${PARTY[primary.party].many.hi} jodiye`, mr: `${PARTY[primary.party].many.mr} जोडा`, kn: `${PARTY[primary.party].many.kn} ಸೇರಿಸಿ`, ta: `${PARTY[primary.party].many.ta} சேருங்கள்`, te: `${PARTY[primary.party].many.te} చేర్చండి` })}</strong>
          </div>
          <HouseSetup houses={[]} compact category={primary} />
        </div>
        <p style={{ textAlign: "center" }}><button className="v4-link" onClick={() => void switchMode("demo")} data-testid="setup-demo"><Icon name="sparkle" size={20} />{tr({ en: "Or try the demo diary", hi: "Ya demo diary dekhiye", mr: "किंवा डेमो वही पाहा", kn: "ಅಥವಾ ಡೆಮೊ ಡೈರಿ ನೋಡಿ", ta: "அல்லது டெமோ டைரியைப் பாருங்கள்", te: "లేదా డెమో డైరీ చూడండి" })}</button></p>
      </div>
    );
  }

  const markDone = async (h: Household) => {
    const e: Entry = {
      id: uid(), household_id: h.id, date: today, type: "work", tasks: [...h.agreed_tasks], amount: 0, raw_text: "(marked done by tap)",
      language: worker.language, confidence: 1, confirmed: true, created_at: new Date().toISOString(), source: "manual",
    };
    await addEntries([e]);
    tone("saved");
    haptic("success");
    note(tr({ en: `Saved: ${householdLabel(h, l)}, work done today`, hi: `Save hua: ${householdLabel(h, l)}, aaj kaam hua`, mr: `जतन: ${householdLabel(h, l)}, आज काम झाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${householdLabel(h, l)}, ಇವತ್ತಿನ ಕೆಲಸ ಆಯ್ತು`, ta: `சேமிக்கப்பட்டது: ${householdLabel(h, l)}, இன்றைய வேலை முடிந்தது`, te: `సేవ్ అయింది: ${householdLabel(h, l)}, ఈరోజు పని అయింది` }));
  };
  const undo = async (es: Entry[]) => { for (const e of es) await deleteEntry(e.id); };

  // Things to say: the voice understands houses and monthly money best, so examples are shown for those.
  const first = houses[0] ?? fees[0];
  const tries = mode === "demo" ? DEMO_QUESTIONS.slice(0, 2)
    : houses.length ? examples(l, householdLabel(houses[0], l)).slice(0, 2)
      : first ? examples(l, householdLabel(first, l)).slice(1, 3) : [];
  const showSalary = engines.includes("salary") || mode === "demo";

  const salaryCard = showSalary && houses.length > 0 && (
      <section className="v4-card" aria-labelledby="today-h" key="salary">
        <div className="v4-sec-head">
          <h2 id="today-h">{tr({ en: "Today's work", hi: "Aaj ka kaam", mr: "आजचे काम", kn: "ಇವತ್ತಿನ ಕೆಲಸ", ta: "இன்றைய வேலை", te: "ఈరోజు పని" })}</h2>
          <span className="v4-pill brand">{todays.filter((e) => e.type === "work" && !e.deleted).length ? `${new Set(todays.filter((e) => e.type === "work" && !e.deleted).map((e) => e.household_id)).size}/${houses.length}` : `0/${houses.length}`}</span>
        </div>
        <ul className="v4-list v4-today" data-testid="today-list">
          {houses.map((h) => {
            const mine = todays.filter((e) => e.household_id === h.id && !e.deleted);
            const work = mine.filter((e) => e.type === "work");
            const leave = mine.find((e) => e.type === "leave");
            const tasks = (work[0]?.tasks ?? h.agreed_tasks).map((tk) => taskLabelUi(tk, l)).join(", ");
            return (
              <li key={h.id} className="v4-today-row" data-testid={`today-${h.id}`}>
                <span className="kind-badge tone-brand" aria-hidden="true"><Icon name="house" size={24} /></span>
                <div className="v4-row-main">
                  <a className="v4-row-title" href={`#/people/${encodeURIComponent(h.id)}`}>{householdLabel(h, l)}</a>
                  <span className="v4-row-sub">{leave ? tr({ en: "Leave today", hi: "Aaj chhutti", mr: "आज सुट्टी", kn: "ಇವತ್ತು ರಜೆ", ta: "இன்று லீவு", te: "ఈరోజు సెలవు" }) : tasks}</span>
                </div>
                {work.length ? (
                  <div className="v4-row-end">
                    <span className="v4-done is-done" data-testid="done-mark"><Icon name="check" size={20} />{tr({ en: "Done", hi: "Ho gaya", mr: "झाले", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" })}</span>
                    <button className="v4-undo" onClick={() => void undo(work)} data-testid="undo-done">{tr({ en: "Undo", hi: "Wapas lo", mr: "परत घ्या", kn: "ರದ್ದು", ta: "செயல்தவிர்", te: "రద్దు" })}</button>
                  </div>
                ) : leave ? (
                  <span className="v4-done is-leave"><Icon name="leave" size={20} />{tr({ en: "Leave", hi: "Chhutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" })}</span>
                ) : (
                  <button className="v4-done" onClick={() => void markDone(h)} data-testid="mark-done"
                    aria-label={tr({ en: `Mark work done today at ${householdLabel(h, l)}`, hi: `${householdLabel(h, l)} mein aaj kaam hua`, mr: `${householdLabel(h, l)} कडे आज काम झाले`, kn: `${householdLabel(h, l)} ಮನೆಯಲ್ಲಿ ಇವತ್ತಿನ ಕೆಲಸ ಆಯ್ತು ಎಂದು ಗುರುತಿಸಿ`, ta: `${householdLabel(h, l)} வீட்டில் இன்றைய வேலை முடிந்ததாகக் குறி`, te: `${householdLabel(h, l)} ఇంట్లో ఈరోజు పని అయిందని గుర్తించు` })}>
                    <Icon name="check" size={20} />{tr({ en: "Done", hi: "Hua", mr: "झाले", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      </section>
  );

  return (
    <div className="v4-page" data-testid="idle">
      {flash && <div className="toast" role="status">{flash}</div>}
      {greet}
      {data && <MoneySummary data={data} worker={worker} />}

      {contexts.length > 1 && (
        <div className="v4-context" role="group" aria-label={tr({ en: "Your work", hi: "Aapka kaam", mr: "तुमचे काम", kn: "ನಿಮ್ಮ ಕೆಲಸ", ta: "உங்கள் வேலை", te: "మీ పని" })} data-testid="today-contexts">
          {contexts.map((e) => (
            <button key={e} className={`v4-chip ${current === e ? "on" : ""}`} aria-pressed={current === e} onClick={() => pickCtx(e)} data-testid={`ctx-${e}`}>
              <Icon name={ENGINE_INFO[e].icon} size={18} />{tr(ENGINE_INFO[e].name)}
            </button>
          ))}
        </div>
      )}
      {current === "salary" ? salaryCard
        : current === "fees" ? <FeesCard key="fees" parties={fees} party={partyFor(worker, "fees")} />
          : current === "jobs" || current === "credit" ? <JobsCard key={current} engine={current} onAdd={onAddJobs} />
            : <SpendCard key="spend" />}

      {waiting.length > 0 && (
        <section className="v4-card" aria-labelledby="wait-h" data-testid="waiting">
          <div className="v4-sec-head"><h2 id="wait-h">{tr({ en: "Waiting for your OK", hi: "Aapki haan baaki", mr: "तुमची होकार बाकी", kn: "ನಿಮ್ಮ ಒಪ್ಪಿಗೆಗೆ ಕಾಯುತ್ತಿದೆ", ta: "உங்கள் சம்மதத்திற்குக் காத்திருக்கிறது", te: "మీ సరే కోసం వేచి ఉంది" })}</h2><span className="v4-pill owed">{waiting.length}</span></div>
          <ul className="v4-list plain">
            {waiting.slice(0, 5).map((e) => {
              const h = households.find((x) => x.id === e.household_id);
              const what = e.type === "work" ? tr({ en: "Work done", hi: "Kaam hua", mr: "काम झाले", kn: "ಕೆಲಸ ಆಯ್ತು", ta: "வேலை முடிந்தது", te: "పని అయింది" }) : e.type === "leave" ? tr({ en: "Leave", hi: "Chhutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" }) : e.type === "advance" ? tr({ en: "Advance", hi: "Advance", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" }) : tr({ en: "Extra", hi: "Extra", mr: "जास्तीचे", kn: "ಹೆಚ್ಚುವರಿ", ta: "கூடுதல்", te: "అదనం" });
              return (
                <li key={e.id}>
                  <div className="v4-row">
                    <KindBadge kind={e.type} />
                    <div className="v4-row-main"><span className="v4-row-title">{householdLabel(h, l)}</span><span className="v4-row-sub">{what}{e.amount ? ` · ${rupees(e.amount)}` : ""} · {e.date.slice(8)}/{Number(e.date.slice(5, 7))}</span></div>
                    <button className="v4-done" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}><Icon name="check" size={20} />OK</button>
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {data && (engines.includes("salary") || engines.includes("fees") || mode === "demo") && <RecentActivity data={data} />}

      {tries.length > 0 && <section className="v4-sec" aria-labelledby="try-h">
        <h2 id="try-h">{mode === "demo" ? tr({ en: "Try asking", hi: "Poochh kar dekhiye", mr: "विचारून पाहा", kn: "ಕೇಳಿ ನೋಡಿ", ta: "கேட்டுப் பாருங்கள்", te: "అడిగి చూడండి" }) : tr({ en: "Or tap the mic and say", hi: "Ya mic dabaakar boliye", mr: "किंवा माइक दाबून सांगा", kn: "ಅಥವಾ ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ", ta: "அல்லது மைக்கைத் தொட்டுச் சொல்லுங்கள்", te: "లేదా మైక్ నొక్కి చెప్పండి" })}</h2>
        <div className="v4-try">
          {tries.map((q) => (
            <button key={q} onClick={() => submit(q)} data-testid={mode === "demo" ? "demo-question" : "example"}><Icon name="mic" size={22} /><span>“{q}”</span></button>
          ))}
        </div>
      </section>}
    </div>
  );
}

/** "What money is outstanding?" (blueprint Screen 07): the Hisaab headline, one tap from the details. Hidden when
 *  there is nothing outstanding, so a new diary never shows a made-up ₹0. */
function MoneySummary({ data, worker }: { data: NonNullable<Awaited<ReturnType<typeof loadAll>>>; worker: Worker }) {
  const l = getUi();
  const thisMonth = monthKey(new Date());
  const f = moneyFigures(data, worker, thisMonth, thisMonth);
  if (f.hero.amount <= 0) return null;
  const tillToday = f.primary === "credit" || f.primary === "jobs";
  const scope = tillToday ? tr({ en: "till today", hi: "aaj tak", mr: "आजपर्यंत", kn: "ಇವತ್ತಿನವರೆಗೆ", ta: "இன்று வரை", te: "ఈరోజు వరకు" }) : monthLabelUi(thisMonth, l);
  // Advances are part of what she received this month (one figure, from the same records), shown so payday adds up.
  const advance = f.engines.includes("salary") ? advancesIn(data.entries, null, thisMonth).total : 0;
  return (
    <a className="v4-summary" href="#/overview" data-testid="today-summary">
      <span className="v4-summary-label">{tillToday ? `${tr(f.hero.label)} · ${scope}` : `${scope} · ${tr(f.hero.label)}`}</span>
      <span className="v4-summary-amt" data-testid="today-summary-amt">₹{formatINR(f.hero.amount)}</span>
      {f.hero.tone === "owed" && f.parts.length > 1 && <span className="v4-summary-parts" data-testid="today-summary-parts">{f.parts.map((p) => `${tr(p.label)} ₹${formatINR(p.amount)}`).join(" · ")}</span>}
      <span className="v4-summary-split">
        {f.hero.tone === "owed"
          ? <span><small>{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}</small><b data-testid="today-summary-got">₹{formatINR(f.received)}</b></span>
          : <span><small>{scope}</small><b>{f.spendRows.length} {tr({ en: "entries", hi: "entries", mr: "नोंदी", kn: "ನಮೂದುಗಳು", ta: "பதிவுகள்", te: "నమోదులు" })}</b></span>}
        {advance > 0 && f.hero.tone === "owed"
          ? <span><small>{tr({ en: "Of which advance", hi: "Isme advance", mr: "त्यात उचल", kn: "ಅದರಲ್ಲಿ ಅಡ್ವಾನ್ಸ್", ta: "அதில் அட்வான்ஸ்", te: "అందులో అడ్వాన్స్" })}</small><b>₹{formatINR(advance)}</b></span>
          : <span className="v4-summary-more">{tr({ en: "See details", hi: "Poora hisaab", mr: "पूर्ण हिशोब", kn: "ಪೂರ್ತಿ ಲೆಕ್ಕ", ta: "முழு கணக்கு", te: "పూర్తి లెక్క" })}<Icon name="right" size={18} /></span>}
      </span>
    </a>
  );
}

/** The last few money entries (advance, salary, payments): monthly-pay cards show who worked, not the money. */
function RecentActivity({ data }: { data: NonNullable<Awaited<ReturnType<typeof loadAll>>> }) {
  const l = getUi();
  const rows = buildRows(data).filter((r) => !r.deleted && r.confirmed && r.amount != null).slice(0, 3);
  if (!rows.length) return null;
  return (
    <section className="v4-card" aria-labelledby="recent-h" data-testid="recent">
      <div className="v4-sec-head">
        <h2 id="recent-h">{tr({ en: "Recent", hi: "Haal ki entries", mr: "अलीकडच्या नोंदी", kn: "ಇತ್ತೀಚಿನ ನಮೂದುಗಳು", ta: "சமீபத்திய பதிவுகள்", te: "ఇటీవలి నమోదులు" })}</h2>
        <a className="v4-link" href={recordsHref({})}>{tr({ en: "All", hi: "Sab", mr: "सर्व", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" })}</a>
      </div>
      <ul className="v4-list plain">
        {rows.map((r) => (
          <li key={r.key}>
            <a className="v4-row" href={recordsHref({ sel: r.key })}>
              <KindBadge kind={BADGE[r.kind]} size={40} />
              <span className="v4-row-main">
                <span className="v4-row-title">{r.partyName}</span>
                <span className="v4-row-sub">{KIND_LABEL[r.kind][l]}{r.items?.length ? ` · ${itemsLine(r.items)}` : ""} · {whenLabel(r.date, r.time, l)}</span>
              </span>
              <span className={`amt ${r.direction === "none" ? "" : r.direction}`}>{r.direction === "out" ? "−" : r.direction === "in" ? "+" : ""}₹{formatINR(r.amount ?? 0)}</span>
            </a>
          </li>
        ))}
      </ul>
    </section>
  );
}
