// The app frame (UI/UX blueprint §7, §10): a header (the name, the screen language, More and settings behind the
// profile button), one page at a time, and a floating white glass bar that is always there:
// Aaj · Log · (Boliye) · Hisaab · Reports. The mic is an action, not a tab; it works from every page and what it
// hears is answered on Today. Pages are routes, so voice navigation ("records dikhao") opens them too.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { useConversation } from "../useConversation";
import type { Household, ScreenLang, UiChoice, Worker } from "../lib/types";
import { getUi, screenLangLabel, t, tr } from "../lib/i18n";
import { CHOICE_NATIVE } from "../lib/langs";
import { categoriesOf, categoryOf, partyWords, primaryOf } from "../lib/categories";
import { cloudConfigured, getSession, maskPhone } from "../lib/cloud";
import { LanguagePage, WorkPage } from "./Pickers";
import { AccountPage } from "./Account";
import { DraftCard } from "../components/DraftCard";
import { LedgerCard, SalaryCard } from "../components/LedgerCard";
import { BatchReview, emptyJob } from "../components/ServiceDiary";
import { iso } from "../lib/dates";
import { uid } from "../lib/db";
import { getKeys } from "../lib/upgrades";
import { getQuality, onQualityChange, plan } from "../lib/quality";
import type { Mode } from "../lib/demo";
import { stripIcons } from "../lib/shell";
import { Mic, micLabel, type MicState } from "./Mic";
import { useIconFilter } from "./iconFilter";
import { Icon, KindBadge, type IconName } from "./icons";
import { BackupPage, HelpPage } from "./MorePages";
import { Conversation } from "./Conversation";
import { Today } from "./Today";
import { Echo, isNative, type PodState } from "../native/echo";
import { MONEY, MORE, PEOPLE, REPORTS, TODAY } from "./labels";
import { haptic, hapticsOn, setHaptics } from "../lib/haptics";

type Convo = ReturnType<typeof useConversation>;
type Tab = "today" | "houses" | "money" | "reports" | "more";

type TabDef = { id: Tab; href: string; icon: IconName; label: Record<ScreenLang, string> };
/** Fixed destinations in a fixed order (blueprint §7.1). "Log" stays "Log" for every kind of work: one name for
 *  one place, however many kinds of work she picked (UX problem 3). */
const TABS: TabDef[] = [
  { id: "today", href: "#/", icon: "home", label: TODAY },
  { id: "houses", href: "#/people", icon: "people", label: PEOPLE },
  { id: "money", href: "#/overview", icon: "wallet", label: MONEY },
  { id: "reports", href: "#/reports", icon: "chart", label: REPORTS },
];

export interface ShellProps {
  convo: Convo;
  worker: Worker;
  households: Household[];
  online: boolean;
  mode: Mode;
  path: string;
  sheetPage: ReactNode | null; // Records / People / Overview / Settings / Pod for the current route, or null
  pod?: PodState; // Echo Pod connection (Android app); the chip opens #/pod
  screen: ScreenLang;
  setScreen: (s: ScreenLang) => void;
  choice: UiChoice; // the screen language picked, including the newer screen-only ones
  setChoice: (c: UiChoice) => void;
  onWorker: (w: Worker) => void;
  muted: boolean;
  setMute: (m: boolean) => void;
  switchMode: (m: Mode) => Promise<void>;
  quietNav: (hash: string) => void; // change route without interrupting the voice
}

function tabOf(path: string): Tab {
  if (path.startsWith("/people") || path.startsWith("/house/")) return "houses";
  if (path.startsWith("/overview") || path.startsWith("/records")) return "money";
  if (path.startsWith("/reports")) return "reports";
  if (["/menu", "/settings", "/helper", "/pod", "/language", "/account", "/work", "/backup", "/help"].some((x) => path.startsWith(x))) return "more";
  return "today";
}

/** Is the natural Sarvam voice actually in use? ("Best" without a key on this phone = the phone's own voice.) */
export function useVoiceStatus(): { sarvam: boolean; best: boolean } {
  const [s, setS] = useState({ sarvam: false, best: getQuality() === "best" });
  useEffect(() => {
    const read = () => void getKeys().then((k) => setS({ sarvam: !!k.sarvam, best: plan().cloudVoice }));
    read();
    const off = onQualityChange(read);
    window.addEventListener("hashchange", read);
    return () => { off(); window.removeEventListener("hashchange", read); };
  }, []);
  return s;
}

