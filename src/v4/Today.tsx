// Today: what she needs every day, with the fewest words. On top, the hero: the two numbers that matter for her
// kind of work (the same totals as the Money tab) and one thing to say. Then the card for her kind of work (houses
// with a one-tap "Done", fees with a one-tap "Got", jobs, credit, expenses) and entries still waiting for her OK.
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Entry, Household, ScreenLang, Worker } from "../lib/types";
import { homeLang } from "../lib/langs";
import { tr, getUi } from "../lib/i18n";
import { addEntries, deleteEntry, editEntry, entriesBetween, uid } from "../lib/db";
import { moneyWords, type Engine } from "../lib/categories";
import { loadAll } from "../lib/records";
import { moneyTotals, type MoneyTotals } from "./totals";
import { addDays, iso, monthKey } from "../lib/dates";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { rupees } from "../lib/present";
import { primaryOf } from "../lib/categories";
import { enginesInOrder, FeesCard, JobsCard, partyFor, SpendCard, splitParties } from "./Work";
import { tone, vibrate } from "../lib/speech";
import { DEMO_QUESTIONS, type Mode } from "../lib/demo";
import { HouseSetup } from "../components/HouseSetup";
import { Avatar, Icon, KindBadge } from "./icons";
import { PARTY } from "../lib/categories";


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

/** One thing to say for her kind of work, with her own first person's name when there is one. */
function sayThis(l: ScreenLang, engine: Engine | undefined, n: string | null): string {
  const who = n ?? "Ramesh";
  switch (engine) {
    case "salary": return examples(l, who)[1];
    case "fees": return { en: `${who} paid ₹2,000 fees`, hi: `${who} ne ₹2000 fees di`, mr: `${who} ने ₹2000 फी दिली`, kn: `${who} ₹2000 ಫೀಸ್ ಕೊಟ್ಟರು`, ta: `${who} ₹2000 கட்டணம் கொடுத்தார்`, te: `${who} ₹2000 ఫీజు ఇచ్చారు` }[l];
    case "credit": return { en: `${who} took ₹500 on credit`, hi: `${who} ne ₹500 ka saaman udhaar liya`, mr: `${who} ने ₹500 ची उधारी घेतली`, kn: `${who} ₹500 ಸಾಲ ತೆಗೆದುಕೊಂಡರು`, ta: `${who} ₹500 கடன் வாங்கினார்`, te: `${who} ₹500 అప్పు తీసుకున్నారు` }[l];
    case "jobs": return { en: "Activa servicing, got ₹700", hi: "Activa ki servicing, ₹700 mile", mr: "Activa सर्व्हिसिंग, ₹700 मिळाले", kn: "Activa ಸರ್ವೀಸಿಂಗ್, ₹700 ಸಿಕ್ಕಿತು", ta: "Activa சர்வீஸ், ₹700 கிடைத்தது", te: "Activa సర్వీసింగ్, ₹700 వచ్చింది" }[l];
    default: return { en: "Spent ₹200 on ration today", hi: "Aaj ₹200 ka ration liya", mr: "आज ₹200 चे रेशन घेतले", kn: "ಇವತ್ತು ₹200 ರೇಷನ್ ತಗೊಂಡೆ", ta: "இன்று ₹200 ரேஷன் வாங்கினேன்", te: "ఈరోజు ₹200 రేషన్ కొన్నాను" }[l];
  }
}

