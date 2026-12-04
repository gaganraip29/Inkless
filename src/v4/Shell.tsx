// plan.md Phase 5 — the single-mic interface.
// Three layers, top to bottom: a context line (who and what is in focus), the answer space (headline figure,
// then the Phase 4 table), and the microphone with a one-word state label. No navigation bar: Records,
// People and Overview are reached by voice ("records dikhao") or from the sheet (swipe up, or "Menu").
// The data layer, the conversation hook and exactly-once saves are the same as in the classic interface.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { Pending, useConversation } from "../useConversation";
import type { Household, ScreenLang, Worker } from "../lib/types";
import { getUi, SCREEN_LANG_LABEL, t, tr } from "../lib/i18n";
import { headline, jobsTable, periodLabel, rupees, shareText, tableFor, whatsappText, type Headline } from "../lib/present";
import { MoneyTable } from "../components/MoneyTable";
import { DraftCard } from "../components/DraftCard";
import { LedgerCard, SalaryCard } from "../components/LedgerCard";
import { BatchReview, emptyJob } from "../components/ServiceDiary";
import { EntryRow } from "../components/EntryRow";
import { editEntry, entriesBetween, uid } from "../lib/db";
import { addDays, iso } from "../lib/dates";
import { householdLabel } from "../lib/phrases";
import { DEMO_QUESTIONS, type Mode } from "../lib/demo";
import { stripIcons } from "../lib/shell";
import { Mic, micLabel, type MicState } from "./Mic";
import { useIconFilter } from "./iconFilter";
import type { PodState } from "../native/echo";

type Convo = ReturnType<typeof useConversation>;

const EXAMPLES: Record<ScreenLang, string[]> = {
  hi: ["Sharma ji se ₹300 advance mila", "Sharma ji ka kitna hua?", "Ramesh bhai ko ₹500 dena hai"],
  en: ["Sharma ji gave me ₹300 advance", "How much does Sharma ji owe me?", "I owe Ramesh bhai ₹500"],
  mr: ["शर्मा काकूंकडून पाचशे रुपये उचल घेतली", "शर्मा ताईंचा हिशोब किती झाला", "आज कुठे काम केलं"],
};
const SHEET_LINKS = [
  { path: "/records", label: { en: "Records", hi: "Records", mr: "नोंदी" }, testid: "sheet-records" },
  { path: "/people", label: { en: "People & jobs", hi: "Log, kaam", mr: "लोक, कामे" }, testid: "sheet-people" },
  { path: "/overview", label: { en: "Overview", hi: "Saransh", mr: "आढावा" }, testid: "sheet-overview" },
  { path: "/settings", label: { en: "Settings", hi: "Settings", mr: "सेटिंग्ज" }, testid: "sheet-settings" },
];

