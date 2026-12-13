// Assistant: speak or type, see the current answer or draft, correct it, confirm it, replay it.
// Desktop: main column for the interaction + a side panel with the records behind the answer.
// Phone: one column; the side panel opens with "View records".
import { useEffect, useMemo, useRef, useState } from "react";
import { homeLang, LANG_NAME_NATIVE, SPOKEN_LANGS } from "../lib/langs";
import { useLiveQuery } from "dexie-react-hooks";
import { isEmployer, type EntryType, type Household, type Worker } from "../lib/types";
import type { useConversation } from "../useConversation";
import { getUi, t, tr } from "../lib/i18n";
import { computePayday, type Payday } from "../lib/payday";
import { addDays, iso, monthKey } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { EntryRow } from "./EntryRow";
import { db, editEntry, entriesBetween, entriesForMonth, newHousehold, paymentsForMonth, uid } from "../lib/db";
import { householdLabel } from "../lib/phrases";
import { BatchReview, emptyJob } from "./ServiceDiary";
import { copy } from "../lib/services";
import { DraftCard, TYPE_ICON, VoiceLine } from "./DraftCard";
import { LedgerCard, SalaryCard } from "./LedgerCard";
import { InsightPanel } from "./InsightPanel";
import { MoneyLine } from "./ui";
import { DEMO_QUESTIONS } from "../lib/demo";

type Convo = ReturnType<typeof useConversation>;

const EXAMPLES = {
  hi: ["Sharma ji se ₹300 advance mila", "Sharma ji ko ₹500 dena hai", "Maine Sharma ji ko ₹500 diye", "Sharma ji ko kitna dena baaki hai?", "Naya ghar add karo", "Aaj Activa ke 700 mile"],
  mr: ["शर्मा काकूंकडून पाचशे रुपये उचल घेतली", "शर्मा काकूंना पाचशे रुपये द्यायचे आहेत", "शर्मा ताईंचा हिशोब किती झाला", "आज कुठे काम केलं"],
  kn: ["ಶರ್ಮಾ ಅವರು 300 ರೂಪಾಯಿ ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು", "ಶರ್ಮಾ ಅವರಿಗೆ 500 ರೂಪಾಯಿ ಕೊಡಬೇಕು", "ಶರ್ಮಾ ಅವರ ಲೆಕ್ಕ ಎಷ್ಟು?", "ಹೊಸ ಮನೆ ಸೇರಿಸಿ"],
  ta: ["சர்மா 300 ரூபாய் அட்வான்ஸ் கொடுத்தாங்க", "சர்மாவுக்கு 500 ரூபாய் கொடுக்க வேண்டும்", "சர்மா கணக்கு எவ்வளவு?", "புது வீடு சேர்"],
  te: ["శర్మ గారు 300 రూపాయలు అడ్వాన్స్ ఇచ్చారు", "శర్మ గారికి 500 రూపాయలు ఇవ్వాలి", "శర్మ గారి లెక్క ఎంత?", "కొత్త ఇల్లు చేర్చు"],
};