type Tr = Record<ScreenLang, string>;
const GOT_MONTH: Tr = { en: "Got this month", hi: "Is mahine mila", mr: "या महिन्यात मिळाले", kn: "ಈ ತಿಂಗಳು ಸಿಕ್ಕಿದ್ದು", ta: "இந்த மாதம் கிடைத்தது", te: "ఈ నెల వచ్చింది" };
const COLLECTED_MONTH: Tr = { en: "Collected this month", hi: "Is mahine vasool", mr: "या महिन्यात वसूल", kn: "ಈ ತಿಂಗಳು ವಸೂಲಾಯ್ತು", ta: "இந்த மாதம் வசூலானது", te: "ఈ నెల వసూలైంది" };
const GOT_TODAY: Tr = { en: "Got today", hi: "Aaj mila", mr: "आज मिळाले", kn: "ಇವತ್ತು ಸಿಕ್ಕಿದ್ದು", ta: "இன்று கிடைத்தது", te: "ఈరోజు వచ్చింది" };
const SPENT_TODAY: Tr = { en: "Spent today", hi: "Aaj ka kharcha", mr: "आजचा खर्च", kn: "ಇವತ್ತಿನ ಖರ್ಚು", ta: "இன்றைய செலவு", te: "ఈరోజు ఖర్చు" };
const SPENT_MONTH: Tr = { en: "Spent this month", hi: "Is mahine ka kharcha", mr: "या महिन्याचा खर्च", kn: "ಈ ತಿಂಗಳ ಖರ್ಚು", ta: "இந்த மாதச் செலவு", te: "ఈ నెల ఖర్చు" };
const TO_PAY: Tr = { en: "You owe", hi: "Dena hai", mr: "देणे बाकी", kn: "ಕೊಡಬೇಕು", ta: "தர வேண்டியது", te: "ఇవ్వాల్సింది" };

type Sum = { label: string; amount: number; tone: "collect" | "got" | "pay" | "spent"; id: string };

/** Her two numbers, by kind of work: what is still to come and what came in; for expenses, today and this month. */
function heroSums(e: Engine, t: MoneyTotals): Sum[] {
  const toGet: Sum = { label: tr(moneyWords(e).toGet), amount: t.toGet, tone: "collect", id: "hero-collect" };
  switch (e) {
    case "spend": return [
      { label: tr(SPENT_TODAY), amount: t.spentOn, tone: "spent", id: "hero-spent-today" },
      { label: tr(SPENT_MONTH), amount: t.spent, tone: "spent", id: "hero-spent" },
      { label: tr(GOT_MONTH), amount: t.gotIn, tone: "got", id: "hero-got" }];
    case "jobs": return [{ label: tr(GOT_TODAY), amount: t.receivedOn, tone: "got", id: "hero-got-today" }, toGet];
    case "credit": return [toGet, t.tp.left > 0
      ? { label: tr(TO_PAY), amount: t.tp.left, tone: "pay", id: "hero-pay" }
      : { label: tr(GOT_MONTH), amount: t.received, tone: "got", id: "hero-got" }];
    case "fees": return [toGet, { label: tr(COLLECTED_MONTH), amount: t.received, tone: "got", id: "hero-got" }];
    default: return [toGet, { label: tr(GOT_MONTH), amount: t.received, tone: "got", id: "hero-got" }];
  }
}

/**
 * The hero: "Namaste", the two numbers for her kind of work and one thing to say. The numbers are the Money tab's
 * own totals (totals.ts), so the two screens always agree; a tap on a number opens the Money tab with the details.
 * Tapping the line starts the mic: she says it herself (a tap never writes a sample entry).
 */
