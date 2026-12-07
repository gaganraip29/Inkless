// Today: what she needs every day, with the fewest words. Her houses with a one-tap "Done" for today's work,
// this month's money in three tiles, two things to try saying, and entries still waiting for her OK.
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Entry, Household, Worker } from "../lib/types";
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

const DAY = { en: "en-IN", hi: "en-IN", mr: "mr-IN" } as const;

/** What to say, with her own first house in every example. */
export function examples(l: "en" | "hi" | "mr", n: string): string[] {
  return {
    hi: [`${n}, jhaadu bartan ho gaya`, `${n} se ₹300 advance mila`, `${n} ka kitna hua?`],
    en: [`${n}, sweeping and dishes done`, `${n} gave me ₹300 advance`, `How much does ${n} owe me?`],
    mr: [`${n} कडे झाडू भांडी झाली`, `${n} कडून ३०० रुपये उचल घेतली`, `${n} चा हिशोब किती झाला`],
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
  const dateLine = now.toLocaleDateString(DAY[l], { weekday: "long", day: "numeric", month: "long" });

  if (mode !== "demo" && !houses.length) {
    return (
      <div className="v4-page" data-testid="setup">
        <div className="v4-greet"><h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार" })}{name ? `, ${name}` : ""}</h1><p>{dateLine}</p></div>
        <div className="v4-card">
          <div className="v4-empty" style={{ paddingBottom: 6 }}>
            <span className="v4-empty-ic"><Icon name="house" size={38} /></span>
            <p className="v4-label" style={{ margin: "6px 0 0" }}>{tr({ en: "First step", hi: "Pehla kadam", mr: "पहिली पायरी" })}</p>
            <strong>{tr({ en: "Add the houses you work at", hi: "Jin gharon mein kaam karti hain, unhe jodiye", mr: "तुम्ही काम करता ती घरं जोडा" })}</strong>
          </div>
          <HouseSetup houses={houses} compact />
        </div>
        <p className="v4-fine" style={{ textAlign: "center", margin: "12px auto" }}>{tr({ en: "Then tap the mic and say what work you did.", hi: "Phir mic dabaakar boliye kya kaam kiya.", mr: "मग माइक दाबून काय काम केलं ते सांगा." })}</p>
        <p style={{ textAlign: "center" }}><button className="v4-link" onClick={() => void switchMode("demo")} data-testid="setup-demo"><Icon name="sparkle" size={20} />{tr({ en: "Or try the demo diary", hi: "Ya demo diary dekhiye", mr: "किंवा डेमो वही पाहा" })}</button></p>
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
    note(tr({ en: `Saved: ${householdLabel(h, l)}, work done today`, hi: `Save hua: ${householdLabel(h, l)}, aaj kaam hua`, mr: `जतन: ${householdLabel(h, l)}, आज काम झाले` }));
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
      <div className="v4-greet"><h1>{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार" })}{name ? `, ${name}` : ""}</h1><p>{dateLine}</p></div>

      <section className="v4-card" aria-labelledby="today-h">
        <div className="v4-sec-head">
          <h2 id="today-h">{tr({ en: "Today's work", hi: "Aaj ka kaam", mr: "आजचे काम" })}</h2>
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
                  <span className="v4-row-sub">{leave ? tr({ en: "Leave today", hi: "Aaj chhutti", mr: "आज सुट्टी" }) : tasks}</span>
                </div>
                {work.length ? (
                  <div className="v4-row-end">
                    <span className="v4-done is-done" data-testid="done-mark"><Icon name="check" size={20} />{tr({ en: "Done", hi: "Ho gaya", mr: "झाले" })}</span>
                    <button className="v4-undo" onClick={() => void undo(work)} data-testid="undo-done">{tr({ en: "Undo", hi: "Wapas lo", mr: "परत घ्या" })}</button>
                  </div>
                ) : leave ? (
                  <span className="v4-done is-leave"><Icon name="leave" size={20} />{tr({ en: "Leave", hi: "Chhutti", mr: "सुट्टी" })}</span>
                ) : (
                  <button className="v4-done" onClick={() => void markDone(h)} data-testid="mark-done"
                    aria-label={tr({ en: `Mark work done today at ${householdLabel(h, l)}`, hi: `${householdLabel(h, l)} mein aaj kaam hua`, mr: `${householdLabel(h, l)} कडे आज काम झाले` })}>
                    <Icon name="check" size={20} />{tr({ en: "Done", hi: "Hua", mr: "झाले" })}
                  </button>
                )}
              </li>
            );
          })}
        </ul>
        <p className="v4-fine" style={{ margin: "8px 0 0" }}>{tr({ en: "Tap Done after work. For leave or money, tap the mic and say it.", hi: "Kaam ke baad Hua dabaiye. Chhutti ya paise ke liye mic dabaakar boliye.", mr: "काम झाल्यावर झाले दाबा. सुट्टी किंवा पैशांसाठी माइक दाबून सांगा." })}</p>
      </section>

      <section className="v4-sec" aria-labelledby="month-h">
        <div className="v4-sec-head">
          <h2 id="month-h">{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात" })}</h2>
          <a className="v4-link" href="#/overview">{tr({ en: "See all", hi: "Sab dekho", mr: "सर्व पाहा" })}<Icon name="right" size={18} /></a>
        </div>
        <div className="v4-tiles">
          <a className="v4-tile" href="#/overview" data-testid="tile-toget"><KindBadge kind="owed" /><span className="v4-tile-label">{tr({ en: "Still to get", hi: "Milna baaki", mr: "मिळायचे बाकी" })}</span><span className="v4-tile-amt amt owed">{rupees(toGet)}</span></a>
          <a className="v4-tile" href="#/overview" data-testid="tile-got"><KindBadge kind="in" /><span className="v4-tile-label">{tr({ en: "Received", hi: "Mila", mr: "मिळाले" })}</span><span className="v4-tile-amt amt in">{rupees(got)}</span></a>
          <a className="v4-tile" href="#/people" data-testid="tile-days"><KindBadge kind="work" /><span className="v4-tile-label">{tr({ en: "Days worked", hi: "Kaam ke din", mr: "कामाचे दिवस" })}</span><span className="v4-tile-amt">{days}</span></a>
        </div>
      </section>

      {waiting.length > 0 && (
        <section className="v4-card" aria-labelledby="wait-h" data-testid="waiting">
          <div className="v4-sec-head"><h2 id="wait-h">{tr({ en: "Waiting for your OK", hi: "Aapki haan baaki", mr: "तुमची होकार बाकी" })}</h2><span className="v4-pill owed">{waiting.length}</span></div>
          <ul className="v4-list plain">
            {waiting.slice(0, 5).map((e) => {
              const h = households.find((x) => x.id === e.household_id);
              const what = e.type === "work" ? tr({ en: "Work done", hi: "Kaam hua", mr: "काम झाले" }) : e.type === "leave" ? tr({ en: "Leave", hi: "Chhutti", mr: "सुट्टी" }) : e.type === "advance" ? tr({ en: "Advance", hi: "Advance", mr: "उचल" }) : tr({ en: "Extra", hi: "Extra", mr: "जास्तीचे" });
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
        <h2 id="try-h">{mode === "demo" ? tr({ en: "Try asking", hi: "Poochh kar dekhiye", mr: "विचारून पाहा" }) : tr({ en: "Or tap the mic and say", hi: "Ya mic dabaakar boliye", mr: "किंवा माइक दाबून सांगा" })}</h2>
        <div className="v4-try">
          {tries.map((q) => (
            <button key={q} onClick={() => submit(q)} data-testid={mode === "demo" ? "demo-question" : "example"}><Icon name="mic" size={22} /><span>“{q}”</span></button>
          ))}
        </div>
      </section>
    </div>
  );
}