export function Home({ convo, worker, households, online, demo }: { convo: Convo; worker: Worker; households: Household[]; online: boolean; demo: boolean }) {
  const lang = homeLang(worker.language);
  const ui = getUi();
  const [text, setText] = useState("");
  const [showSide, setShowSide] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const month = monthKey(new Date());
  const monthEntries = useLiveQuery(() => entriesForMonth(month), [month], []);
  const monthPayments = useLiveQuery(() => paymentsForMonth(month), [month], []);
  const recent = useLiveQuery(() => entriesBetween(iso(addDays(new Date(), -62)), iso(new Date())), [], []);
  const unconfirmed = recent.filter((e) => !e.confirmed && !e.deleted);
  const employers = households.filter((h) => isEmployer(h) && !h.demo);
  const paydays = useMemo(() => {
    const m = new Map<string, Payday>();
    for (const h of employers) m.set(h.id, computePayday(h, monthEntries, month, monthPayments));
    return m;
  }, [employers, monthEntries, monthPayments, month]);

  const send = () => {
    if (!text.trim()) return;
    convo.submitText(text);
    setText("");
  };

  const micLabel = convo.phase === "listening" ? t("listening") : convo.phase === "thinking" ? t("thinking") : convo.phase === "speaking" ? t("speaking") : t("tapToSpeak");
  const micIcon = convo.phase === "listening" ? "⏹" : convo.phase === "thinking" ? "⏳" : convo.phase === "speaking" ? "🔊" : "🎤";
  const lastApp = [...convo.turns].reverse().find((x) => x.who === "app");
  const lastMe = [...convo.turns].reverse().find((x) => x.who === "me");
  const turnText = (x: NonNullable<typeof lastApp>) => (x.byLang ? x.byLang[ui] : x.text);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => { if (lastApp?.kind === "answer" || lastApp?.kind === "saved") resultRef.current?.focus(); }, [lastApp?.id, lastApp?.kind]);
  const p = convo.pending;
  const insight = convo.insight;

  const side = (
    <>
      {insight && lastApp?.kind === "answer" ? <InsightPanel insight={insight} /> : (
        <section className="side-quick">
          <p className="eyebrow">{tr({ en: "Quick entry", hi: "Jaldi entry", mr: "पटकन नोंद", kn: "ತ್ವರಿತ ನಮೂದು", ta: "விரைவுப் பதிவு", te: "త్వరిత నమోదు" })}</p>
          {employers.length === 0 && <FirstHousehold />}
          <div className="hh-grid compact">
            {employers.map((h) => <HouseCard key={h.id} h={h} p={paydays.get(h.id)!} convo={convo} />)}
          </div>
        </section>
      )}
    </>
  );

  return (
    <div className="assistant">
      <div className="assist-main">
        {demo && (
          <section className="demo-questions card" aria-label={tr({ en: "Demo questions", hi: "Demo sawaal", mr: "डेमो प्रश्न", kn: "ಡೆಮೊ ಪ್ರಶ್ನೆಗಳು", ta: "டெமோ கேள்விகள்", te: "డెమో ప్రశ్నలు" })}>
            <p className="eyebrow">🧪 {tr({ en: "Try asking — answers come from the demo diary", hi: "Poochh kar dekhiye — jawab demo diary se", mr: "विचारून पाहा — उत्तरे डेमो वहीतून", kn: "ಕೇಳಿ ನೋಡಿ — ಉತ್ತರಗಳು ಡೆಮೊ ಡೈರಿಯಿಂದ ಬರುತ್ತವೆ", ta: "கேட்டுப் பாருங்கள் — பதில்கள் டெமோ டைரியிலிருந்து வரும்", te: "అడిగి చూడండి — జవాబులు డెమో డైరీ నుండి వస్తాయి" })}</p>
            <div className="chips">{DEMO_QUESTIONS.map((q) => <button key={q} className="chip strong" onClick={() => convo.submitText(q)} data-testid="demo-question">{q}</button>)}</div>
          </section>
        )}

        <section className="composer" aria-label={tr({ en: "Speak or type", hi: "Boliye ya likhiye", mr: "बोला किंवा लिहा", kn: "ಮಾತಾಡಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ", ta: "பேசுங்கள் அல்லது டைப் செய்யுங்கள்", te: "మాట్లాడండి లేదా టైప్ చేయండి" })}>
          <button className={`mic ${convo.phase}`} onClick={convo.toggleMic} aria-label={micLabel} data-testid="mic">
            <span className="mic-icon" aria-hidden>{micIcon}</span>
            <span className="mic-text">{micLabel}</span>
          </button>
          <form className="type-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <label className="sr-only" htmlFor="type-input">{t("typeInstead")}</label>
            <input id="type-input" ref={inputRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={t("typePlaceholder")} data-testid="type-input" autoComplete="off" enterKeyHint="send" />
            <button className="small-btn primary" type="submit" disabled={!text.trim()}>{t("send")}</button>
          </form>
          <div className="composer-meta">
            <label className="mic-locale">{tr({ en: "Mic language", hi: "Mic ki bhasha", mr: "माइकची भाषा", kn: "ಮೈಕ್ ಭಾಷೆ", ta: "மைக் மொழி", te: "మైక్ భాష" })}
              <select value={convo.micLang} onChange={(e) => convo.chooseMicLang(e.target.value as typeof convo.micLang)}>
                {[...SPOKEN_LANGS, "en" as const].map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
              </select>
            </label>
            {!online && <span className="offline-chip">📴 {t("offline")}</span>}
          </div>
          {convo.interim && <div className="bubble from-me interim">🗣️ {convo.interim}</div>}
          {convo.notice && (
            <div className="notice" role="alert" data-testid="notice">
              {t(convo.notice)}
              <button className="linklike" onClick={() => convo.setNotice(null)} aria-label="OK">✕</button>
            </div>
          )}
        </section>

        {p?.batch && <BatchReview key={p.batch.id} convo={convo} />}
        {p?.kind === "ledger" && <LedgerCard convo={convo} households={households} />}
        {p?.kind === "salary" && <SalaryCard convo={convo} households={households} />}
        {p && !p.batch && (p.kind === "entry" || p.kind === "household") && <DraftCard convo={convo} households={households} />}

        {lastApp && (!p || lastApp.kind === "answer" || lastApp.kind === "question") && (
          <div tabIndex={-1} ref={resultRef} className={`answer-card ${lastApp.kind ?? ""}`} data-testid="last-reply" aria-live="polite">
            {lastMe && <p className="asked">“{lastMe.text}”</p>}
            {lastApp.kind === "answer" && insight && insight.amount != null && (
              <MoneyLine amount={insight.amount} dir={insight.direction} who={insight.partyName ?? undefined} size="lg" />
            )}
            <p className="answer-text"><span aria-hidden>{lastApp.kind === "saved" ? "✅ " : lastApp.kind === "error" ? "⚠️ " : ""}</span>{turnText(lastApp)}</p>
            <div className="row wrap">
              <button className="small-btn" onClick={() => void convo.replay()} data-testid="replay">{t("hearAgain")}</button>
              {insight && lastApp.kind === "answer" && <button className="small-btn only-phone" onClick={() => setShowSide((s) => !s)} aria-expanded={showSide} data-testid="view-records">{tr({ en: "View records", hi: "Records dekho", mr: "नोंदी पाहा", kn: "ದಾಖಲೆಗಳನ್ನು ನೋಡಿ", ta: "பதிவுகளைப் பாருங்கள்", te: "రికార్డులు చూడండి" })}</button>}
            </div>
            {!p && <VoiceLine voice={convo.voice} compact />}
          </div>
        )}
        {convo.choices.length > 0 && (
          <div className="choices" role="group" aria-label={tr({ en: "Choices", hi: "Vikalp", mr: "पर्याय", kn: "ಆಯ್ಕೆಗಳು", ta: "தேர்வுகள்", te: "ఎంపికలు" })}>
            {convo.choices.map((c) => <button key={c.label} className="small-btn choice" onClick={() => convo.submitText(c.label)}>{c.label}</button>)}
          </div>
        )}

        <div className={`side-inline only-phone ${showSide ? "open" : ""}`}>{showSide && insight && <InsightPanel insight={insight} />}</div>

        {unconfirmed.length > 0 && (
          <section className="card warn">
            <h2>⏳ {t("unconfirmed")}</h2>
            {unconfirmed.map((e) => (
              <EntryRow key={e.id} e={e} lang={lang} households={households} showHousehold
                extra={<button className="small-btn primary" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}>{t("confirm")}</button>} />
            ))}
          </section>
        )}

        <div className="row wrap">
          {!p && <button className="small-btn" onClick={() => convo.editBatch({ id: uid("job"), date: iso(new Date()), raw: "", language: convo.micLang, rows: [emptyJob()] })}>＋ {copy.add[ui]}</button>}
        </div>
        <details className="examples">
          <summary>💡 {t("trySaying")}</summary>
          <div className="chips">{EXAMPLES[lang].map((ex) => <button key={ex} className="chip" onClick={() => convo.submitText(ex)}>{ex}</button>)}</div>
        </details>
        {convo.turns.length > 0 && (
          <details className="examples convo-log">
            <summary>💬 {t("conversation")} ({convo.turns.length})</summary>
            <div className="log" data-testid="conversation-log">
              {convo.turns.map((tu) => (
                <div key={tu.id} className={`bubble from-${tu.who} ${tu.kind ?? ""}`} data-testid={`turn-${tu.who}`}>
                  <span>{tu.byLang ? tu.byLang[ui] : tu.text}</span>
                </div>
              ))}
            </div>
          </details>
        )}
        <div className="only-phone">{!insight || lastApp?.kind !== "answer" ? side : null}</div>
      </div>
      <aside className="assist-side only-wide" aria-label={tr({ en: "Details", hi: "Vivaran", mr: "तपशील", kn: "ವಿವರಗಳು", ta: "விவரங்கள்", te: "వివరాలు" })}>{side}</aside>
    </div>
  );
}