function Hero({ name, engines, line, listen }: { name: string | undefined; engines: Engine[]; line: string; listen: () => void }) {
  const now = new Date();
  const data = useLiveQuery(loadAll, [], null);
  const engine = engines[0] ?? "salary";
  const t = data ? moneyTotals(data, engines, monthKey(now), iso(now)) : null;
  // A brand-new diary has no numbers yet (expenses always show: nothing spent is worth knowing too).
  const any = !!data && (engine === "spend" || data.households.some((h) => !h.id.startsWith("spend-")) || data.services.length > 0 || data.ledger.length > 0);
  const sums = t && any ? heroSums(engine, t) : [];
  return (
    <section className={`v4-hero is-${engine}`} data-testid="hero">
      <p className="v4-hero-hi">{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్కారం" })}{name ? `, ${name}` : ""}</p>
      {sums.length > 0 && (
        <div className="v4-hero-sums">
          {sums.map((x) => (
            <a key={x.id} className={`v4-hero-sum is-${x.tone}`} href="#/overview" data-testid={x.id}>
              <small>{x.label}</small>
              <strong>{rupees(x.amount)}</strong>
            </a>
          ))}
        </div>
      )}
      <button className="v4-hero-say" onClick={listen} data-testid="hero-say">
        <span className="v4-hero-orb" aria-hidden="true"><Icon name="mic" size={20} /></span>
        <span className="v4-hero-line">
          <small>{tr({ en: "Tap and say", hi: "Dabaiye aur boliye", mr: "दाबा आणि बोला", kn: "ಒತ್ತಿ ಹೇಳಿ", ta: "தொட்டுச் சொல்லுங்கள்", te: "నొక్కి చెప్పండి" })}</small>
          <span>“{line}”</span>
        </span>
      </button>
    </section>
  );
}

export function Today({ worker, households, mode, switchMode, submit, onAddJobs, listen }: {
  worker: Worker; households: Household[]; mode: Mode; switchMode: (m: Mode) => Promise<void>; submit: (text: string) => void; onAddJobs: () => void; listen: () => void;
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

  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2200); };
  const name = worker.name?.trim();
  const greet = <div className="v4-greet"><h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్కారం" })}{name ? `, ${name}` : ""}</h1></div>;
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
            <span className="v4-empty-ic"><Icon name={primary.icon} size={38} /></span>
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
      language: homeLang(worker.language), confidence: 1, confirmed: true, created_at: new Date().toISOString(), source: "manual",
    };
    await addEntries([e]);
    tone("saved");
    vibrate([30, 30, 60]);
    note(tr({ en: `Saved: ${householdLabel(h, l)}, work done today`, hi: `Save hua: ${householdLabel(h, l)}, aaj kaam hua`, mr: `जतन: ${householdLabel(h, l)}, आज काम झाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${householdLabel(h, l)}, ಇವತ್ತಿನ ಕೆಲಸ ಆಯ್ತು`, ta: `சேமிக்கப்பட்டது: ${householdLabel(h, l)}, இன்றைய வேலை முடிந்தது`, te: `సేవ్ అయింది: ${householdLabel(h, l)}, ఈరోజు పని అయింది` }));
  };
  const undo = async (es: Entry[]) => { for (const e of es) await deleteEntry(e.id); };

  // One thing to say, in the hero (her own first person's name when she has one); the demo also lists questions.
  const first = houses[0] ?? fees[0];
  const tries = mode === "demo" ? DEMO_QUESTIONS.slice(0, 3) : [];
  const heroLine = mode === "demo" ? DEMO_QUESTIONS[0] : sayThis(l, engines[0], first ? householdLabel(first, l) : null);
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
                <Avatar name={householdLabel(h, l)} />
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
      <Hero name={name} engines={engines} listen={listen} line={heroLine} />

      {engines.map((e) => e === "salary" ? salaryCard
        : e === "fees" ? <FeesCard key="fees" parties={fees} party={partyFor(worker, "fees")} />
          : e === "jobs" || e === "credit" ? <JobsCard key={e} engine={e} onAdd={onAddJobs} />
            : <SpendCard key="spend" />)}
      {engines.includes("fees") && !engines.includes("spend") && <SpendCard />}
      {mode === "demo" && !engines.includes("salary") && salaryCard}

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

      {/* Demo: questions to try, one tap each (questions never write anything). */}
      {mode === "demo" && tries.length > 0 && <section className="v4-sec" aria-labelledby="try-h">
        <h2 id="try-h">{tr({ en: "Try asking", hi: "Poochh kar dekhiye", mr: "विचारून पाहा", kn: "ಕೇಳಿ ನೋಡಿ", ta: "கேட்டுப் பாருங்கள்", te: "అడిగి చూడండి" })}</h2>
        <div className="v4-try">
          {tries.filter((q) => q !== heroLine).map((q) => (
            <button key={q} onClick={() => submit(q)} data-testid="demo-question"><Icon name="mic" size={22} /><span>“{q}”</span></button>
          ))}
        </div>
      </section>}
    </div>
  );
}
