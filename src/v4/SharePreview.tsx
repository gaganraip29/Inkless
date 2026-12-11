// Blueprint Screen 21: the WhatsApp message, shown exactly as it will go, before WhatsApp opens. Who it is for, in
// which language, for which month; then one tap opens WhatsApp with it typed in. Only her own tap on Send inside
// WhatsApp sends it, so this page never says "sent".
import { useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { EmployerLang, Household, ScreenLang, Worker } from "../lib/types";
import { computePayday } from "../lib/payday";
import { monthKey, monthLabel, monthLabelUi } from "../lib/dates";
import { employerSummary } from "../lib/phrases";
import { getUi, t, tr } from "../lib/i18n";
import { LANG_NAME_NATIVE, SCREEN_LANGS } from "../lib/langs";
import { householdMonthEntries, householdMonthPayments, setHouseholdLang, setHouseholdWa } from "../lib/db";
import { sendOnWhatsApp, showNumber } from "../lib/whatsapp";
import { APP_URL } from "../components/HouseholdPage";
import { feeReminder, WaNumberForm } from "./HousePage";
import { Avatar, Icon } from "./icons";

type Tr = Record<ScreenLang, string>;

// An answer from the conversation ("Bhejo" under it) waits here while the preview page opens.
let pendingAnswer: { text: string; title: string } | null = null;
/** Opens the preview for a message that is not one person's monthly summary (an answer she asked for). */
export function previewMessage(text: string, title: string): void {
  pendingAnswer = { text, title };
  window.location.hash = "#/send/answer";
}

/** The month summary (or fee reminder) for one house, tenant or student: the one text the preview shows and sends. */
export function houseMessage(worker: Worker, h: Household, p: ReturnType<typeof computePayday>, lang: EmployerLang, collect: boolean): string {
  return collect
    ? feeReminder(h.display_name, worker.name ?? "", monthLabel(p.month, lang), p.agreed, p.got, p.balance, lang)
    : employerSummary(worker, h, p, lang, APP_URL);
}

const W = {
  title: { en: "Check before sending", hi: "Bhejne se pehle dekh lo", mr: "पाठवण्याआधी पाहा", kn: "ಕಳುಹಿಸುವ ಮೊದಲು ನೋಡಿ", ta: "அனுப்பும் முன் பாருங்கள்", te: "పంపే ముందు చూడండి" },
  to: { en: "To", hi: "Kisko", mr: "कोणाला", kn: "ಯಾರಿಗೆ", ta: "யாருக்கு", te: "ఎవరికి" },
  noNumber: { en: "No WhatsApp number yet", hi: "WhatsApp number abhi nahi", mr: "WhatsApp नंबर अजून नाही", kn: "WhatsApp ನಂಬರ್ ಇನ್ನೂ ಇಲ್ಲ", ta: "WhatsApp எண் இன்னும் இல்லை", te: "WhatsApp నంబర్ ఇంకా లేదు" },
  addNumber: { en: "Add number", hi: "Number jodo", mr: "नंबर जोडा", kn: "ನಂಬರ್ ಸೇರಿಸಿ", ta: "எண் சேர்", te: "నంబర్ చేర్చు" },
  change: { en: "Change", hi: "Badlo", mr: "बदला", kn: "ಬದಲಿಸಿ", ta: "மாற்று", te: "మార్చు" },
  lang: { en: "Message language", hi: "Sandesh ki bhasha", mr: "संदेशाची भाषा", kn: "ಸಂದೇಶದ ಭಾಷೆ", ta: "செய்தியின் மொழி", te: "సందేశం భాష" },
  langNote: { en: "Their language can be different from yours.", hi: "Unki bhasha aapki bhasha se alag ho sakti hai.", mr: "त्यांची भाषा तुमच्या भाषेपेक्षा वेगळी असू शकते.", kn: "ಅವರ ಭಾಷೆ ನಿಮ್ಮದಕ್ಕಿಂತ ಬೇರೆ ಇರಬಹುದು.", ta: "அவர்களின் மொழி உங்களுடையதிலிருந்து வேறாக இருக்கலாம்.", te: "వారి భాష మీ భాష కంటే వేరుగా ఉండవచ్చు." },
  month: { en: "Month", hi: "Mahina", mr: "महिना", kn: "ತಿಂಗಳು", ta: "மாதம்", te: "నెల" },
  message: { en: "The message", hi: "Sandesh", mr: "संदेश", kn: "ಸಂದೇಶ", ta: "செய்தி", te: "సందేశం" },
  exact: { en: "This is exactly what will go, word for word.", hi: "Yahi sandesh jaayega, shabd-shabd waisa hi.", mr: "हाच संदेश जाईल, शब्दशः तसाच.", kn: "ಇದೇ ಸಂದೇಶ ಹೋಗುತ್ತದೆ, ಪದಕ್ಕೆ ಪದ.", ta: "இதே செய்தி அப்படியே போகும்.", te: "ఇదే సందేశం, మాటకు మాట అలాగే వెళ్తుంది." },
  open: { en: "Open WhatsApp", hi: "WhatsApp kholo", mr: "WhatsApp उघडा", kn: "WhatsApp ತೆರೆಯಿರಿ", ta: "WhatsApp திற", te: "WhatsApp తెరువు" },
  howTo: { en: "WhatsApp opens with the message typed in. It goes only when you tap Send there.", hi: "WhatsApp mein sandesh likha hua khulega. Wahan Send dabane par hi jaayega.", mr: "WhatsApp मध्ये संदेश लिहिलेला उघडेल. तिथे Send दाबल्यावरच जाईल.", kn: "WhatsApp ನಲ್ಲಿ ಸಂದೇಶ ಬರೆದಿರುತ್ತದೆ. ಅಲ್ಲಿ Send ಒತ್ತಿದಾಗ ಮಾತ್ರ ಹೋಗುತ್ತದೆ.", ta: "WhatsApp-இல் செய்தி எழுதப்பட்டுத் திறக்கும். அங்கே Send அழுத்தினால் மட்டுமே போகும்.", te: "WhatsApp లో సందేశం రాసి తెరుచుకుంటుంది. అక్కడ Send నొక్కితేనే వెళ్తుంది." },
  pickChat: { en: "No number saved: you will pick the chat in WhatsApp.", hi: "Number save nahi: WhatsApp mein chat khud chuniye.", mr: "नंबर जतन नाही: WhatsApp मध्ये चॅट स्वतः निवडा.", kn: "ನಂಬರ್ ಉಳಿಸಿಲ್ಲ: WhatsApp ನಲ್ಲಿ ಚಾಟ್ ನೀವೇ ಆರಿಸಿ.", ta: "எண் சேமிக்கவில்லை: WhatsApp-இல் உரையாடலை நீங்களே தேர்ந்தெடுங்கள்.", te: "నంబర్ సేవ్ కాలేదు: WhatsApp లో చాట్ మీరే ఎంచుకోండి." },
  opened: { en: "WhatsApp was opened. The message is sent only if you tapped Send there.", hi: "WhatsApp khola gaya. Sandesh tabhi gaya jab aapne wahan Send dabaya.", mr: "WhatsApp उघडले. तिथे Send दाबले तरच संदेश गेला.", kn: "WhatsApp ತೆರೆಯಲಾಯಿತು. ಅಲ್ಲಿ Send ಒತ್ತಿದ್ದರೆ ಮಾತ್ರ ಸಂದೇಶ ಹೋಗಿದೆ.", ta: "WhatsApp திறக்கப்பட்டது. அங்கே Send அழுத்தியிருந்தால் மட்டுமே செய்தி போயிருக்கும்.", te: "WhatsApp తెరిచారు. అక్కడ Send నొక్కితేనే సందేశం వెళ్ళింది." },
  copy: { en: "Copy", hi: "Copy karo", mr: "कॉपी करा", kn: "ಕಾಪಿ ಮಾಡಿ", ta: "நகலெடு", te: "కాపీ చేయి" },
  other: { en: "Another app", hi: "Doosra app", mr: "दुसरे ॲप", kn: "ಬೇರೆ ಆ್ಯಪ್", ta: "வேறு ஆப்", te: "వేరే యాప్" },
  saveNumber: { en: "Save number", hi: "Number save karo", mr: "नंबर जतन करा", kn: "ನಂಬರ್ ಉಳಿಸಿ", ta: "எண்ணைச் சேமி", te: "నంబర్ సేవ్ చేయి" },
  noName: { en: "Your name is not in the message yet, so it says \"the worker\".", hi: "Sandesh mein aapka naam nahi hai, isliye \"kaamgaar\" likha hai.", mr: "संदेशात तुमचे नाव नाही, म्हणून \"कामगार\" लिहिले आहे.", kn: "ಸಂದೇಶದಲ್ಲಿ ನಿಮ್ಮ ಹೆಸರಿಲ್ಲ, ಅದಕ್ಕೆ \"ಕೆಲಸಗಾರರು\" ಎಂದಿದೆ.", ta: "செய்தியில் உங்கள் பெயர் இல்லை, அதனால் \"பணியாளர்\" என்று உள்ளது.", te: "సందేశంలో మీ పేరు లేదు, అందుకే \"పనివారు\" అని ఉంది." },
  addName: { en: "Add your name", hi: "Apna naam jodo", mr: "तुमचे नाव जोडा", kn: "ನಿಮ್ಮ ಹೆಸರು ಸೇರಿಸಿ", ta: "உங்கள் பெயரைச் சேர்", te: "మీ పేరు చేర్చండి" },
  noNumberGo: { en: "Go on without a number", hi: "Bina number ke aage badho", mr: "नंबरशिवाय पुढे चला", kn: "ನಂಬರ್ ಇಲ್ಲದೆ ಮುಂದುವರಿಸಿ", ta: "எண் இல்லாமல் தொடரு", te: "నంబర్ లేకుండా ముందుకు వెళ్ళు" },
  answer: { en: "Answer", hi: "Jawaab", mr: "उत्तर", kn: "ಉತ್ತರ", ta: "பதில்", te: "సమాధానం" },
  anyone: { en: "You choose the chat in WhatsApp", hi: "Chat aap WhatsApp mein chunenge", mr: "चॅट तुम्ही WhatsApp मध्ये निवडाल", kn: "ಚಾಟ್ ಅನ್ನು ನೀವು WhatsApp ನಲ್ಲಿ ಆರಿಸುತ್ತೀರಿ", ta: "உரையாடலை WhatsApp-இல் நீங்கள் தேர்வு செய்வீர்கள்", te: "చాట్‌ను మీరు WhatsApp లో ఎంచుకుంటారు" },
} satisfies Record<string, Tr>;

/** "#/send/<id>?m=YYYY-MM" for a person's month, "#/send/answer" for an answer from the conversation. */
export function SharePreview({ id, month, worker, households }: { id: string; month?: string; worker: Worker; households: Household[] }) {
  if (id === "answer") return <AnswerPreview />;
  const h = households.find((x) => x.id === id);
  if (!h) return <div className="v4-empty"><strong>{t("notFound")}</strong><a className="v4-link" href="#/people">{t("back")}</a></div>;
  return <HousePreview h={h} month={month && /^\d{4}-\d{2}$/.test(month) ? month : monthKey(new Date())} worker={worker} />;
}

function HousePreview({ h, month, worker }: { h: Household; month: string; worker: Worker }) {
  const collect = !!h.collect;
  const entries = useLiveQuery(() => householdMonthEntries(h.id, month), [h.id, month]);
  const payments = useLiveQuery(() => householdMonthPayments(h.id, month), [h.id, month]);
  const [numberForm, setNumberForm] = useState(!h.wa);
  const lang = h.employer_language;
  if (!entries || !payments) return null;
  const p = computePayday(h, entries, month, payments);
  const message = houseMessage(worker, h, p, lang, collect);
  const recipient = (
    <div className="v4-share-to" data-testid="share-to">
      <Avatar name={h.display_name} size={48} />
      <span className="v4-row-main">
        <span className="v4-row-title">{h.display_name}</span>
        <span className="v4-row-sub" data-testid="share-number">{h.wa ? `WhatsApp ${showNumber(h.wa)}` : tr(W.noNumber)}</span>
      </span>
      {!numberForm && <button className="v4-btn small" onClick={() => setNumberForm(true)} data-testid="wa-change">{tr(h.wa ? W.change : W.addNumber)}</button>}
    </div>
  );
  return (
    <Preview back={`#/people/${encodeURIComponent(h.id)}`} backLabel={h.display_name} message={message} wa={h.wa ?? null}
      head={<>
        <p className="v4-group-title">{tr(W.to)}</p>
        {recipient}
        {numberForm && (
          <div className="v4-share-number" data-testid="wa-panel">
            <WaNumberForm name={h.display_name} initial={h.wa ?? ""} saveLabel={tr(W.saveNumber)} otherLabel={tr(W.noNumberGo)}
              onSave={(wa) => void setHouseholdWa(h.id, wa).then(() => setNumberForm(false))}
              onOther={() => setNumberForm(false)} onCancel={() => setNumberForm(false)} />
          </div>
        )}
        <div className="v4-share-meta">
          <label className="field">{tr(W.lang)}
            <select value={lang} onChange={(e) => void setHouseholdLang(h.id, e.target.value as EmployerLang)} data-testid="share-lang">
              {SCREEN_LANGS.map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
            </select>
          </label>
          <div className="field"><span>{tr(W.month)}</span><b className="v4-share-month" data-testid="share-month">{monthLabelUi(month, getUi())}</b></div>
        </div>
        <p className="v4-fine">{tr(W.langNote)}</p>
        {!worker.name?.trim() && (
          <p className="v4-note warn" data-testid="share-no-name"><Icon name="user" size={18} /><span className="v4-note-text">{tr(W.noName)}</span>
            <a className="v4-link" href="#/settings">{tr(W.addName)}</a></p>
        )}
      </>} />
  );
}

function AnswerPreview() {
  const a = pendingAnswer;
  if (!a) return <div className="v4-empty"><strong>{t("notFound")}</strong><a className="v4-link" href="#/">{t("back")}</a></div>;
  return (
    <Preview back="#/" backLabel={tr(W.answer)} message={a.text} wa={null}
      head={<>
        <p className="v4-group-title">{tr(W.to)}</p>
        <div className="v4-share-to"><span className="kind-badge tone-wa" style={{ width: 48, height: 48 }} aria-hidden="true"><Icon name="share" size={22} /></span>
          <span className="v4-row-main"><span className="v4-row-title">{a.title}</span><span className="v4-row-sub">{tr(W.anyone)}</span></span></div>
      </>} />
  );
}

function Preview({ back, backLabel, message, wa, head }: { back: string; backLabel: string; message: string; wa: string | null; head: React.ReactNode }) {
  const [opened, setOpened] = useState(false);
  const [note, setNote] = useState("");
  const flash = (m: string) => { setNote(m); setTimeout(() => setNote(""), 2500); };
  const open = async () => {
    if (wa) await sendOnWhatsApp(wa, message);
    else {
      const url = `https://wa.me/?text=${encodeURIComponent(message)}`;
      if (!window.open(url, "_blank", "noopener")) window.location.href = url;
    }
    setOpened(true);
  };
  const other = async () => {
    const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
    if (!nav.share) { await copy(); return; }
    try { await nav.share({ text: message }); } catch (err) { if ((err as { name?: string })?.name === "AbortError") flash(t("shareCancelled")); }
  };
  const copy = async () => { try { await navigator.clipboard.writeText(message); flash(t("copied")); } catch { /* no clipboard */ } };
  return (
    <div className="v4-page" data-testid="share-preview">
      <a className="v4-back" href={back}><Icon name="left" size={20} />{backLabel}</a>
      <header className="v4-page-head"><h1>{tr(W.title)}</h1></header>
      <section className="v4-card v4-share-head">{head}</section>
      <section className="v4-card v4-share-msg">
        <p className="v4-group-title">{tr(W.message)}</p>
        <div className="v4-wa-chat"><pre className="v4-wa-bubble summary" data-testid="summary">{message}</pre></div>
        <p className="v4-fine">{tr(W.exact)}</p>
      </section>
      <div className="v4-share-actions">
        {opened && <p className="v4-note" role="status" data-testid="wa-opened"><Icon name="info" size={18} />{tr(W.opened)}</p>}
        <p className="v4-fine">{tr(W.howTo)}{wa ? "" : ` ${tr(W.pickChat)}`}</p>
        <button className="v4-btn primary block wa" onClick={() => void open()} data-testid="wa-open"><Icon name="share" size={20} />{tr(W.open)}</button>
        <div className="v4-btn-row">
          <button className="v4-btn" onClick={() => void copy()} data-testid="share-copy"><Icon name="paste" size={18} />{tr(W.copy)}</button>
          <button className="v4-btn" onClick={() => void other()} data-testid="share-other"><Icon name="share" size={18} />{tr(W.other)}</button>
        </div>
        {note && <p className="v4-fine" role="status">{note}</p>}
      </div>
    </div>
  );
}