/** One household: balance at a glance and one-tap Worked / Leave / Advance / Extra. */
export function HouseCard({ h, p, convo }: { h: Household; p: Payday; convo: Convo }) {
  const [money, setMoney] = useState<EntryType | null>(null);
  const [amount, setAmount] = useState("");
  const ui = getUi();
  const today = iso(new Date());
  const quick = (type: EntryType) => {
    if (type === "advance" || type === "extra") { setMoney(money === type ? null : type); setAmount(""); return; }
    convo.startDraft({ household_id: h.id, date: today, type, tasks: type === "work" ? h.agreed_tasks : [], amount: null });
  };
  const goMoney = () => {
    const n = Math.round(Number(amount));
    if (!money || !(n > 0)) return;
    convo.startDraft({ household_id: h.id, date: today, type: money, tasks: [], amount: n });
    setMoney(null);
    setAmount("");
  };
  return (
    <div className="hh-card" data-testid={`household-${h.id}`}>
      <a className="hh-head" href={`#/people/${encodeURIComponent(h.id)}`}>
        <span className="hh-name">{householdLabel(h, ui)} <span aria-hidden>›</span></span>
        <span className={`hh-due ${p.excess > 0 ? "excess" : ""}`}>
          <small>{p.excess > 0 ? t("paidExtra") : p.received > 0 ? t("stillToGet") : t("due")}</small>
          <strong data-testid="card-balance">₹{formatINR(p.excess > 0 ? p.excess : p.received > 0 ? p.pending : p.due)}</strong>
        </span>
      </a>
      <div className="quick" role="group" aria-label={householdLabel(h, ui)}>
        {(["work", "leave", "advance", "extra"] as EntryType[]).map((ty) => (
          <button key={ty} className={`quick-btn ${money === ty ? "on" : ""}`} onClick={() => quick(ty)} data-testid={`quick-${ty}-${h.id}`} aria-expanded={ty === "advance" || ty === "extra" ? money === ty : undefined}>
            <span aria-hidden>{TYPE_ICON[ty]}</span>
            <span>{t(ty === "work" ? "worked" : ty)}</span>
          </button>
        ))}
      </div>
      {money && (
        <form className="quick-amount" onSubmit={(e) => { e.preventDefault(); goMoney(); }}>
          <label className="field">{TYPE_ICON[money]} {t(money === "work" ? "worked" : money)} — {t("amountFor")}
            <input autoFocus type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid={`quick-amount-${h.id}`} />
          </label>
          <div className="row">
            <button className="small-btn primary" type="submit" disabled={!(Number(amount) > 0)} data-testid={`quick-next-${h.id}`}>{t("next")} →</button>
            <button className="small-btn" type="button" onClick={() => setMoney(null)}>{t("cancel")}</button>
          </div>
        </form>
      )}
    </div>
  );
}