function useWide(): boolean {
  const q = "(min-width: 1100px)";
  const [wide, setWide] = useState(() => typeof matchMedia !== "undefined" && matchMedia(q).matches);
  useEffect(() => {
    const m = matchMedia(q);
    const on = () => setWide(m.matches);
    m.addEventListener("change", on);
    return () => m.removeEventListener("change", on);
  }, []);
  return wide;
}
const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The headline figure. It counts up once, the first time an answer appears; never again, never with reduced motion. */
const COUNTED = new Set<string>();
function BigFigure({ h, k }: { h: Headline; k: string }) {
  const [shown, setShown] = useState<number | null>(() => (h.amount == null || COUNTED.has(k) || reducedMotion() ? h.amount : 0));
  useEffect(() => {
    if (h.amount == null || COUNTED.has(k) || reducedMotion()) { setShown(h.amount); return; }
    const target = h.amount;
    const start = performance.now();
    let raf = 0;
    const step = (now: number) => {
      const p = Math.min(1, (now - start) / 280);
      setShown(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(step);
      else COUNTED.add(k);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [k, h.amount]);
  return (
    <p className={`v4-figure dir-${h.dir}`} data-testid="figure" data-value={h.amount ?? ""}>
      <span aria-hidden="true">{h.amount == null ? h.figure : rupees(shown ?? h.amount)}</span>
      <span className="sr-only">{h.figure}</span>
    </p>
  );
}

function HeadlineBlock({ h, k }: { h: Headline; k: string }) {
  return (
    <div className="v4-headline" data-testid="headline">
      <BigFigure h={h} k={k} />
      <p className="v4-what"><span className={`v4-dir dir-${h.dir}`}>{h.what}</span>{h.who ? ` · ${h.who}` : ""} · {h.when}</p>
    </div>
  );
}

const TYPE_WORD = { work: "worked", leave: "leave", advance: "advance", extra: "extra" } as const;
/** What a draft would save, as a headline: "₹500 · Advance · Sharma ji · Today". */
function draftHeadline(p: Pending, households: Household[], l: ScreenLang): Headline | null {
  const name = (id: string | null | undefined, fallback?: string | null) => {
    const h = households.find((x) => x.id === id);
    return h ? householdLabel(h, l) : fallback ?? null;
  };
  const mk = (amount: number | null, what: string, who: string | null, when: string, dir: Headline["dir"]): Headline => {
    const figure = amount == null ? "₹ —" : rupees(amount);
    return { amount, figure, what, who, when, dir, line: [figure, what, who, when].filter(Boolean).join(" · ") };
  };
  if (p.kind === "household" && p.hd) return mk(p.hd.monthly_pay, tr({ en: "New household, per month", hi: "Naya ghar, mahine ka", mr: "नवीन घर, महिन्याचे" }), p.hd.display_name || "?", tr({ en: "from this month", hi: "is mahine se", mr: "या महिन्यापासून" }), "none");
  if (p.kind === "ledger" && p.ledger) {
    const d = p.ledger;
    return mk(d.amount, d.kind === "obligation" ? tr({ en: "To pay", hi: "Dena hai", mr: "द्यायचे" }) : tr({ en: "Paid", hi: "Diya", mr: "दिले" }), name(d.party_id, d.party_name), periodLabel(d.date, l), d.kind === "obligation" ? "owed" : "out");
  }
  if (p.kind === "salary" && p.salary) return mk(p.salary.amount, tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला" }), name(p.salary.household_id), periodLabel(p.salary.date, l), "in");
  if (p.batch) {
    const rec = p.batch.rows.reduce((a, r) => a + (r.received ?? 0), 0);
    return mk(rec, tr({ en: "Jobs, received", hi: "Kaam, mila", mr: "कामे, मिळाले" }), null, periodLabel(p.batch.date, l), "in");
  }
  if (p.draft) {
    const d = p.draft;
    const what = d.type ? stripIcons(t(TYPE_WORD[d.type])) : tr({ en: "Entry", hi: "Entry", mr: "नोंद" });
    return mk(d.type === "work" || d.type === "leave" ? null : d.amount, what, name(d.household_id, d.household_guess), periodLabel(d.date, l), d.type === "advance" ? "in" : "none");
  }
  return null;
}

export interface ShellProps {
  convo: Convo;
  worker: Worker;
  households: Household[];
  online: boolean;
  mode: Mode;
  path: string;
  sheetPage: ReactNode | null; // Records / People / Overview / Settings for the current route, or null
  pod?: PodState; // Echo Pod connection (Android app); the chip opens #/pod
  screen: ScreenLang;
  setScreen: (s: ScreenLang) => void;
  muted: boolean;
  setMute: (m: boolean) => void;
  switchMode: (m: Mode) => Promise<void>;
  quietNav: (hash: string) => void; // change route without interrupting the voice (e.g. closing the sheet after a save)
}

export function V4Shell(props: ShellProps) {
  const { convo, worker, households, online, mode, path, sheetPage, muted, setMute } = props;
  const l = getUi();
  const root = useRef<HTMLDivElement>(null);
  useIconFilter(root);
  const wide = useWide();
  const [typing, setTyping] = useState(false);
  const [text, setText] = useState("");
  const typeRef = useRef<HTMLInputElement>(null);
  const p = convo.pending;

  // ---- the sheet: route-driven, so voice navigation ("records dikhao") opens it too
  let page: ReactNode = sheetPage;
  if (path === "/draft") page = p ? <DraftEditor convo={convo} households={households} /> : null;
  else if (path === "/menu") page = <Menu {...props} onType={() => { props.quietNav("#/"); setTyping(true); }} />;
  const open = page != null;
  const close = () => { window.location.hash = "#/"; };
  // After a save from the correction form, the sheet closes without cutting off "Likh liya".
  useEffect(() => { if (path === "/draft" && !p) props.quietNav("#/"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [path, p]);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
  const sheetRef = useRef<HTMLElement>(null);
  useEffect(() => { if (sheetRef.current) (sheetRef.current as HTMLElement & { inert: boolean }).inert = !open; }, [open]);
  useEffect(() => { if (typing) setTimeout(() => typeRef.current?.focus(), 30); }, [typing]);

  // ---- swipe up on the answer space opens the sheet; swipe down on the sheet's bar closes it
  const touch = useRef<{ x: number; y: number } | null>(null);
  const onTouchStart = (e: React.TouchEvent) => { const t0 = e.touches[0]; touch.current = { x: t0.clientX, y: t0.clientY }; };
  const swipe = (e: React.TouchEvent, dir: "up" | "down", go: () => void) => {
    const s = touch.current; touch.current = null;
    if (!s) return;
    const t1 = e.changedTouches[0];
    const dy = t1.clientY - s.y, dx = Math.abs(t1.clientX - s.x);
    if (dx < 60 && (dir === "up" ? dy < -70 : dy > 70)) go();
  };

  // ---- state
  const lastApp = [...convo.turns].reverse().find((x) => x.who === "app");
  const lastMe = [...convo.turns].reverse().find((x) => x.who === "me");
  const turnText = (x: NonNullable<typeof lastApp>) => stripIcons(x.byLang ? x.byLang[l] : x.text);
  const insight = convo.insight;
  const answer = !p && lastApp?.kind === "answer" && insight ? insight : null;
  const ah = answer ? headline(answer, l) : null;
  const dh = p ? draftHeadline(p, households, l) : null;
  const failedVoice = ["failed", "muted", "unsure", "interrupted"].includes(convo.voice.status);
  const micState: MicState = convo.phase !== "idle" ? convo.phase : (convo.notice || !online ? "error" : "idle");

  // Save / Change exist only so a worker can still finish when the read-back could not be heard.
  const showSave = !!p && !!p.readBack && !p.batch && failedVoice && convo.saveState !== "saving";
  const showChange = !!p && (failedVoice || !p.readBack) && path !== "/draft";

  let note: ReactNode = null;
  if (convo.notice) note = <>{stripIcons(t(convo.notice))} <button className="v4-link" onClick={() => convo.setNotice(null)}>OK</button></>;
  else if (!online) note = stripIcons(t("offline"));
  else if (p && failedVoice) note = convo.voice.status === "muted" ? stripIcons(t("voiceMuted")) : tr({ en: "Couldn't play the voice. Check the entry and tap Save.", hi: "Awaaz nahi chali. Entry dekhkar Save dabaiye.", mr: "आवाज वाजला नाही. नोंद पाहून जतन करा दाबा." });

  const context = dh ? [dh.who, dh.when].filter(Boolean).join(" · ")
    : ah ? [ah.who ?? ah.what, ah.when].filter(Boolean).join(" · ")
    : `${stripIcons(t("appName"))} · ${periodLabel(iso(new Date()), l)}`;

  const recent = useLiveQuery(() => entriesBetween(iso(addDays(new Date(), -62)), iso(new Date())), [], []);
  const unconfirmed = recent.filter((e) => !e.confirmed && !e.deleted);

  const send = () => { if (!text.trim()) return; convo.submitText(text); setText(""); setTyping(false); };

  return (
    <div ref={root} className={`v4 ${open ? "sheet-open" : ""} ${wide ? "is-wide" : ""} mode-${mode}`}>
      <a className="skip-link" href="#main">{tr({ en: "Skip to content", hi: "Content par jaayein", mr: "मजकुराकडे जा" })}</a>
      <div className="v4-stage">
        <header className="v4-top">
          <p className="v4-context" data-testid="context-line">{context}</p>
          {props.pod && props.pod.state !== "unsupported" && (
            <a className={`v4-link pod-chip pod-${props.pod.state}`} href="#/pod" data-testid="pod-chip"
              aria-label={tr({ en: "Echo Pod", hi: "Echo Pod", mr: "Echo Pod" })}>
              <span className="pod-dot" aria-hidden />{props.pod.state === "connected" ? tr({ en: "Pod", hi: "Pod", mr: "पॉड" }) : tr({ en: "Pod off", hi: "Pod band", mr: "पॉड बंद" })}
            </a>
          )}
          <a className="v4-link v4-menu-link" href="#/menu" data-testid="open-menu" aria-haspopup="dialog">{tr({ en: "Menu", hi: "Menu", mr: "मेनू" })}</a>
        </header>
        {(mode === "demo" || muted) && (
          <div className="v4-status" role="status">
            {mode === "demo" && <p data-testid="demo-bar">{tr({ en: "Demo diary — sample records; your real diary is untouched.", hi: "Demo diary — sample records; aapki asli diary pe asar nahi.", mr: "डेमो वही — नमुना नोंदी; तुमची खरी वही बदलत नाही." })} <button className="v4-link" onClick={() => void props.switchMode("real")} data-testid="leave-demo">{tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत" })}</button></p>}
            {muted && <p>{stripIcons(t("muted"))} <button className="v4-link" onClick={() => setMute(false)} data-testid="unmute">{tr({ en: "Turn voice on", hi: "Awaaz chalu karo", mr: "आवाज चालू करा" })}</button></p>}
          </div>
        )}

        <main id="main" tabIndex={-1} className="v4-answer" onTouchStart={onTouchStart} onTouchEnd={(e) => swipe(e, "up", () => { window.location.hash = "#/menu"; })}>
          <h1 className="sr-only">{stripIcons(t("appName"))}</h1>
          <div className="v4-answer-inner" aria-live="polite" data-testid="last-reply">
            {lastMe && (p || lastApp) && <p className="v4-said">“{lastMe.text}”</p>}
            {p ? (
              <section className="v4-draft" data-testid="draft" aria-label={stripIcons(t("checkEntry"))}>
                <p className="v4-label">{tr({ en: "Check this entry", hi: "Entry jaanchiye", mr: "नोंद तपासा" })}</p>
                {dh && <HeadlineBlock h={dh} k={`draft-${dh.line}`} />}
                {lastApp && <p className="v4-sentence">{turnText(lastApp)}</p>}
                {p.batch && <MoneyTable testid="draft-jobs" model={jobsTable(p.batch.rows.map((r, i) => ({ ...r, id: `${p.batch!.id}-${i}`, date: p.batch!.date, raw: "" })), l, tr({ en: "Jobs to save", hi: "Save hone wale kaam", mr: "जतन होणारी कामे" }))} />}
              </section>
            ) : answer && ah ? (
              <section className="v4-result" data-testid="answer">
                <HeadlineBlock h={ah} k={`${lastApp!.id}`} />
                <p className="v4-sentence">{turnText(lastApp!)}</p>
                <MoneyTable model={tableFor(answer, l)} hideCaption />
                {answer.excluded && <p className="v4-fine">{answer.excluded[l]}</p>}
                <p className="v4-actions">
                  <button className="v4-link" onClick={() => void convo.replay()} data-testid="replay">{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका" })}</button>
                  {answer.amount != null && <button className="v4-link" onClick={() => void shareText(whatsappText(ah, tableFor(answer, l)))} data-testid="share-answer">{tr({ en: "Share on WhatsApp", hi: "WhatsApp par bhejo", mr: "WhatsApp वर पाठवा" })}</button>}
                </p>
              </section>
            ) : lastApp ? (
              <section className={`v4-reply kind-${lastApp.kind ?? "info"}`} data-testid="reply">
                {lastApp.kind === "saved" && <p className="v4-label">{tr({ en: "Saved", hi: "Save ho gaya", mr: "जतन झाले" })}</p>}
                {lastApp.kind === "error" && <p className="v4-label">{tr({ en: "Not understood", hi: "Samajh nahi aaya", mr: "समजले नाही" })}</p>}
                <p className="v4-title">{turnText(lastApp)}</p>
                <p className="v4-actions"><button className="v4-link" onClick={() => void convo.replay()} data-testid="replay">{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका" })}</button></p>
              </section>
            ) : (
              <section className="v4-idle" data-testid="idle">
                <p className="v4-title">{tr({ en: "Namaste", hi: "Namaste", mr: "नमस्कार" })}{worker.name?.trim() ? `, ${worker.name.trim()}` : ""}</p>
                <p className="v4-sentence">{tr({ en: "Tap the mic and say what happened, or ask a question.", hi: "Mic dabaiye aur boliye kya hua, ya sawaal poochhiye.", mr: "माइक दाबा आणि काय झालं ते सांगा, किंवा प्रश्न विचारा." })}</p>
                <p className="v4-label">{mode === "demo" ? tr({ en: "Try asking", hi: "Poochh kar dekhiye", mr: "विचारून पाहा" }) : tr({ en: "For example", hi: "Jaise", mr: "उदाहरणार्थ" })}</p>
                <ul className="v4-examples">
                  {(mode === "demo" ? DEMO_QUESTIONS.slice(0, 4) : EXAMPLES[l]).map((q) => (
                    <li key={q}><button className="v4-link" onClick={() => convo.submitText(q)} data-testid={mode === "demo" ? "demo-question" : "example"}>{q}</button></li>
                  ))}
                </ul>
              </section>
            )}
            {convo.choices.length > 0 && (
              <section className="v4-choices" aria-label={tr({ en: "Choose one", hi: "Ek chuniye", mr: "एक निवडा" })}>
                <p className="v4-label">{tr({ en: "Say “first”, “second”, or the name", hi: "“Pehla”, “doosra” ya naam boliye", mr: "“पहिला”, “दुसरा” किंवा नाव सांगा" })}</p>
                <ol data-testid="choices">
                  {convo.choices.map((c, i) => (
                    <li key={c.label}><button className="v4-choice" onClick={() => convo.submitText(c.label)}><span className="v4-n">{i + 1}</span>{c.label}</button></li>
                  ))}
                </ol>
              </section>
            )}
            {!p && !lastApp && unconfirmed.length > 0 && (
              <section className="v4-unconfirmed">
                <p className="v4-label">{stripIcons(t("unconfirmed"))}</p>
                {unconfirmed.map((e) => (
                  <EntryRow key={e.id} e={e} lang={worker.language} households={households} showHousehold
                    extra={<button className="v4-link" onClick={() => void editEntry(e.id, { confirmed: true }, "confirmed by tap")}>{stripIcons(t("confirm"))}</button>} />
                ))}
              </section>
            )}
          </div>
          <p className="v4-swipe-hint" aria-hidden="true">{tr({ en: "Swipe up for records", hi: "Records ke liye upar swipe karein", mr: "नोंदींसाठी वर सरकवा" })}</p>
        </main>

        <div className="v4-dock">
          {convo.interim && <p className="v4-interim" data-testid="interim">“{convo.interim}”</p>}
          {typing && (
            <form className="v4-type" onSubmit={(e) => { e.preventDefault(); send(); }}>
              <label className="sr-only" htmlFor="v4-type-input">{stripIcons(t("typeInstead"))}</label>
              <input id="v4-type-input" ref={typeRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={stripIcons(t("typePlaceholder"))} data-testid="type-input" autoComplete="off" enterKeyHint="send" />
              <button className="v4-text-btn primary" type="submit" disabled={!text.trim()}>{stripIcons(t("send"))}</button>
              <button className="v4-link" type="button" onClick={() => setTyping(false)}>{tr({ en: "Close", hi: "Band karo", mr: "बंद करा" })}</button>
            </form>
          )}
          <div className="v4-dock-row">
            <div className="v4-side start">{showSave && <button className="v4-text-btn primary" onClick={() => void convo.confirmPending()} data-testid="save-draft">{tr({ en: "Save", hi: "Save", mr: "जतन करा" })}</button>}</div>
            <Mic state={micState} onTap={convo.toggleMic} onLongPress={() => setTyping(true)} activity={convo.interim} />
            <div className="v4-side end">{showChange && <a className="v4-text-btn" href="#/draft" data-testid="change-draft">{tr({ en: "Change", hi: "Badlo", mr: "बदला" })}</a>}</div>
          </div>
          <p className="v4-state" aria-live="polite" data-testid="mic-state">{micLabel(micState)}</p>
          {note && <p className="v4-note" role="status" data-testid="notice">{note}</p>}
          {convo.session && (
            <p className="v4-session" role="status" data-testid="session-pill">
              {tr({ en: "Hands-free — say “bas” to stop", hi: "Hands-free — rokne ke liye “bas” boliye", mr: "हँड्स-फ्री — थांबवायला “बस” म्हणा" })}{" "}
              <button className="v4-link" onClick={convo.endSession} data-testid="end-session">{tr({ en: "Stop", hi: "Roko", mr: "थांबवा" })}</button>
            </p>
          )}
        </div>
      </div>

      {open && !wide && <div className="v4-scrim" onClick={close} aria-hidden="true" />}
      <section ref={sheetRef} className={`v4-sheet ${open ? "open" : ""}`} role={wide ? "complementary" : "dialog"} aria-modal={open && !wide ? true : undefined}
        aria-label={tr({ en: "Records and more", hi: "Records aur aur bhi", mr: "नोंदी आणि अधिक" })} data-testid="sheet">
        <div className="v4-sheet-bar" onTouchStart={onTouchStart} onTouchEnd={(e) => swipe(e, "down", close)}>
          <span className="v4-grab" aria-hidden="true" />
          <nav className="v4-sheet-links" aria-label={tr({ en: "Pages", hi: "Pages", mr: "पाने" })}>
            {SHEET_LINKS.map((s) => (
              <a key={s.path} href={`#${s.path}`} className={path.startsWith(s.path) || (s.path === "/people" && path.startsWith("/house/")) ? "on" : ""}
                aria-current={path.startsWith(s.path) ? "page" : undefined} data-testid={s.testid}>{tr(s.label)}</a>
            ))}
          </nav>
          <button className="v4-link" onClick={close} data-testid="close-sheet">{tr({ en: "Close", hi: "Band karo", mr: "बंद करा" })}</button>
        </div>
        <div className="v4-sheet-body">{page}</div>
      </section>
    </div>
  );
}

/** The correction forms (classic components), opened by "Change". */
function DraftEditor({ convo, households }: { convo: Convo; households: Household[] }) {
  const p = convo.pending!;
  return (
    <div className="v4-editor">
      <h1>{tr({ en: "Change the entry", hi: "Entry badliye", mr: "नोंद बदला" })}</h1>
      {p.batch ? <BatchReview key={p.batch.id} convo={convo} />
        : p.kind === "ledger" ? <LedgerCard convo={convo} households={households} />
        : p.kind === "salary" ? <SalaryCard convo={convo} households={households} />
        : <DraftCard convo={convo} households={households} />}
    </div>
  );
}

function Menu(props: ShellProps & { onType: () => void }) {
  const { convo, mode, screen, setScreen, muted, setMute } = props;
  return (
    <div className="v4-menu">
      <h1>{tr({ en: "Menu", hi: "Menu", mr: "मेनू" })}</h1>
      <ul className="v4-menu-list">
        {SHEET_LINKS.map((s) => <li key={s.path}><a href={`#${s.path}`}>{tr(s.label)}</a></li>)}
        <li><a href="#/pod" data-testid="menu-pod">🎙️ {tr({ en: "Echo Pod (Bluetooth mic)", hi: "Echo Pod (Bluetooth mic)", mr: "Echo Pod (ब्लूटूथ माइक)" })}</a></li>
      </ul>
      <p className="v4-fine">{tr({ en: "You can also say: “records dikhao”, “overview”, “Sharma ji kholo”.", hi: "Aap bol bhi sakti hain: “records dikhao”, “overview”, “Sharma ji kholo”.", mr: "तुम्ही असंही म्हणू शकता: “नोंदी दाखवा”, “आढावा दाखवा”, “शर्मा जी उघडा”." })}</p>
      <h2>{tr({ en: "More", hi: "Aur", mr: "अधिक" })}</h2>
      <ul className="v4-menu-list small">
        <li><button className="v4-link" onClick={props.onType} data-testid="menu-type">{tr({ en: "Type instead of speaking", hi: "Bolne ki jagah likhiye", mr: "बोलण्याऐवजी लिहा" })}</button></li>
        <li><button className="v4-link" data-testid="menu-add-jobs" onClick={() => { convo.editBatch({ id: uid("job"), date: iso(new Date()), raw: "", language: convo.micLang, rows: [emptyJob()] }); window.location.hash = "#/draft"; }}>
          {tr({ en: "Add jobs by hand", hi: "Kaam haath se jodiye", mr: "कामे हाताने जोडा" })}</button></li>
        <li><button className="v4-link" onClick={() => setMute(!muted)} data-testid="menu-mute" aria-pressed={muted}>{muted ? tr({ en: "Turn voice on", hi: "Awaaz chalu karo", mr: "आवाज चालू करा" }) : tr({ en: "Turn voice off", hi: "Awaaz band karo", mr: "आवाज बंद करा" })}</button></li>
        <li><button className="v4-link" onClick={() => void props.switchMode(mode === "demo" ? "real" : "demo")} data-testid={mode === "demo" ? "menu-leave-demo" : "try-demo"}>
          {mode === "demo" ? tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत" }) : tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा" })}</button></li>
        <li>
          <label className="v4-inline-field">{tr({ en: "Screen language", hi: "Screen ki bhasha", mr: "पडद्याची भाषा" })}
            <select value={screen} onChange={(e) => setScreen(e.target.value as ScreenLang)} data-testid="screen-lang">
              {(["en", "hi", "mr"] as ScreenLang[]).map((x) => <option key={x} value={x}>{SCREEN_LANG_LABEL[x]}</option>)}
            </select>
          </label>
        </li>
        <li>
          <label className="v4-inline-field">{tr({ en: "Mic language", hi: "Mic ki bhasha", mr: "माइकची भाषा" })}
            <select value={convo.micLang} onChange={(e) => convo.chooseMicLang(e.target.value as typeof convo.micLang)}>
              <option value="hi">हिंदी</option><option value="mr">मराठी</option><option value="en">English</option>
            </select>
          </label>
        </li>
      </ul>
      <p className="v4-fine">{stripIcons(t("privacy"))}</p>
    </div>
  );
}
