// The conversation on Today: listening, what she said (a bubble), the app's answer, and a new entry as a
// card with big Save / Change / Cancel buttons. The buttons are always there: a person who did not hear the
// read-back (noise, voice off, the voice failed) can still finish without speaking.
import { useEffect, useRef, useState, type ReactNode } from "react";
import { pendingDate, type Pending, type useConversation } from "../useConversation";
import { fmtTime, hm } from "../lib/when";
import { iso } from "../lib/dates";
import type { Household, ScreenLang } from "../lib/types";
import { t, tr } from "../lib/i18n";
import { headline, jobsTable, periodLabel, rupees, tableFor, whatsappText, type Headline } from "../lib/present";
import { MoneyTable } from "../components/MoneyTable";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { stripIcons } from "../lib/shell";
import { Icon, KindBadge, type IconName } from "./icons";
import { previewMessage } from "./SharePreview";
import { completeRow, type PaybackView } from "../lib/services";
import { whenLabel } from "../lib/when";
import { itemsLine } from "../lib/items";

/** A payment back on the draft card: what he owed, what is left after, and the udhaar entries it pays. */
function PaybackBox({ v, l }: { v: PaybackView; l: ScreenLang }) {
  if (v.none) return <p className="v4-payback none" data-testid="payback">{tr({ en: "Owes nothing right now", hi: "Abhi kuch baaki nahi", mr: "आत्ता काही बाकी नाही", kn: "ಈಗ ಏನೂ ಬಾಕಿ ಇಲ್ಲ", ta: "இப்போது எதுவும் பாக்கி இல்லை", te: "ఇప్పుడు ఏమీ బాకీ లేదు" })}</p>;
  const was = tr({ en: "Owed", hi: "Baaki tha", mr: "बाकी होते", kn: "ಬಾಕಿ ಇತ್ತು", ta: "பாக்கி இருந்தது", te: "బాకీ ఉంది" });
  if (v.choose) return (
    <div className="v4-payback" data-testid="payback">
      <p className="v4-payback-sum"><span>{was}</span> <strong>{rupees(v.before)}</strong></p>
      <p className="v4-fine">{tr({ en: "Which credit is this money for?", hi: "Ye paise kis udhaar ke liye?", mr: "हे पैसे कोणत्या उधारीसाठी?", kn: "ಈ ಹಣ ಯಾವ ಸಾಲಕ್ಕೆ?", ta: "இந்தப் பணம் எந்தக் கடனுக்கு?", te: "ఈ డబ్బు ఏ అప్పుకు?" })}</p>
    </div>
  );
  const now = tr({ en: "Left after", hi: "Ab baaki", mr: "आता बाकी", kn: "ಈಗ ಬಾಕಿ", ta: "இனி பாக்கி", te: "ఇక బాకీ" });
  return (
    <div className="v4-payback" data-testid="payback">
      <p className="v4-payback-sum" data-testid="payback-sum"><span>{was}</span> <strong>{rupees(v.before)}</strong> <span aria-hidden="true">→</span> <span>{now}</span> <strong className={v.after ? "" : "zero"}>{rupees(v.after)}</strong></p>
      {v.said != null && <p className="v4-payback-warn" data-testid="payback-over">{tr({ en: `You said ${rupees(v.said)}; he owed only ${rupees(v.before)}.`, hi: `Aapne ${rupees(v.said)} bola; baaki sirf ${rupees(v.before)} tha.`, mr: `तुम्ही ${rupees(v.said)} सांगितले; बाकी फक्त ${rupees(v.before)} होते.`, kn: `ನೀವು ${rupees(v.said)} ಅಂದಿರಿ; ಬಾಕಿ ${rupees(v.before)} ಮಾತ್ರ ಇತ್ತು.`, ta: `நீங்கள் ${rupees(v.said)} சொன்னீர்கள்; பாக்கி ${rupees(v.before)} மட்டுமே.`, te: `మీరు ${rupees(v.said)} అన్నారు; బాకీ ${rupees(v.before)} మాత్రమే.` })}</p>}
      {v.cleared.length > 0 && (
        <ul className="v4-payback-list" data-testid="payback-list">
          {v.cleared.map((c) => (
            <li key={c.id}>
              <span className="v4-payback-when">{whenLabel(c.date, c.time ?? null, l)}</span>
              <span className="v4-payback-what">{c.items?.length ? itemsLine(c.items) : tr({ en: "Credit", hi: "Udhaar", mr: "उधार", kn: "ಸಾಲ", ta: "கடன்", te: "అప్పు" })}</span>
              <span className="v4-payback-amt">{c.use >= c.left ? <><Icon name="check" size={16} />{rupees(c.left)}</> : `${rupees(c.use)} / ${rupees(c.left)}`}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

type Convo = ReturnType<typeof useConversation>;

const reducedMotion = () => typeof matchMedia !== "undefined" && matchMedia("(prefers-reduced-motion: reduce)").matches;

/** The headline figure counts up once, the first time an answer appears. */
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

interface DraftView { kind: string; what: string; who: string | null; when: string; amount: number | null; tasks: string[] }

/** What a pending entry would save, in words and an icon. */
function draftView(p: Pending, households: Household[], l: ScreenLang): DraftView | null {
  const name = (id: string | null | undefined, fallback?: string | null) => {
    const h = households.find((x) => x.id === id);
    return h ? householdLabel(h, l) : fallback ?? null;
  };
  if (p.kind === "household" && p.hd) return { kind: "work", what: tr({ en: "New house", hi: "Naya ghar", mr: "नवीन घर", kn: "ಹೊಸ ಮನೆ", ta: "புது வீடு", te: "కొత్త ఇల్లు" }), who: p.hd.display_name || "?", when: tr({ en: "from this month", hi: "is mahine se", mr: "या महिन्यापासून", kn: "ಈ ತಿಂಗಳಿನಿಂದ", ta: "இந்த மாதம் முதல்", te: "ఈ నెల నుండి" }), amount: p.hd.monthly_pay || null, tasks: [] };
  if (p.kind === "ledger" && p.ledger) {
    const d = p.ledger;
    return { kind: d.kind === "obligation" ? "to_pay" : "paid", what: d.kind === "obligation" ? tr({ en: "Money I must pay", hi: "Mujhe dena hai", mr: "मला द्यायचे आहेत", kn: "ನಾನು ಕೊಡಬೇಕಾದ ಹಣ", ta: "நான் கொடுக்க வேண்டிய பணம்", te: "నేను ఇవ్వాల్సిన డబ్బు" }) : tr({ en: "Money I paid", hi: "Maine diye", mr: "मी दिले", kn: "ನಾನು ಕೊಟ್ಟ ಹಣ", ta: "நான் கொடுத்த பணம்", te: "నేను ఇచ్చిన డబ్బు" }), who: name(d.party_id, d.party_name), when: periodLabel(d.date, l), amount: d.amount ?? null, tasks: [] };
  }
  if (p.kind === "salary" && p.salary) return { kind: "salary", what: tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" }), who: name(p.salary.household_id), when: periodLabel(p.salary.date, l), amount: p.salary.amount, tasks: [] };
  if (p.batch) {
    const one = p.batch.rows.length === 1 ? p.batch.rows[0] : null;
    if (p.batch.credit && one) {
      // Credit book: "Ramesh · udhaar diya ₹500" (they owe her) or "Ramesh · paise mile ₹200" (paid back).
      const gave = one.charged != null || one.received == null;
      return { kind: gave ? "owed" : "in", what: gave ? tr({ en: "Credit given (they owe you)", hi: "Udhaar diya (lena baaki)", mr: "उधार दिले (घेणे बाकी)", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು (ಬರಬೇಕು)", ta: "கடன் கொடுத்தது (வர வேண்டும்)", te: "అప్పు ఇచ్చింది (రావాలి)" })
        : tr({ en: "Money received", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" }),
        who: one.name || "?", when: periodLabel(p.batch.date, l), amount: one.charged ?? one.received ?? null, tasks: [] };
    }
    const rec = p.batch.rows.reduce((a, r) => a + (r.received ?? 0), 0);
    return { kind: "job", what: tr({ en: "Jobs", hi: "Kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" }), who: null, when: periodLabel(p.batch.date, l), amount: rec || null, tasks: [] };
  }
  if (p.draft) {
    const d = p.draft;
    const what = d.type === "work" ? tr({ en: "Work done", hi: "Kaam hua", mr: "काम झाले", kn: "ಕೆಲಸ ಆಯ್ತು", ta: "வேலை முடிந்தது", te: "పని అయింది" })
      : d.type === "leave" ? tr({ en: "Leave (day off)", hi: "Chhutti", mr: "सुट्टी", kn: "ರಜೆ (ಬಿಡುವಿನ ದಿನ)", ta: "லீவு (விடுமுறை நாள்)", te: "సెలవు (రాని రోజు)" })
        : d.type === "advance" ? tr({ en: "Advance taken", hi: "Advance liya", mr: "उचल घेतली", kn: "ಅಡ್ವಾನ್ಸ್ ತೆಗೆದುಕೊಂಡೆ", ta: "அட்வான்ஸ் வாங்கினேன்", te: "అడ్వాన్స్ తీసుకున్నాను" })
          : d.type === "extra" ? tr({ en: "Extra money", hi: "Extra paise", mr: "जास्तीचे पैसे", kn: "ಹೆಚ್ಚುವರಿ ಹಣ", ta: "கூடுதல் பணம்", te: "అదనపు డబ్బు" })
            : tr({ en: "New entry", hi: "Nayi entry", mr: "नवीन नोंद", kn: "ಹೊಸ ನಮೂದು", ta: "புதிய பதிவு", te: "కొత్త నమోదు" });
    return { kind: d.type ?? "none", what, who: name(d.household_id, d.household_guess), when: periodLabel(d.date, l), amount: d.type === "advance" || d.type === "extra" ? d.amount ?? null : null, tasks: d.type === "work" || d.type === "extra" ? d.tasks ?? [] : [] };
  }
  return null;
}

/** The amount in the colour of its direction: money to get (amber), came in (green), went out (red). */
const AMT_TONE: Record<string, string> = { owed: "owed", to_pay: "owed", in: "in", salary: "in", advance: "in", extra: "in", paid: "out", job: "in" };

/** Which fields of the same draft changed since the last read-back ("nahi, 50" → the amount). Cleared for a new draft. */
function useChanged(p: Pending | null, dv: DraftView | null, items: { name: string; qty: number | null }[]): Set<string> {
  const id = p ? p.draft?.id ?? p.batch?.id ?? p.ledger?.id ?? p.salary?.id ?? null : null;
  const snap = dv ? { what: dv.what, who: dv.who ?? "", when: dv.when, amount: String(dv.amount ?? ""), items: items.map((x) => `${x.qty ?? ""}×${x.name}`).join("|") } : null;
  const prev = useRef<{ id: string | null; snap: typeof snap; changed: Set<string> }>({ id: null, snap: null, changed: new Set() });
  const cur = prev.current;
  if (!snap || id !== cur.id) prev.current = { id, snap, changed: new Set() };
  else if (cur.snap) {
    const diff = (Object.keys(snap) as (keyof NonNullable<typeof snap>)[]).filter((k) => snap[k] !== cur.snap![k] && cur.snap![k] !== ""); // a blank filled in is an answer, not a change
    if (diff.length) prev.current = { id, snap, changed: new Set(diff) };
  }
  return prev.current.changed;
}

/** What the "Tell me more" button says for her: the same words the voice understands (DETAIL_WORDS). */
const MORE_WORDS: Record<ScreenLang, string> = { en: "tell me more", hi: "aur batao", mr: "आणखी सांगा", kn: "ಇನ್ನಷ್ಟು ಹೇಳಿ", ta: "இன்னும் சொல்லுங்க", te: "ఇంకా చెప్పండి" };

const REPLY_ICON: Record<string, IconName> = { saved: "check", error: "info", question: "speaker", answer: "speaker", info: "speaker" };

export function Conversation({ convo, households, l, onClose, typing, setTyping }: {
  convo: Convo; households: Household[]; l: ScreenLang; onClose: () => void; typing: boolean; setTyping: (v: boolean) => void;
}) {
  const p = convo.pending;
  const [text, setText] = useState("");
  const typeRef = useRef<HTMLInputElement>(null);
  useEffect(() => { if (typing) setTimeout(() => typeRef.current?.focus(), 30); }, [typing]);
  const send = () => { if (!text.trim()) return; convo.submitText(text); setText(""); setTyping(false); };

  const lastApp = [...convo.turns].reverse().find((x) => x.who === "app");
  const lastMe = [...convo.turns].reverse().find((x) => x.who === "me");
  const turnText = (x: NonNullable<typeof lastApp>) => stripIcons(x.byLang ? x.byLang[l] : x.text);
  const insight = convo.insight;
  const answer = !p && lastApp?.kind === "answer" && insight ? insight : null;
  const ah = answer ? headline(answer, l) : null;
  const dv = p ? draftView(p, households, l) : null;
  const items = p ? (p.batch?.rows.length === 1 ? p.batch.rows[0].items : p.ledger?.items) ?? [] : [];
  const changed = useChanged(p, dv, items);
  const ready = !!p?.readBack && (!p.batch || p.batch.rows.every(completeRow));
  // The time it will be saved with: the one she said, or now for today.
  const pDay = p ? pendingDate(p) : null;
  const pTime = p?.time ?? (pDay && pDay === iso(new Date()) ? hm(new Date()) : null);
  const saving = convo.saveState === "saving";
  const listening = convo.phase === "listening";
  const thinking = convo.phase === "thinking";

  let body: ReactNode = null;
  if (listening) {
    body = (
      <div className="v4-card v4-listening" data-testid="listening">
        <div className="v4-bars" aria-hidden="true"><span /><span /><span /><span /><span /><span /><span /><span /><span /></div>
        <strong>{tr({ en: "Listening… speak now", hi: "Sun rahi hoon… boliye", mr: "ऐकते आहे… बोला", kn: "ಕೇಳುತ್ತಿದೆ… ಈಗ ಮಾತಾಡಿ", ta: "கேட்கிறது… இப்போது பேசுங்கள்", te: "వింటోంది… ఇప్పుడు మాట్లాడండి" })}</strong>
        {convo.interim ? <p className="v4-interim" data-testid="interim">“{convo.interim}”</p>
          : <p className="v4-fine">{tr({ en: "Tap the mic again when you finish.", hi: "Bol kar mic phir se dabaiye.", mr: "बोलून झाल्यावर माइक पुन्हा दाबा.", kn: "ಮುಗಿದ ಮೇಲೆ ಮೈಕ್ ಮತ್ತೆ ಒತ್ತಿ.", ta: "முடிந்ததும் மைக்கை மீண்டும் தொடுங்கள்.", te: "అయిపోయాక మైక్ మళ్ళీ నొక్కండి." })}</p>}
      </div>
    );
  }

  return (
    <section className="v4-convo" aria-live="polite" data-testid="last-reply">
      {typing && (
        <form className="v4-type" onSubmit={(e) => { e.preventDefault(); send(); }}>
          <label className="sr-only" htmlFor="v4-type-input">{stripIcons(t("typeInstead"))}</label>
          <Icon name="keyboard" />
          <input id="v4-type-input" ref={typeRef} value={text} onChange={(e) => setText(e.target.value)} placeholder={tr({ en: "Type here, e.g. Sharma ji work done", hi: "Yahan likhiye, jaise Sharma ji kaam hua", mr: "इथे लिहा, उदा. शर्मा काकू काम झाले", kn: "ಇಲ್ಲಿ ಟೈಪ್ ಮಾಡಿ, ಉದಾ. ಶರ್ಮಾ ಮನೆ ಕೆಲಸ ಆಯ್ತು", ta: "இங்கே டைப் செய்யுங்கள், எ.கா. சர்மா வீட்டில் வேலை முடிந்தது", te: "ఇక్కడ టైప్ చేయండి, ఉదా. శర్మ ఇంట్లో పని అయింది" })} data-testid="type-input" autoComplete="off" enterKeyHint="send" />
          <button className="v4-text-btn primary" type="submit" disabled={!text.trim()}>{tr({ en: "Send", hi: "Bhejo", mr: "पाठवा", kn: "ಕಳುಹಿಸಿ", ta: "அனுப்பு", te: "పంపు" })}</button>
          <button className="v4-link" type="button" aria-label={tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })} onClick={() => setTyping(false)}><Icon name="x" /></button>
        </form>
      )}
      {lastMe && !listening && <p className="v4-bubble me">{lastMe.text}</p>}
      {body}
      {thinking && !p && <div className="v4-bubble app" data-testid="thinking"><Icon name="waveform" /><span>{tr({ en: "Understanding…", hi: "Samajh rahi hoon…", mr: "समजून घेते…", kn: "ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುತ್ತಿದೆ…", ta: "புரிந்துகொள்கிறது…", te: "అర్థం చేసుకుంటోంది…" })}</span></div>}

      {!listening && p && dv ? (
        <>
        <p className="v4-understood"><Icon name="speaker" size={18} />{tr({ en: "Did I get it right?", hi: "Sahi samjha?", mr: "बरोबर समजले का?", kn: "ಸರಿಯಾಗಿ ಅರ್ಥವಾಯ್ತಾ?", ta: "சரியாகப் புரிந்ததா?", te: "సరిగ్గా అర్థమైందా?" })}</p>
        <div className="v4-entry-card" data-testid="draft" aria-label={stripIcons(t("checkEntry"))}>
          <div className="v4-entry-top">
            <KindBadge kind={dv.kind} size={56} />
            <div>
              <div className={`v4-entry-what${changed.has("what") ? " is-changed" : ""}`}>{dv.what}</div>
              <div className={`v4-entry-who${changed.has("who") || changed.has("when") ? " is-changed" : ""}`} data-testid="draft-when">{[dv.who, dv.when + (pTime && pDay ? `, ${fmtTime(pTime)}` : "")].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          {dv.amount != null && (
            <p className={`v4-entry-amt amt ${AMT_TONE[dv.kind] ?? ""}${changed.has("amount") ? " is-changed" : ""}`} data-testid="figure" data-value={dv.amount}>
              {rupees(dv.amount)}
              {changed.has("amount") && <span className="v4-changed-tag" data-testid="changed-tag">{tr({ en: "Changed", hi: "Badla", mr: "बदलले", kn: "ಬದಲಾಯಿತು", ta: "மாற்றப்பட்டது", te: "మారింది" })}</span>}
            </p>
          )}
          {items.length > 0 && <p className={`v4-entry-items${changed.has("items") ? " is-changed" : ""}`} data-testid="draft-items"><Icon name="list" size={18} />{itemsLine(items)}</p>}
          {dv.tasks.length > 0 && <div className="v4-entry-tasks">{dv.tasks.map((tk) => <span key={tk} className="v4-pill brand">{taskLabelUi(tk, l)}</span>)}</div>}
          {p.batch?.payback && <PaybackBox v={p.batch.payback} l={l} />}
          {p.batch && !p.batch.credit && <MoneyTable testid="draft-jobs" model={jobsTable(p.batch.rows.map((r, i) => ({ ...r, id: `${p.batch!.id}-${i}`, date: p.batch!.date, raw: "" })), l, tr({ en: "Jobs to save", hi: "Save hone wale kaam", mr: "जतन होणारी कामे", kn: "ಉಳಿಸಬೇಕಾದ ಕೆಲಸಗಳು", ta: "சேமிக்க வேண்டிய வேலைகள்", te: "సేవ్ చేయాల్సిన పనులు" }))} />}
          {lastApp && (
            <div className="v4-entry-ask">
              <p>{turnText(lastApp)}</p>
              <button className="v4-link" onClick={() => void convo.replay()} data-testid="draft-replay"><Icon name="replay" size={20} />{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका", kn: "ಮತ್ತೆ ಕೇಳಿ", ta: "மீண்டும் கேள்", te: "మళ్ళీ వినండి" })}</button>
            </div>
          )}
          {!ready && <p className="v4-fine" id="save-wait" data-testid="save-wait">{tr({ en: "Answer the question above first; then you can save.", hi: "Pehle upar ke sawaal ka jawaab dijiye, phir save hoga.", mr: "आधी वरच्या प्रश्नाचे उत्तर द्या, मग जतन होईल.", kn: "ಮೊದಲು ಮೇಲಿನ ಪ್ರಶ್ನೆಗೆ ಉತ್ತರಿಸಿ, ನಂತರ ಉಳಿಸಬಹುದು.", ta: "முதலில் மேலே உள்ள கேள்விக்குப் பதில் சொல்லுங்கள், பிறகு சேமிக்கலாம்.", te: "ముందు పై ప్రశ్నకు జవాబు ఇవ్వండి, తర్వాత సేవ్ అవుతుంది." })}</p>}
          <div className="v4-entry-actions">
            {/* Yes, Change and Cancel are always on the card (blueprint Screen 08). Yes waits until the entry is complete. */}
            <button className="v4-btn yes big yes-btn" disabled={saving || !ready} aria-describedby={ready ? undefined : "save-wait"} onClick={() => void convo.confirmPending()} data-testid="save-draft"><Icon name="check" />{tr({ en: "Yes, save", hi: "Haan, save karo", mr: "हो, जतन करा", kn: "ಹೌದು, ಉಳಿಸಿ", ta: "ஆமா, சேமி", te: "అవును, సేవ్ చేయి" })}</button>
            <a className="v4-btn" href="#/draft" data-testid="change-draft"><Icon name="edit" size={20} />{tr({ en: "Change", hi: "Badlo", mr: "बदला", kn: "ಬದಲಿಸಿ", ta: "மாற்று", te: "మార్చు" })}</a>
            <button className="v4-btn danger" onClick={() => void convo.cancelPending()} data-testid="cancel-draft"><Icon name="x" size={20} />{tr({ en: "Cancel", hi: "Chhodo", mr: "रद्द करा", kn: "ರದ್ದು ಮಾಡಿ", ta: "ரத்து செய்", te: "రద్దు చేయి" })}</button>
          </div>
        </div>
        <p className="v4-fine v4-draft-state" data-testid="draft-state"><Icon name="clock" size={16} />{tr({ en: "Not saved yet: waiting for your yes.", hi: "Abhi save nahi hua: aapki haan ka intezaar.", mr: "अजून जतन नाही: तुमच्या होकाराची वाट.", kn: "ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ: ನಿಮ್ಮ ಹೌದು ಬೇಕು.", ta: "இன்னும் சேமிக்கவில்லை: உங்கள் ஆமா வேண்டும்.", te: "ఇంకా సేవ్ కాలేదు: మీ అవును కోసం." })}</p>
        </>
      ) : !listening && answer && ah ? (
        <div className="v4-answer-card" data-testid="answer">
          {/* Blueprint Screen 11: who, then one big figure, then what it means. */}
          <div data-testid="headline">
            {ah.who && <p className="v4-answer-who" data-testid="answer-who">{ah.who}</p>}
            <BigFigure h={ah} k={`${lastApp!.id}`} />
            <p className="v4-what"><span className={`v4-dir dir-${ah.dir}`}>{ah.what}</span> · {ah.when}</p>
          </div>
          <p className="v4-sentence">{turnText(lastApp!)}</p>
          <MoneyTable model={tableFor(answer, l)} hideCaption />
          {answer.excluded && <p className="v4-fine">{answer.excluded[l]}</p>}
          <div className="v4-bubble-actions">
            <button className="v4-link" onClick={() => void convo.replay()} data-testid="replay"><Icon name="replay" size={20} />{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका", kn: "ಮತ್ತೆ ಕೇಳಿ", ta: "மீண்டும் கேள்", te: "మళ్ళీ విను" })}</button>
            {answer.rows.length > 0 && <button className="v4-link" onClick={() => convo.submitText(MORE_WORDS[l])} data-testid="more-detail"><Icon name="list" size={20} />{tr({ en: "Tell me more", hi: "Aur batao", mr: "आणखी सांगा", kn: "ಇನ್ನಷ್ಟು ಹೇಳಿ", ta: "இன்னும் சொல்லுங்க", te: "ఇంకా చెప్పండి" })}</button>}
            {answer.amount != null && <button className="v4-link" onClick={() => { const text = whatsappText(ah, tableFor(answer, l)); onClose(); previewMessage(text, ah.who ?? ah.what); }} data-testid="share-answer"><Icon name="share" size={20} />{tr({ en: "Share", hi: "Bhejo", mr: "पाठवा", kn: "ಕಳುಹಿಸಿ", ta: "பகிர்", te: "పంపు" })}</button>}
            <button className="v4-link" onClick={onClose}><Icon name="x" size={20} />{tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })}</button>
          </div>
        </div>
      ) : !listening && lastApp ? (
        <>
          <div className={`v4-bubble app kind-${lastApp.kind ?? "info"}`} data-testid="reply">
            <Icon name={REPLY_ICON[lastApp.kind ?? "info"] ?? "speaker"} />
            <span>{turnText(lastApp)}</span>
          </div>
          <div className="v4-bubble-actions">
            <button className="v4-link" onClick={() => void convo.replay()} data-testid="replay"><Icon name="replay" size={20} />{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका", kn: "ಮತ್ತೆ ಕೇಳಿ", ta: "மீண்டும் கேள்", te: "మళ్ళీ విను" })}</button>
            {!convo.choices.length && <button className="v4-link" onClick={onClose}><Icon name="x" size={20} />{tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })}</button>}
          </div>
        </>
      ) : null}

      {convo.choices.length > 0 && (
        <div className="v4-choices" aria-label={tr({ en: "Choose one", hi: "Ek chuniye", mr: "एक निवडा", kn: "ಒಂದನ್ನು ಆರಿಸಿ", ta: "ஒன்றைத் தேர்ந்தெடுங்கள்", te: "ఒకటి ఎంచుకోండి" })}>
          <p className="v4-label">{tr({ en: "Tap one, or say its number", hi: "Ek dabaiye, ya number boliye", mr: "एक दाबा, किंवा नंबर सांगा", kn: "ಒಂದನ್ನು ಒತ್ತಿ, ಅಥವಾ ಅದರ ಸಂಖ್ಯೆ ಹೇಳಿ", ta: "ஒன்றைத் தொடுங்கள், அல்லது அதன் எண்ணைச் சொல்லுங்கள்", te: "ఒకటి నొక్కండి, లేదా దాని సంఖ్య చెప్పండి" })}</p>
          <ol data-testid="choices">
            {convo.choices.map((c, i) => (
              <li key={c.label}><button className="v4-choice" onClick={() => convo.submitText(c.label)}><span className="v4-n">{i + 1}</span>{c.label}</button></li>
            ))}
          </ol>
        </div>
      )}
      {convo.session && (
        <p className="v4-session" role="status" data-testid="session-pill">
          <span>{tr({ en: "Hands-free on. Say “bas” to stop.", hi: "Hands-free chalu. Rokne ke liye “bas” boliye.", mr: "हँड्स-फ्री चालू. थांबवायला “बस” म्हणा.", kn: "ಕೈ ಬಳಸದೆ ಮಾತು ಆನ್. ನಿಲ್ಲಿಸಲು “ಸಾಕು” ಎನ್ನಿ.", ta: "கை இல்லாமல் பேசும் முறை ஆன். நிறுத்த “போதும்” என்று சொல்லுங்கள்.", te: "చేతులు లేకుండా మాట్లాడడం ఆన్. ఆపడానికి “చాలు” అనండి." })}</span>
          <button className="v4-text-btn" onClick={convo.endSession} data-testid="end-session">{tr({ en: "Stop", hi: "Roko", mr: "थांबवा", kn: "ನಿಲ್ಲಿಸಿ", ta: "நிறுத்து", te: "ఆపు" })}</button>
        </p>
      )}
    </section>
  );
}