export function V4Shell(props: ShellProps) {
  const { convo, households, online, mode, path, sheetPage, muted, setMute } = props;
  const l = getUi();
  const root = useRef<HTMLDivElement>(null);
  useIconFilter(root);
  const [typing, setTyping] = useState(false);
  const voiceNow = useVoiceStatus();
  const [closedTurn, setClosedTurn] = useState<number | null>(null);
  const p = convo.pending;
  const tab = tabOf(path);

  let page: ReactNode = sheetPage;
  if (path === "/draft") page = p ? <DraftEditor convo={convo} households={households} /> : null;
  else if (path === "/menu") page = <More {...props} onType={() => { props.quietNav("#/"); setTyping(true); }} />;
  else if (path === "/language") page = <LanguagePage value={props.choice} onPick={props.setChoice} worker={props.worker} onWorker={props.onWorker} micLang={convo.micLang} micAuto={convo.micAuto} onMicLang={convo.chooseMicLang} households={households} natural={voiceNow.sarvam && voiceNow.best} />;
  else if (path === "/backup") page = <BackupPage />;
  else if (path === "/help") page = <HelpPage worker={props.worker} households={households} />;
  else if (path === "/account" && cloudConfigured()) page = <AccountPage />;
  else if (path === "/work") page = <WorkPage worker={props.worker} onSave={props.onWorker} />;
  // Jobs and credit are written in the same correction form the voice uses, starting with one empty row.
  const addJobs = () => { convo.editBatch({ id: uid("job"), date: iso(new Date()), raw: "", language: convo.micLang, rows: [emptyJob()] }); window.location.hash = "#/draft"; };
  const tabs = TABS;
  // After a save from the correction form, go back to Today without cutting off "Likh liya".
  useEffect(() => { if (path === "/draft" && !p) props.quietNav("#/"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [path, p]);

  const lastApp = [...convo.turns].reverse().find((x) => x.who === "app");
  const micState: MicState = convo.phase !== "idle" ? convo.phase : (convo.notice || !online ? "error" : "idle");
  const showConvo = typing || !!p || convo.phase !== "idle" || convo.choices.length > 0 || (!!lastApp && lastApp.id !== closedTurn);
  const failedVoice = ["failed", "muted", "unsure", "interrupted"].includes(convo.voice.status);

  // The mic from any page: Today shows what it hears.
  const onMic = () => {
    if (path !== "/" && path !== "") props.quietNav("#/");
    setClosedTurn(null);
    convo.toggleMic();
  };

  let note: ReactNode = null;
  if (convo.notice) note = <><span className="v4-note-text">{stripIcons(t(convo.notice))}</span>
    {convo.notice === "micOfflinePack" && isNative() && <button className="v4-text-btn" onClick={() => void Echo.openVoiceSetup({ what: "voice-input" })} data-testid="get-speech-pack">{t("getSpeechPack")}</button>}
    <button className="v4-text-btn" onClick={() => convo.setNotice(null)}>OK</button></>;
  else if (!online) note = stripIcons(t("offline"));
  else if (p && failedVoice) note = convo.voice.status === "muted" ? stripIcons(t("voiceMuted")) : tr({ en: "Couldn't play the voice. Check the entry and tap Yes, save.", hi: "Awaaz nahi chali. Entry dekhkar Haan, save dabaiye.", mr: "आवाज वाजला नाही. नोंद पाहून हो, जतन करा दाबा.", kn: "ಧ್ವನಿ ಕೇಳಿಸಲಾಗಲಿಲ್ಲ. ನಮೂದು ನೋಡಿ ಹೌದು, ಉಳಿಸಿ ಒತ್ತಿ.", ta: "குரல் ஒலிக்கவில்லை. பதிவைப் பார்த்து ஆமா, சேமி தொடுங்கள்.", te: "గొంతు వినిపించలేదు. నమోదు చూసి అవును, సేవ్ చేయి నొక్కండి." });


  return (
    <div ref={root} className={`v4 mode-${mode}`}>
      <a className="skip-link" href="#main">{tr({ en: "Skip to content", hi: "Content par jaayein", mr: "मजकुराकडे जा", kn: "ವಿಷಯಕ್ಕೆ ಹೋಗಿ", ta: "உள்ளடக்கத்திற்குச் செல்லவும்", te: "విషయానికి వెళ్ళండి" })}</a>
      <div className="v4-app">
        <header className="v4-top">
          <a className="v4-brand" href="#/" aria-label={stripIcons(t("appName"))}>
            <span className="v4-wordmark" aria-hidden="true">mera hisaab<i>.</i></span>
          </a>
          {/* Only while an Echo Pod is in use; otherwise it lives in More. */}
          {props.pod && ["scanning", "connecting", "connected"].includes(props.pod.state) && (
            <a className={`pod-chip pod-${props.pod.state}`} href="#/pod" data-testid="pod-chip" aria-label={`Echo Pod: ${props.pod.state}`}>
              <Icon name="bluetooth" size={20} /><span className="pod-dot" aria-hidden />
            </a>
          )}
          <a className="v4-lang" href="#/language" data-testid="top-lang" aria-label={`${screenLangLabel()}: ${CHOICE_NATIVE[props.choice]}`}>
            <Icon name="globe" size={18} />
            <span lang={props.choice}>{CHOICE_NATIVE[props.choice]}</span>
          </a>
          <a className={`v4-profile ${tab === "more" ? "on" : ""}`} href="#/menu" data-testid="nav-more" aria-current={tab === "more" ? "page" : undefined}
            aria-label={tr({ en: "More and settings", hi: "Aur, settings", mr: "अधिक आणि सेटिंग्ज", kn: "ಇನ್ನಷ್ಟು ಮತ್ತು ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "மேலும் அமைப்புகள்", te: "మరిన్ని, సెట్టింగ్‌లు" })}>
            <Icon name="userCircle" size={26} />
          </a>
        </header>

        {(mode === "demo" || muted || note || (p && tab !== "today")) && (
          <div className="v4-status" role="status">
            {mode === "demo" && (
              <div className="v4-banner" data-testid="demo-bar"><Icon name="sparkle" /><p>{tr({ en: "Demo diary: sample records.", hi: "Demo diary: sample records.", mr: "डेमो वही: नमुना नोंदी.", kn: "ಡೆಮೊ ಡೈರಿ: ಮಾದರಿ ದಾಖಲೆಗಳು.", ta: "டெமோ டைரி: மாதிரிப் பதிவுகள்.", te: "డెమో డైరీ: నమూనా రికార్డులు." })}</p>
                <button className="v4-text-btn" onClick={() => void props.switchMode("real")} data-testid="leave-demo">{tr({ en: "My diary", hi: "Meri diary", mr: "माझी वही", kn: "ನನ್ನ ಡೈರಿ", ta: "என் டைரி", te: "నా డైరీ" })}</button></div>
            )}
            {muted && <div className="v4-banner"><Icon name="mute" /><p>{stripIcons(t("muted"))}</p><button className="v4-text-btn" onClick={() => setMute(false)} data-testid="unmute">{tr({ en: "Turn on", hi: "Chalu karo", mr: "चालू करा", kn: "ಆನ್ ಮಾಡಿ", ta: "இயக்கு", te: "ఆన్ చేయి" })}</button></div>}
            {p && tab !== "today" && <div className="v4-banner"><Icon name="clock" /><p>{tr({ en: "An entry is waiting for your OK.", hi: "Ek entry aapki haan ka intezaar kar rahi hai.", mr: "एक नोंद तुमच्या होकाराची वाट पाहत आहे.", kn: "ಒಂದು ನಮೂದು ನಿಮ್ಮ ಒಪ್ಪಿಗೆಗೆ ಕಾಯುತ್ತಿದೆ.", ta: "ஒரு பதிவு உங்கள் சம்மதத்திற்குக் காத்திருக்கிறது.", te: "ఒక నమోదు మీ సరే కోసం వేచి ఉంది." })}</p><a className="v4-text-btn" href="#/">{tr({ en: "Open", hi: "Kholo", mr: "उघडा", kn: "ತೆರೆಯಿರಿ", ta: "திற", te: "తెరువు" })}</a></div>}
            {note && <p className="v4-note" data-testid="notice"><Icon name="info" />{note}</p>}
          </div>
        )}

        <main id="main" tabIndex={-1}>
          {page ?? (
            <>
              {showConvo && <Conversation convo={convo} households={households} l={l} typing={typing} setTyping={setTyping} onClose={() => setClosedTurn(lastApp?.id ?? null)} />}
              <Today worker={props.worker} households={households} mode={mode} switchMode={props.switchMode} submit={(q) => { setClosedTurn(null); convo.submitText(q); }} onAddJobs={addJobs} />
            </>
          )}
        </main>
      </div>

      <nav className="v4-nav" aria-label={tr({ en: "Main", hi: "Mukhya", mr: "मुख्य", kn: "ಮುಖ್ಯ", ta: "முதன்மை", te: "ముఖ్యం" })}>
        <div className="v4-nav-inner">
          {tabs.slice(0, 2).map((x) => <TabLink key={x.id} x={x} on={tab === x.id} />)}
          <div className="v4-nav-mic">
            <Mic state={micState} onTap={onMic} onLongPress={() => { props.quietNav("#/"); setTyping(true); }} activity={convo.interim} />
            <span className="v4-mic-label" aria-live="polite" data-testid="mic-state">{micLabel(micState)}</span>
          </div>
          {tabs.slice(2).map((x) => <TabLink key={x.id} x={x} on={tab === x.id} />)}
        </div>
      </nav>
    </div>
  );
}

function TabLink({ x, on }: { x: TabDef; on: boolean }) {
  return (
    <a className={`v4-tab ${on ? "on" : ""}`} href={x.href} aria-current={on ? "page" : undefined} data-testid={`nav-${x.id}`}>
      <span className="tab-ic"><Icon name={x.icon} /></span><span className="tab-label">{tr(x.label)}</span>
    </a>
  );
}

/** The correction forms, opened by "Change". */
function DraftEditor({ convo, households }: { convo: Convo; households: Household[] }) {
  const p = convo.pending!;
  return (
    <div className="v4-page v4-editor">
      <a className="v4-back" href="#/"><Icon name="left" />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
      <h1>{tr({ en: "Change the entry", hi: "Entry badliye", mr: "नोंद बदला", kn: "ನಮೂದು ಬದಲಿಸಿ", ta: "பதிவை மாற்று", te: "నమోదు మార్చు" })}</h1>
      <div className="v4-card">
        {p.batch ? <BatchReview key={p.batch.id} convo={convo} />
          : p.kind === "ledger" ? <LedgerCard convo={convo} households={households} />
            : p.kind === "salary" ? <SalaryCard convo={convo} households={households} />
              : <DraftCard convo={convo} households={households} />}
      </div>
    </div>
  );
}

/** More: her work, language, voice, account, typing, the pod, the demo, settings. Each thing appears once. */
function More(props: ShellProps & { onType: () => void }) {
  const { mode, muted, setMute } = props;
  const session = getSession();
  const work = categoriesOf(props.worker).map((c) => tr(categoryOf(c).name)).join(", ");
  const voice = useVoiceStatus();
  const real = props.households.filter((h) => !h.demo && h.role !== "person").length;
  const natural = voice.sarvam && voice.best;
  // Vibration on taps and saves (blueprint: haptics are a setting, and the app works the same without them).
  const [buzz, setBuzz] = useState(hapticsOn());
  const canBuzz = typeof navigator !== "undefined" && "vibrate" in navigator;
  return (
    <div className="v4-page" data-testid="menu">
      <h1>{tr(MORE)}</h1>

      <p className="v4-group-title">{tr({ en: "You", hi: "Aap", mr: "तुम्ही", kn: "ನೀವು", ta: "நீங்கள்", te: "మీరు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/work" data-testid="menu-work">
          <span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name={primaryOf(props.worker).icon} size={20} /></span>
          <span className="v4-item-main">{tr({ en: "My work", hi: "Mera kaam", mr: "माझे काम", kn: "ನನ್ನ ಕೆಲಸ", ta: "என் வேலை", te: "నా పని" })}<small>{work}</small></span>
          <Icon name="right" className="chev" />
        </a>
        {cloudConfigured() && (
          <a className="v4-item" href="#/account" data-testid="menu-account">
            <span className={`kind-badge ${session ? "tone-in" : "tone-owed"}`} style={{ width: 40, height: 40 }}><Icon name="cloud" size={20} /></span>
            <span className="v4-item-main">{tr({ en: "Account and online copy", hi: "Account aur online copy", mr: "खाते आणि ऑनलाइन प्रत", kn: "ಖಾತೆ ಮತ್ತು ಆನ್‌ಲೈನ್ ಪ್ರತಿ", ta: "கணக்கு மற்றும் ஆன்லைன் நகல்", te: "ఖాతా మరియు ఆన్‌లైన్ కాపీ" })}
              <small className={session ? "v4-status-ok" : "v4-status-warn"}>{session ? maskPhone(session.phone) : tr({ en: "Not logged in: records are only on this phone", hi: "Login nahi: records sirf is phone par", mr: "लॉग इन नाही: नोंदी फक्त या फोनवर", kn: "ಲಾಗಿನ್ ಆಗಿಲ್ಲ: ದಾಖಲೆಗಳು ಈ ಫೋನಿನಲ್ಲಿ ಮಾತ್ರ", ta: "உள்நுழையவில்லை: பதிவுகள் இந்த போனில் மட்டும்", te: "లాగిన్ కాలేదు: రికార్డులు ఈ ఫోన్‌లో మాత్రమే" })}</small></span>
            <Icon name="right" className="chev" />
          </a>
        )}

        <a className="v4-item" href="#/language" data-testid="menu-language">
          <span className="kind-badge tone-muted" style={{ width: 40, height: 40 }}><Icon name="globe" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}<small>{tr({ en: "Screen, what you speak, answers", hi: "Screen, aap kya bolti hain, jawaab", mr: "पडदा, तुम्ही काय बोलता, उत्तरे", kn: "ಪರದೆ, ನೀವು ಮಾತಾಡುವುದು, ಉತ್ತರಗಳು", ta: "திரை, நீங்கள் பேசுவது, பதில்கள்", te: "స్క్రీన్, మీరు మాట్లాడేది, జవాబులు" })}</small><small lang={props.choice}>{CHOICE_NATIVE[props.choice]}</small></span>
          <Icon name="right" className="chev" />
        </a>
      </div>

      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "குரல்", te: "గొంతు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="voice-status">
          <span className={`kind-badge ${natural ? "tone-in" : "tone-muted"}`} style={{ width: 40, height: 40 }}><Icon name="speaker" size={20} /></span>
          <span className="v4-item-main">
            {natural ? tr({ en: "Natural voice is on", hi: "Asli awaaz chalu hai", mr: "नैसर्गिक आवाज चालू आहे", kn: "ಸಹಜ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ", ta: "இயல்பான குரல் இயங்குகிறது", te: "సహజ గొంతు ఆన్‌లో ఉంది" })
              : tr({ en: "Phone's own voice", hi: "Phone ki apni awaaz", mr: "फोनचा स्वतःचा आवाज", kn: "ಫೋನಿನ ಸ್ವಂತ ಧ್ವನಿ", ta: "போனின் சொந்தக் குரல்", te: "ఫోన్ సొంత గొంతు" })}
            <small>{tr({ en: "Voice settings and a sound check", hi: "Awaaz ki settings aur jaanch", mr: "आवाजाची सेटिंग्ज आणि तपासणी", kn: "ಧ್ವನಿ ಸೆಟ್ಟಿಂಗ್ ಮತ್ತು ಪರೀಕ್ಷೆ", ta: "குரல் அமைப்பு மற்றும் சோதனை", te: "గొంతు సెట్టింగ్‌లు, పరీక్ష" })}</small>
          </span>
          <Icon name="right" className="chev" />
        </a>
        <button className="v4-item" onClick={() => setMute(!muted)} data-testid="menu-mute" aria-pressed={muted}>
          <KindBadge kind={muted ? "none" : "work"} />
          <span className="v4-item-main">{muted ? tr({ en: "Voice is off", hi: "Awaaz band hai", mr: "आवाज बंद आहे", kn: "ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ", ta: "குரல் அணைக்கப்பட்டுள்ளது", te: "గొంతు ఆఫ్‌లో ఉంది" }) : tr({ en: "Voice is on", hi: "Awaaz chalu hai", mr: "आवाज चालू आहे", kn: "ಧ್ವನಿ ಆನ್ ಆಗಿದೆ", ta: "குரல் இயங்குகிறது", te: "గొంతు ఆన్‌లో ఉంది" })}<small>{muted ? tr({ en: "Tap to turn on", hi: "Chalu karne ke liye dabaiye", mr: "चालू करायला दाबा", kn: "ಆನ್ ಮಾಡಲು ಒತ್ತಿ", ta: "இயக்கத் தொடுங்கள்", te: "ఆన్ చేయడానికి నొక్కండి" }) : tr({ en: "Tap to turn off", hi: "Band karne ke liye dabaiye", mr: "बंद करायला दाबा", kn: "ಆಫ್ ಮಾಡಲು ಒತ್ತಿ", ta: "அணைக்கத் தொடுங்கள்", te: "ఆఫ్ చేయడానికి నొక్కండి" })}</small></span>
          <Icon name={muted ? "mute" : "speaker"} className="chev" />
        </button>
        {canBuzz && (
          <button className="v4-item" onClick={() => { setHaptics(!buzz); setBuzz(!buzz); if (!buzz) haptic("selection"); }} data-testid="menu-haptics" aria-pressed={buzz}>
            <span className={`kind-badge ${buzz ? "tone-in" : "tone-muted"}`} style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="phone" size={20} /></span>
            <span className="v4-item-main">{buzz
              ? tr({ en: "Vibration is on", hi: "Vibration chalu hai", mr: "कंपन चालू आहे", kn: "ಕಂಪನ ಆನ್ ಆಗಿದೆ", ta: "அதிர்வு இயங்குகிறது", te: "వైబ్రేషన్ ఆన్‌లో ఉంది" })
              : tr({ en: "Vibration is off", hi: "Vibration band hai", mr: "कंपन बंद आहे", kn: "ಕಂಪನ ಆಫ್ ಆಗಿದೆ", ta: "அதிர்வு அணைக்கப்பட்டுள்ளது", te: "వైబ్రేషన్ ఆఫ్‌లో ఉంది" })}
              <small>{tr({ en: "A small buzz when you save or tap", hi: "Save ya tap par halka jhatka", mr: "जतन किंवा टॅप केल्यावर हलके कंपन", kn: "ಉಳಿಸಿದಾಗ ಅಥವಾ ಒತ್ತಿದಾಗ ಸಣ್ಣ ಕಂಪನ", ta: "சேமிக்கும்போது அல்லது தொடும்போது சிறிய அதிர்வு", te: "సేవ్ లేదా నొక్కినప్పుడు చిన్న వైబ్రేషన్" })}</small></span>
            <span className={`v4-switch ${buzz ? "on" : ""}`} aria-hidden="true"><i /></span>
          </button>
        )}
      </div>

      <p className="v4-group-title">{tr({ en: "Other ways", hi: "Aur tareeke", mr: "इतर मार्ग", kn: "ಇತರ ದಾರಿಗಳು", ta: "வேறு வழிகள்", te: "ఇతర మార్గాలు" })}</p>
      <div className="v4-group">
        <button className="v4-item" onClick={props.onType} data-testid="menu-type"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="keyboard" size={20} /></span><span className="v4-item-main">{tr({ en: "Type instead of speaking", hi: "Bolne ki jagah likhiye", mr: "बोलण्याऐवजी लिहा", kn: "ಮಾತಿನ ಬದಲು ಟೈಪ್ ಮಾಡಿ", ta: "பேசுவதற்குப் பதில் டைப் செய்யுங்கள்", te: "మాట్లాడే బదులు టైప్ చేయండి" })}</span><Icon name="right" className="chev" /></button>
        <a className="v4-item" href="#/pod" data-testid="menu-pod"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="bluetooth" size={20} /></span><span className="v4-item-main">{tr({ en: "Echo Pod (Bluetooth mic)", hi: "Echo Pod (Bluetooth mic)", mr: "Echo Pod (ब्लूटूथ माइक)", kn: "Echo Pod (Bluetooth ಮೈಕ್)", ta: "Echo Pod (Bluetooth மைக்)", te: "Echo Pod (Bluetooth మైక్)" })}</span><Icon name="right" className="chev" /></a>
        <button className="v4-item" onClick={() => void props.switchMode(mode === "demo" ? "real" : "demo")} data-testid={mode === "demo" ? "menu-leave-demo" : "try-demo"}>
          <span className="kind-badge tone-owed" style={{ width: 40, height: 40 }}><Icon name="sparkle" size={20} /></span>
          <span className="v4-item-main">{mode === "demo" ? tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत", kn: "ನನ್ನ ಡೈರಿಗೆ ಹಿಂತಿರುಗಿ", ta: "என் டைரிக்குத் திரும்பு", te: "నా డైరీకి తిరిగి వెళ్ళు" }) : tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा", kn: "ಡೆಮೊ ಡೈರಿ ನೋಡಿ", ta: "டெமோ டைரியைப் பாருங்கள்", te: "డెమో డైరీ చూడండి" })}<small>{mode === "demo" ? "" : tr({ en: "Sample records, your diary is not touched", hi: "Sample records, aapki diary nahi badlegi", mr: "नमुना नोंदी, तुमची वही बदलत नाही", kn: "ಮಾದರಿ ದಾಖಲೆಗಳು, ನಿಮ್ಮ ಡೈರಿ ಮುಟ್ಟುವುದಿಲ್ಲ", ta: "மாதிரிப் பதிவுகள், உங்கள் டைரி மாறாது", te: "నమూనా రికార్డులు, మీ డైరీ మారదు" })}</small></span>
          <Icon name="right" className="chev" /></button>
      </div>

      <p className="v4-group-title">{tr({ en: "Help", hi: "Madad", mr: "मदत", kn: "ಸಹಾಯ", ta: "உதவி", te: "సహాయం" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/help" data-testid="menu-help"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="info" size={20} /></span><span className="v4-item-main">{tr({ en: "How to use the app", hi: "App kaise chalayein", mr: "ॲप कसे वापरावे", kn: "ಆ್ಯಪ್ ಹೇಗೆ ಬಳಸುವುದು", ta: "ஆப்பை எப்படிப் பயன்படுத்துவது", te: "యాప్ ఎలా వాడాలి" })}<small>{tr({ en: "What to say, fixing mistakes, your records", hi: "Kya bolein, galti sudhaarna, aapke records", mr: "काय बोलावे, चूक दुरुस्ती, तुमच्या नोंदी", kn: "ಏನು ಹೇಳಬೇಕು, ತಪ್ಪು ಸರಿಪಡಿಸುವುದು, ನಿಮ್ಮ ದಾಖಲೆಗಳು", ta: "என்ன சொல்வது, தவறு திருத்துவது, உங்கள் பதிவுகள்", te: "ఏమి చెప్పాలి, తప్పు సరిచేయడం, మీ రికార్డులు" })}</small></span><Icon name="right" className="chev" /></a>
        <a className="v4-item" href="#/backup" data-testid="menu-backup"><span className="kind-badge tone-in" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="backup" size={20} /></span><span className="v4-item-main">{tr({ en: "Backup and restore", hi: "Backup aur wapas laana", mr: "बॅकअप आणि परत आणणे", kn: "ಬ್ಯಾಕಪ್ ಮತ್ತು ಮರಳಿ ತರುವುದು", ta: "பேக்கப் மற்றும் மீட்டெடுப்பு", te: "బ్యాకప్ మరియు తిరిగి తేవడం" })}</span><Icon name="right" className="chev" /></a>
      </div>

      <p className="v4-group-title">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="menu-settings"><span className="kind-badge tone-muted" style={{ width: 40, height: 40 }}><Icon name="settings" size={20} /></span><span className="v4-item-main">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు" })}<small>{tr({ en: `Name, ${partyWords(props.worker).many.en.toLowerCase()} (${real}), voice, backup`, hi: `Naam, ${partyWords(props.worker).many.hi} (${real}), awaaz, backup`, mr: `नाव, ${partyWords(props.worker).many.mr} (${real}), आवाज, बॅकअप`, kn: `ಹೆಸರು, ${partyWords(props.worker).many.kn} (${real}), ಧ್ವನಿ, ಬ್ಯಾಕಪ್`, ta: `பெயர், ${partyWords(props.worker).many.ta} (${real}), குரல், பேக்கப்`, te: `పేరు, ${partyWords(props.worker).many.te} (${real}), గొంతు, బ్యాకప్` })}</small></span><Icon name="right" className="chev" /></a>
      </div>
      <p className="ob-fine" style={{ display: "flex", justifyContent: "center", gap: 6 }}><Icon name="lock" size={16} />{stripIcons(t("privacy"))}</p>
    </div>
  );
}
