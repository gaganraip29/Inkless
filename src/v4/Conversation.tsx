// The conversation on Today: listening, what she said (a bubble), the app's answer, and a new entry as a
// card with big Save / Change / Cancel buttons. The buttons are always there: a person who did not hear the
// read-back (noise, voice off, the voice failed) can still finish without speaking.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { Pending, SavedCard, useConversation } from "../useConversation";
import { receiptAudio, playReceipt } from "../lib/audit";
import type { Household, ScreenLang } from "../lib/types";
import { t, tr } from "../lib/i18n";
import { headline, jobsTable, periodLabel, rupees, shareText, tableFor, whatsappText, type Headline } from "../lib/present";
import { MoneyTable } from "../components/MoneyTable";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { stripIcons } from "../lib/shell";
import { Avatar, Icon, KindBadge, type IconName } from "./icons";
import { completeRow } from "../lib/services";
import { itemsText } from "../lib/shopItems";
import { spendWhat } from "../lib/categories";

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

interface DraftView { kind: string; what: string; who: string | null; when: string; amount: number | null; tasks: string[]; items?: string[] }

/** What a pending entry would save, in words and an icon. */
function draftView(p: Pending, households: Household[], l: ScreenLang): DraftView | null {
  const name = (id: string | null | undefined, fallback?: string | null) => {
    const h = households.find((x) => x.id === id);
    return h ? householdLabel(h, l) : fallback ?? null;
  };
  if (p.kind === "household" && p.hd) return { kind: "work", what: tr({ en: "New house", hi: "Naya ghar", mr: "नवीन घर", kn: "ಹೊಸ ಮನೆ", ta: "புது வீடு", te: "కొత్త ఇల్లు" }), who: p.hd.display_name || "?", when: tr({ en: "from this month", hi: "is mahine se", mr: "या महिन्यापासून", kn: "ಈ ತಿಂಗಳಿನಿಂದ", ta: "இந்த மாதம் முதல்", te: "ఈ నెల నుండి" }), amount: p.hd.monthly_pay || null, tasks: [] };
  if (p.kind === "ledger" && p.ledger) {
    const d = p.ledger;
    if (d.kind === "payment_in") return { kind: "in", what: tr({ en: "Money received", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" }), who: spendWhat(d) || null, when: periodLabel(d.date, l), amount: d.amount ?? null, tasks: [] };
    return { kind: d.kind === "obligation" ? "to_pay" : "paid", what: d.kind === "obligation" ? tr({ en: "Money I must pay", hi: "Mujhe dena hai", mr: "मला द्यायचे आहेत", kn: "ನಾನು ಕೊಡಬೇಕಾದ ಹಣ", ta: "நான் கொடுக்க வேண்டிய பணம்", te: "నేను ఇవ్వాల్సిన డబ్బు" }) : tr({ en: "Money I paid", hi: "Maine diye", mr: "मी दिले", kn: "ನಾನು ಕೊಟ್ಟ ಹಣ", ta: "நான் கொடுத்த பணம்", te: "నేను ఇచ్చిన డబ్బు" }), who: (d.party_id?.startsWith("spend-") && spendWhat(d)) || name(d.party_id, d.party_name), when: periodLabel(d.date, l), amount: d.amount ?? null, tasks: [] };
  }
  if (p.kind === "salary" && p.salary) return { kind: "salary", what: tr({ en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" }), who: name(p.salary.household_id), when: periodLabel(p.salary.date, l), amount: p.salary.amount, tasks: [] };
  if (p.batch) {
    const one = p.batch.rows.length === 1 ? p.batch.rows[0] : null;
    if (p.batch.credit && one) {
      // Credit book: "Ramesh · udhaar diya ₹500" (they owe her) or "Ramesh · paise mile ₹200" (paid back).
      const gave = one.charged != null || one.received == null;
      return { kind: gave ? "owed" : "in", what: gave ? tr({ en: "They owe you", hi: "Aapko lena hai", mr: "तुम्हाला घ्यायचे आहे", kn: "ನಿಮಗೆ ಬರಬೇಕು", ta: "உங்களுக்கு வர வேண்டும்", te: "మీకు రావాలి" })
        : tr({ en: "Money received", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" }),
        who: one.name || "?", when: periodLabel(p.batch.date, l), amount: one.charged ?? one.received ?? null, tasks: [], items: gave ? p.batch.items?.map((i) => itemsText([i]) + (i.amount != null ? ` · ${rupees(i.amount)}` : "")) : undefined };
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

/** Her own voice for the record (a "voice receipt"), when the app kept the recording. */
function ReceiptButton({ id }: { id: string }) {
  const [has, setHas] = useState(false);
  useEffect(() => { let on = true; void receiptAudio(id).then((b) => { if (on) setHas(!!b); }); return () => { on = false; }; }, [id]);
  if (!has) return null;
  return <button className="v4-link" onClick={() => void playReceipt(id)} data-testid="receipt"><Icon name="waveform" size={20} />{tr({ en: "Your words", hi: "Aapki awaaz", mr: "तुमचा आवाज", kn: "ನಿಮ್ಮ ಧ್ವನಿ", ta: "உங்கள் குரல்", te: "మీ గొంతు" })}</button>;
}

const SAVED_WHAT: Record<SavedCard["dir"], Record<ScreenLang, string>> = {
  in: { en: "Received", hi: "Mile", mr: "मिळाले", kn: "ಸಿಕ್ಕಿತು", ta: "கிடைத்தது", te: "వచ్చింది" },
  out: { en: "Paid", hi: "Diye", mr: "दिले", kn: "ಕೊಟ್ಟೆ", ta: "கொடுத்தேன்", te: "ఇచ్చాను" },
  they_owe: { en: "To get back", hi: "Lena hai", mr: "घ्यायचे आहेत", kn: "ಬರಬೇಕು", ta: "வர வேண்டும்", te: "రావాలి" },
  i_owe: { en: "To pay", hi: "Dena hai", mr: "द्यायचे आहे", kn: "ಕೊಡಬೇಕು", ta: "தர வேண்டும்", te: "ఇవ్వాలి" },
};

/** After a save by voice: who, the big amount (green = money to her, red = money from her), the new balance, a big UNDO. */
function SavedCardView({ card, said, convo, onClose }: { card: SavedCard; said: string; convo: Convo; onClose: () => void }) {
  const toHer = card.dir === "in" || card.dir === "they_owe";
  const b = card.balance;
  const bal = b == null ? null : b === 0
    ? tr({ en: `All square with ${card.name}`, hi: `${card.name} ka hisaab barabar`, mr: `${card.name} यांचा हिशोब बरोबर`, kn: `${card.name} ಲೆಕ್ಕ ಸರಿಯಾಯಿತು`, ta: `${card.name} கணக்கு சரியாகிவிட்டது`, te: `${card.name} లెక్క సరిపోయింది` })
    : card.balanceDir === "i_owe"
      ? tr({ en: `You now owe ${card.name} ${rupees(b)}`, hi: `Ab ${card.name} ko ${rupees(b)} dene hain`, mr: `आता ${card.name} यांना ${rupees(b)} द्यायचे आहेत`, kn: `ಈಗ ${card.name} ಅವರಿಗೆ ${rupees(b)} ಕೊಡಬೇಕು`, ta: `இப்போது ${card.name}க்கு ${rupees(b)} தர வேண்டும்`, te: `ఇప్పుడు ${card.name}కి ${rupees(b)} ఇవ్వాలి` })
      : tr({ en: `${card.name} now owes you ${rupees(b)}`, hi: `Ab ${card.name} se ${rupees(b)} lene hain`, mr: `आता ${card.name} यांच्याकडून ${rupees(b)} घ्यायचे आहेत`, kn: `ಈಗ ${card.name} ಅವರಿಂದ ${rupees(b)} ಬರಬೇಕು`, ta: `இப்போது ${card.name}இடமிருந்து ${rupees(b)} வர வேண்டும்`, te: `ఇప్పుడు ${card.name} నుండి ${rupees(b)} రావాలి` });
  return (
    <div className={`v4-saved-card ${toHer ? "is-in" : "is-out"}${card.undone ? " is-undone" : ""}`} data-testid="saved-card" data-dir={card.dir}>
      <div className="v4-saved-top">
        <Avatar name={card.name} size={56} kind="person" />
        <div className="v4-saved-who">
          <div className="v4-saved-name">{card.name}</div>
          <div className="v4-saved-what">{tr(SAVED_WHAT[card.dir])}</div>
        </div>
        {card.auto && !card.undone && <span className="v4-saved-auto" data-testid="saved-auto"><Icon name="check" size={14} />{tr({ en: "Checked", hi: "Jaanch ho gayi", mr: "तपासले", kn: "ಪರಿಶೀಲಿಸಲಾಗಿದೆ", ta: "சரிபார்க்கப்பட்டது", te: "తనిఖీ అయింది" })}</span>}
      </div>
      <p className="v4-saved-amt" data-testid="saved-amount" data-value={card.amount}>{rupees(card.amount)}</p>
      {bal && !card.undone && <p className="v4-saved-bal" data-testid="saved-balance">{bal}</p>}
      {!card.undone && <button className="v4-btn big undo-btn" onClick={() => convo.undoLast()} data-testid="undo"><Icon name="replay" size={24} />{tr({ en: "Undo", hi: "Undo (hatao)", mr: "Undo (काढा)", kn: "Undo (ತೆಗೆ)", ta: "Undo (நீக்கு)", te: "Undo (తీసేయి)" })}</button>}
      <p className="v4-saved-said">{card.undone ? tr({ en: "Undone. It is out of your totals; the history keeps a note.", hi: "Hata diya. Hisaab se nikal gaya; history mein note hai.", mr: "काढले. हिशोबातून गेले; इतिहासात नोंद आहे.", kn: "ತೆಗೆದುಹಾಕಿದೆ. ಲೆಕ್ಕದಿಂದ ಹೊರಗೆ; ಇತಿಹಾಸದಲ್ಲಿ ಗುರುತು ಇದೆ.", ta: "நீக்கப்பட்டது. கணக்கிலிருந்து எடுக்கப்பட்டது; வரலாற்றில் குறிப்பு உள்ளது.", te: "తీసేశాను. లెక్క నుండి తీసేశాను; చరిత్రలో గుర్తు ఉంది." }) : said}</p>
      <div className="v4-saved-actions">
        {card.utteranceId && <ReceiptButton id={card.utteranceId} />}
        <button className="v4-link" onClick={() => void convo.replay()} data-testid="replay"><Icon name="replay" size={20} />{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका", kn: "ಮತ್ತೆ ಕೇಳಿ", ta: "மீண்டும் கேள்", te: "మళ్ళీ విను" })}</button>
        <button className="v4-link" onClick={onClose}><Icon name="x" size={20} />{tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })}</button>
      </div>
    </div>
  );
}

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
  const saving = convo.saveState === "saving";
  const listening = convo.phase === "listening";
  const thinking = convo.phase === "thinking";
  const card = convo.savedCard;
  const showCard = !!card && !p && (lastApp?.kind === "saved" || (card.undone && lastApp?.kind === "info"));

  let body: ReactNode = null;
  if (listening) {
    body = (
      <div className="v4-card v4-listening" data-testid="listening">
        <div className="v4-bars" aria-hidden="true"><span /><span /><span /><span /><span /></div>
        <strong>{tr({ en: "Listening… speak now", hi: "Sun rahi hoon… boliye", mr: "ऐकते आहे… बोला", kn: "ಕೇಳುತ್ತಿದೆ… ಈಗ ಮಾತಾಡಿ", ta: "கேட்கிறது… இப்போது பேசுங்கள்", te: "వింటోంది… ఇప్పుడు మాట్లాడండి" })}</strong>
        {convo.interim ? <p className="v4-interim" data-testid="interim">“{convo.interim}”</p>
          : <p className="v4-fine">{tr({ en: "Tap the red button when you finish.", hi: "Bol kar laal button dabaiye.", mr: "बोलून झाल्यावर लाल बटण दाबा.", kn: "ಮುಗಿದ ಮೇಲೆ ಕೆಂಪು ಬಟನ್ ಒತ್ತಿ.", ta: "முடிந்ததும் சிவப்புப் பட்டனைத் தொடுங்கள்.", te: "అయిపోయాక ఎరుపు బటన్ నొక్కండి." })}</p>}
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
        <div className="v4-entry-card" data-testid="draft" aria-label={stripIcons(t("checkEntry"))}>
          <div className="v4-entry-top">
            <KindBadge kind={dv.kind} size={56} />
            <div>
              <div className="v4-entry-what">{dv.what}</div>
              <div className="v4-entry-who">{[dv.who, dv.when].filter(Boolean).join(" · ")}</div>
            </div>
          </div>
          {dv.amount != null && <p className="v4-entry-amt" data-testid="figure" data-value={dv.amount}>{rupees(dv.amount)}</p>}
          {!!dv.items?.length && <div className="v4-entry-tasks" data-testid="draft-items">{dv.items.map((x, n) => <span key={n} className="v4-pill brand">{x}</span>)}</div>}
          {dv.tasks.length > 0 && <div className="v4-entry-tasks">{dv.tasks.map((tk) => <span key={tk} className="v4-pill brand">{taskLabelUi(tk, l)}</span>)}</div>}
          {p.batch && !p.batch.credit && <MoneyTable testid="draft-jobs" model={jobsTable(p.batch.rows.map((r, i) => ({ ...r, id: `${p.batch!.id}-${i}`, date: p.batch!.date, raw: "" })), l, tr({ en: "Jobs to save", hi: "Save hone wale kaam", mr: "जतन होणारी कामे", kn: "ಉಳಿಸಬೇಕಾದ ಕೆಲಸಗಳು", ta: "சேமிக்க வேண்டிய வேலைகள்", te: "సేవ్ చేయాల్సిన పనులు" }))} />}
          {lastApp && <p className="v4-entry-ask">{turnText(lastApp)}</p>}
          <div className="v4-entry-actions">
            {p.readBack && (!p.batch || p.batch.rows.every(completeRow))
              ? <button className="v4-btn yes big yes-btn" disabled={saving} onClick={() => void convo.confirmPending()} data-testid="save-draft"><Icon name="check" />{tr({ en: "Yes, save", hi: "Haan, save karo", mr: "हो, जतन करा", kn: "ಹೌದು, ಉಳಿಸಿ", ta: "ஆமா, சேமி", te: "అవును, సేవ్ చేయి" })}</button>
              : null}
            <a className="v4-btn" href="#/draft" data-testid="change-draft"><Icon name="edit" size={20} />{tr({ en: "Change", hi: "Badlo", mr: "बदला", kn: "ಬದಲಿಸಿ", ta: "மாற்று", te: "మార్చు" })}</a>
            <button className="v4-btn danger" onClick={() => void convo.cancelPending()} data-testid="cancel-draft"><Icon name="x" size={20} />{tr({ en: "Cancel", hi: "Chhodo", mr: "रद्द करा", kn: "ರದ್ದು ಮಾಡಿ", ta: "ரத்து செய்", te: "రద్దు చేయి" })}</button>
          </div>
        </div>
      ) : !listening && answer && ah ? (
        <div className="v4-answer-card" data-testid="answer">
          <div data-testid="headline">
            <BigFigure h={ah} k={`${lastApp!.id}`} />
            <p className="v4-what"><span className={`v4-dir dir-${ah.dir}`}>{ah.what}</span>{ah.who ? ` · ${ah.who}` : ""} · {ah.when}</p>
          </div>
          <p className="v4-sentence">{turnText(lastApp!)}</p>
          <MoneyTable model={tableFor(answer, l)} hideCaption />
          {answer.excluded && <p className="v4-fine">{answer.excluded[l]}</p>}
          <div className="v4-bubble-actions">
            <button className="v4-link" onClick={() => void convo.replay()} data-testid="replay"><Icon name="replay" size={20} />{tr({ en: "Hear again", hi: "Phir suniye", mr: "पुन्हा ऐका", kn: "ಮತ್ತೆ ಕೇಳಿ", ta: "மீண்டும் கேள்", te: "మళ్ళీ విను" })}</button>
            {answer.amount != null && <button className="v4-link" onClick={() => void shareText(whatsappText(ah, tableFor(answer, l)))} data-testid="share-answer"><Icon name="share" size={20} />{tr({ en: "Share", hi: "Bhejo", mr: "पाठवा", kn: "ಕಳುಹಿಸಿ", ta: "பகிர்", te: "పంపు" })}</button>}
            <button className="v4-link" onClick={onClose}><Icon name="x" size={20} />{tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })}</button>
          </div>
        </div>
      ) : !listening && showCard && card && lastApp ? (
        <SavedCardView card={card} said={turnText(lastApp)} convo={convo} onClose={onClose} />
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
            {convo.choices.filter((c) => !c.hidden).map((c, i) => (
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