function FirstHousehold() {
  return (
    <section className="first" data-testid="first-household">
      <h2>🏠 {t("firstTitle")}</h2>
      <p>🎤 {t("firstSay")}</p>
      <p className="muted">{t("orByHand")}</p>
      <AddHouseForm />
    </section>
  );
}

export function AddHouseForm({ onAdded, role = "employer", collect = false, nameLabel, payLabel }: { onAdded?: (id: string) => void; role?: "employer" | "person"; collect?: boolean; nameLabel?: string; payLabel?: string }) {
  const [name, setName] = useState("");
  const [pay, setPay] = useState("");
  const [busy, setBusy] = useState(false);
  const [dup, setDup] = useState<string | null>(null);
  const add = async () => {
    const n = name.trim();
    if (!n || busy) return;
    setBusy(true);
    try {
      const all = await db.households.toArray();
      const same = all.find((h) => h.display_name.toLowerCase().replace(/\s+ji$/, "") === n.toLowerCase().replace(/\s+ji$/, ""));
      if (same) { setDup(same.display_name); return; }
      // A tenant or a student is just "Rahul"; a house is "Sharma ji".
      const display = collect || role === "person" || n.includes(" ") || /(ji|जी)$/i.test(n) ? n : `${n} ji`;
      const extra: Partial<Household> = role === "person" ? { role: "person", agreed_tasks: [], terms: [] }
        : collect ? { agreed_tasks: [], allowed_leave_days: 0, deduct_leave: false, collect: true } : {};
      const h = newHousehold(display.charAt(0).toUpperCase() + display.slice(1), role === "person" ? 0 : Number(pay) || 0, extra);
      await db.households.put(h);
      setName(""); setPay(""); setDup(null);
      onAdded?.(h.id);
    } finally {
      setBusy(false);
    }
  };
  return (
    <form className="add-house" onSubmit={(e) => { e.preventDefault(); void add(); }}>
      <label className="field">{nameLabel ? nameLabel : role === "person" ? tr({ en: "Name (e.g. Ramesh bhai)", hi: "Naam (jaise Ramesh bhai)", mr: "नाव (जसं रमेश भाऊ)", kn: "ಹೆಸರು (ಉದಾ. ರಮೇಶ್)", ta: "பெயர் (எ.கா. ரமேஷ்)", te: "పేరు (ఉదా. రమేష్)" }) : t("houseName")}
        <input value={name} onChange={(e) => { setName(e.target.value); setDup(null); }} data-testid="new-house-name" autoComplete="off" />
      </label>
      {role === "employer" && (
        <label className="field">{payLabel ?? t("monthlyPay")}
          <input type="number" inputMode="numeric" min={0} value={pay} onChange={(e) => setPay(e.target.value)} data-testid="new-house-pay" />
        </label>
      )}
      {dup && <p className="voice-line warn" role="alert">{tr({ en: `${dup} is already saved.`, hi: `${dup} pehle se save hai.`, mr: `${dup} आधीच जतन आहे.`, kn: `${dup} ಈಗಾಗಲೇ ಉಳಿಸಲಾಗಿದೆ.`, ta: `${dup} ஏற்கனவே சேமிக்கப்பட்டுள்ளது.`, te: `${dup} ఇప్పటికే సేవ్ అయింది.` })}</p>}
      <button className="small-btn primary" type="submit" disabled={!name.trim() || busy} data-testid="new-house-add">{role === "person" ? tr({ en: "＋ Add person", hi: "＋ Vyakti jodo", mr: "＋ व्यक्ती जोडा", kn: "＋ ವ್ಯಕ್ತಿ ಸೇರಿಸಿ", ta: "＋ நபரைச் சேர்", te: "＋ వ్యక్తిని చేర్చు" }) : t("addHouse")}</button>
    </form>
  );
}
