import { useEffect, useMemo, useRef, useState } from "react";
import type { Entry, Household, Worker } from "../lib/types";
import type { useConversation } from "../useConversation";
import { getUi, t } from "../lib/i18n";
import { computePayday } from "../lib/payday";
import { monthKey } from "../lib/dates";
import { formatINR } from "../lib/numbers";
import { EntryRow } from "./EntryRow";
import { editEntry } from "../lib/db";
import { householdName } from "../lib/phrases";

type Convo = ReturnType<typeof useConversation>;

const EXAMPLES = {
  en: [
    "Sharma ji, sweeping and dishes done, got 500 advance",
    "Verma ji, leave today",
    "Gupta ji, party work, 200 extra",
    "How much does Sharma ji owe me?",
    "Where did I work today?",
    "New house, Mehta ji, 4000 a month, sweeping and dishes, 2 leave",
  ],
  hi: [
    "Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila",
    "Aaj Verma ji ke yahan chutti",
    "Gupta ji ke yahan party ka kaam, do sau extra",
    "Sharma ji ka kitna hua?",
    "Aaj kahan kaam kiya?",
    "Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti",
  ],
  mr: [
    "शर्मा काकू झाडू भांडी झाली",
    "आज वर्मांकडे सुट्टी",
    "गुप्ते काकूंकडून पाचशे रुपये उचल घेतली",
    "शर्मा ताईंचा हिशोब किती झाला",
    "आज कुठे काम केलं",
  ],
};

export function Home({ convo, worker, households, entries }: { convo: Convo; worker: Worker; households: Household[]; entries: Entry[] }) {
  const lang = worker.language;
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const logRef = useRef<HTMLDivElement>(null);
  const month = monthKey(new Date());
  const unconfirmed = entries.filter((e) => !e.confirmed && !e.deleted);

  useEffect(() => {
    logRef.current?.scrollTo({ top: logRef.current.scrollHeight, behavior: "smooth" });
  }, [convo.turns, convo.interim, convo.pending]);

  const paydays = useMemo(
    () => households.map((h) => ({ h, p: computePayday(h, entries, month) })),
    [households, entries, month],
  );

  const send = () => {
    if (!text.trim()) return;
    convo.submitText(text);
    setText("");
  };

  const micLabel =
    convo.phase === "listening" ? t("listening", lang) : convo.phase === "thinking" ? t("thinking", lang) : convo.phase === "speaking" ? t("speaking", lang) : t("tapToSpeak", lang);
  const micIcon = convo.phase === "listening" ? "⏹️" : convo.phase === "thinking" ? "⏳" : convo.phase === "speaking" ? "🔊" : "🎤";
  const showConfirm = convo.pending && convo.pending.readBack.display && convo.awaiting === "confirm";

  return (
    <div className="home">
      <section className="convo" aria-live="polite">
        <div className="log" ref={logRef} data-testid="conversation-log">
          {convo.turns.length === 0 && <p className="hint">{t("tagline", lang)}</p>}
          {convo.turns.map((tu) => (
            <div key={tu.id} className={`bubble from-${tu.who} ${tu.kind ?? ""}`} data-testid={`turn-${tu.who}`}>
              <span className="bubble-icon" aria-hidden>
                {tu.who === "me" ? "🗣️" : tu.kind === "saved" ? "✅" : tu.kind === "question" ? "❓" : tu.kind === "error" ? "⚠️" : tu.kind === "answer" ? "💰" : "💬"}
              </span>
              <span>
                {getUi() === "en" && tu.en ? tu.en : tu.text}
              </span>
              {tu.via === "llm" && <span className="via">AI</span>}
            </div>
          ))}
          {convo.interim && <div className="bubble from-me interim">🗣️ {convo.interim}</div>}
        </div>

        {showConfirm && (
          <div className="confirm-bar" data-testid="confirm-bar">
            <button className="big-btn yes" onClick={() => void convo.confirmPending()} aria-label="Yes, save">✓ {t("yes", lang)}</button>
            <button className="big-btn no" onClick={() => convo.startNo()} aria-label="No, change">✗ {t("no", lang)}</button>
            <button className="small-btn" onClick={() => void convo.cancelPending()}>{t("cancel", lang)}</button>
          </div>
        )}
      </section>

      <div className="mic-wrap">
        <button
          className={`mic ${convo.phase}`}
          onClick={convo.toggleMic}
          aria-label={micLabel}
          data-testid="mic"
        >
          <span aria-hidden>{micIcon}</span>
        </button>
        <div className="mic-label">{micLabel}</div>
      </div>

      <div className="type-row">
        {!typing ? (
          <button className="small-btn" onClick={() => setTyping(true)}>{t("typeInstead", lang)}</button>
        ) : (
          <form className="type-form" onSubmit={(e) => { e.preventDefault(); send(); }}>
            <input
              autoFocus
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("typePlaceholder", lang)}
              aria-label="Type a sentence"
              data-testid="type-input"
            />
            <button className="small-btn primary" type="submit">{t("send", lang)}</button>
          </form>
        )}
      </div>

      <details className="examples">
        <summary>💡 {t("trySaying", lang)}</summary>
        <div className="chips">
          {(getUi() === "en" ? EXAMPLES.en : EXAMPLES[lang]).map((ex) => (
            <button key={ex} className="chip" onClick={() => convo.submitText(ex)}>{ex}</button>
          ))}
        </div>
      </details>

      {unconfirmed.length > 0 && (
        <section className="card warn">
          <h2>⏳ {t("unconfirmed", lang)}</h2>
          {unconfirmed.map((e) => (
            <EntryRow key={e.id} e={e} lang={lang} households={households} showHousehold
              extra={<button className="small-btn primary" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}>{t("confirm", lang)}</button>} />
          ))}
        </section>
      )}

      <section>
        <h2 className="section-title">🏠 {t("households", lang)} · {t("thisMonth", lang)}</h2>
        <div className="hh-grid">
          {paydays.map(({ h, p }) => (
            <a key={h.id} className="hh-card" href={`#/house/${encodeURIComponent(h.id)}`} data-testid={`household-${h.id}`}>
              <div className="hh-name">{getUi() === "en" ? h.display_name : householdName(h, lang, false)}</div>
              <div className="hh-due">
                <small>{t("due", lang)}</small>
                <strong>₹{formatINR(p.owed)}</strong>
              </div>
              <div className="hh-stats">
                <span title="days worked">✅ {p.days_worked}</span>
                <span title="leave">🏖️ {p.leave_days}</span>
                <span title="advance">💸 {formatINR(p.advances)}</span>
                <span title="extra">➕ {formatINR(p.extras)}</span>
              </div>
            </a>
          ))}
        </div>
      </section>
    </div>
  );
}
