// Today: what she needs every day, with the fewest words. Her houses with a one-tap "Done" for today's work,
// this month's money in three tiles, two things to try saying, and entries still waiting for her OK.
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Entry, Household, ScreenLang, Worker } from "../lib/types";
import { dateLocale } from "../lib/langs";
import { isEmployer } from "../lib/types";
import { tr, getUi } from "../lib/i18n";
import { addEntries, deleteEntry, editEntry, entriesBetween, entriesForMonth, paymentsForMonth, uid } from "../lib/db";
import { addDays, iso, monthKey } from "../lib/dates";
import { computePayday } from "../lib/payday";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { rupees } from "../lib/present";
import { tone, vibrate } from "../lib/speech";
import { DEMO_QUESTIONS, type Mode } from "../lib/demo";
import { HouseSetup } from "../components/HouseSetup";
import { Avatar, Icon, KindBadge } from "./icons";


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

export function Today({ worker, households, mode, switchMode, submit }: {
  worker: Worker; households: Household[]; mode: Mode; switchMode: (m: Mode) => Promise<void>; submit: (text: string) => void;
}) {
  const l = getUi();
  const now = new Date();
  const today = iso(now);
  const month = monthKey(now);
  const [flash, setFlash] = useState("");
  const houses = households.filter((h) => isEmployer(h) && (mode === "demo" || !h.demo)).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const todays = useLiveQuery(() => entriesBetween(today, today), [today], []);
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPay = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const recent = useLiveQuery(() => entriesBetween(iso(addDays(now, -62)), today), [today], []);
  const waiting = recent.filter((e) => !e.confirmed && !e.deleted);

  const note = (m: string) => { setFlash(m); setTimeout(() => setFlash(""), 2200); };
  const name = worker.name?.trim();
  const dateLine = now.toLocaleDateString(dateLocale(l), { weekday: "long", day: "numeric", month: "long" });

  if (mode !== "demo" && !houses.length) {
    return (
      <div className="v4-page" data-testid="setup">
        <div className="v4-greet"><h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్కారం" })}{name ? `, ${name}` : ""}</h1><p>{dateLine}</p></div>
        <div className="v4-card">
          <div className="v4-empty" style={{ paddingBottom: 6 }}>
            <span className="v4-empty-ic"><Icon name="house" size={38} /></span>
            <p className="v4-label" style={{ margin: "6px 0 0" }}>{tr({ en: "First step", hi: "Pehla kadam", mr: "पहिली पायरी", kn: "ಮೊದಲ ಹೆಜ್ಜೆ", ta: "முதல் படி", te: "మొదటి అడుగు" })}</p>
            <strong>{tr({ en: "Add the houses you work at", hi: "Jin gharon mein kaam karti hain, unhe jodiye", mr: "तुम्ही काम करता ती घरं जोडा", kn: "ನೀವು ಕೆಲಸ ಮಾಡುವ ಮನೆಗಳನ್ನು ಸೇರಿಸಿ", ta: "நீங்கள் வேலை செய்யும் வீடுகளைச் சேருங்கள்", te: "మీరు పని చేసే ఇళ్ళు చేర్చండి" })}</strong>
          </div>
          <HouseSetup houses={houses} compact />
        </div>
        <p className="v4-fine" style={{ textAlign: "center", margin: "12px auto" }}>{tr({ en: "Then tap the mic and say what work you did.", hi: "Phir mic dabaakar boliye kya kaam kiya.", mr: "मग माइक दाबून काय काम केलं ते सांगा.", kn: "ನಂತರ ಮೈಕ್ ಒತ್ತಿ ಯಾವ ಕೆಲಸ ಮಾಡಿದಿರಿ ಎಂದು ಹೇಳಿ.", ta: "பிறகு மைக்கைத் தொட்டு என்ன வேலை செய்தீர்கள் என்று சொல்லுங்கள்.", te: "తర్వాత మైక్ నొక్కి ఏ పని చేశారో చెప్పండి." })}</p>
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
    vibrate([30, 30, 60]);
    note(tr({ en: `Saved: ${householdLabel(h, l)}, work done today`, hi: `Save hua: ${householdLabel(h, l)}, aaj kaam hua`, mr: `जतन: ${householdLabel(h, l)}, आज काम झाले`, kn: `ಉಳಿಸಲಾಗಿದೆ: ${householdLabel(h, l)}, ಇವತ್ತಿನ ಕೆಲಸ ಆಯ್ತು`, ta: `சேமிக்கப்பட்டது: ${householdLabel(h, l)}, இன்றைய வேலை முடிந்தது`, te: `సేవ్ అయింది: ${householdLabel(h, l)}, ఈరోజు పని అయింది` }));
  };
  const undo = async (es: Entry[]) => { for (const e of es) await deleteEntry(e.id); };

  const paydays = houses.map((h) => computePayday(h, monthEntries, month, monthPay));
  const toGet = paydays.reduce((a, p) => a + p.pending, 0);
  const got = paydays.reduce((a, p) => a + p.received + p.advances, 0);
  const days = paydays.reduce((a, p) => a + p.days_worked, 0);
  const tries = mode === "demo" ? DEMO_QUESTIONS.slice(0, 2) : examples(l, houses[0] ? householdLabel(houses[0], l) : "Sharma ji").slice(0, 2);

  return (
    <div className="v4-page" data-testid="idle">
      {flash && <div className="toast" role="status">{flash}</div>}
      <div className="v4-greet"><h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार", kn: "ನಮಸ್ಕಾರ", ta: "வணக்கம்", te: "నమస్కారం" })}{name ? `, ${name}` : ""}</h1><p>{dateLine}</p></div>

      <section className="v4-card" aria-labelledby="today-h">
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
        <p className="v4-fine" style={{ margin: "8px 0 0" }}>{tr({ en: "Tap Done after work. For leave or money, tap the mic and say it.", hi: "Kaam ke baad Hua dabaiye. Chhutti ya paise ke liye mic dabaakar boliye.", mr: "काम झाल्यावर झाले दाबा. सुट्टी किंवा पैशांसाठी माइक दाबून सांगा.", kn: "ಕೆಲಸದ ನಂತರ ಆಯ್ತು ಒತ್ತಿ. ರಜೆ ಅಥವಾ ಹಣಕ್ಕೆ, ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ.", ta: "வேலை முடிந்ததும் முடிந்தது தொடுங்கள். லீவு அல்லது பணத்திற்கு, மைக்கைத் தொட்டுச் சொல்லுங்கள்.", te: "పని తర్వాత అయింది నొక్కండి. సెలవు లేదా డబ్బు కోసం, మైక్ నొక్కి చెప్పండి." })}</p>
      </section>

      <section className="v4-sec" aria-labelledby="month-h">
        <div className="v4-sec-head">
          <h2 id="month-h">{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" })}</h2>
          <a className="v4-link" href="#/overview">{tr({ en: "See all", hi: "Sab dekho", mr: "सर्व पाहा", kn: "ಎಲ್ಲಾ ನೋಡಿ", ta: "எல்லாம் பார்", te: "అన్నీ చూడు" })}<Icon name="right" size={18} /></a>
        </div>
        <div className="v4-tiles">
          <a className="v4-tile" href="#/overview" data-testid="tile-toget"><KindBadge kind="owed" /><span className="v4-tile-label">{tr({ en: "Still to get", hi: "Milna baaki", mr: "मिळायचे बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" })}</span><span className="v4-tile-amt amt owed">{rupees(toGet)}</span></a>
          <a className="v4-tile" href="#/overview" data-testid="tile-got"><KindBadge kind="in" /><span className="v4-tile-label">{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}</span><span className="v4-tile-amt amt in">{rupees(got)}</span></a>
          <a className="v4-tile" href="#/people" data-testid="tile-days"><KindBadge kind="work" /><span className="v4-tile-label">{tr({ en: "Days worked", hi: "Kaam ke din", mr: "कामाचे दिवस", kn: "ಕೆಲಸ ಮಾಡಿದ ದಿನಗಳು", ta: "வேலை செய்த நாட்கள்", te: "పని చేసిన రోజులు" })}</span><span className="v4-tile-amt">{days}</span></a>
        </div>
      </section>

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

      <section className="v4-sec" aria-labelledby="try-h">
        <h2 id="try-h">{mode === "demo" ? tr({ en: "Try asking", hi: "Poochh kar dekhiye", mr: "विचारून पाहा", kn: "ಕೇಳಿ ನೋಡಿ", ta: "கேட்டுப் பாருங்கள்", te: "అడిగి చూడండి" }) : tr({ en: "Or tap the mic and say", hi: "Ya mic dabaakar boliye", mr: "किंवा माइक दाबून सांगा", kn: "ಅಥವಾ ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ", ta: "அல்லது மைக்கைத் தொட்டுச் சொல்லுங்கள்", te: "లేదా మైక్ నొక్కి చెప్పండి" })}</h2>
        <div className="v4-try">
          {tries.map((q) => (
            <button key={q} onClick={() => submit(q)} data-testid={mode === "demo" ? "demo-question" : "example"}><Icon name="mic" size={22} /><span>“{q}”</span></button>
          ))}
        </div>
      </section>
    </div>
  );
}
