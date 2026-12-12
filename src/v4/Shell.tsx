// The app frame (DESIGN.md): a top bar (name, date, screen language), one page at a time, and a bottom bar
// that is always there: Today · Houses · (mic) · Money · More. The mic works from every page; what it hears
// is answered on Today. Pages are routes, so voice navigation ("records dikhao") opens them too.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { useConversation } from "../useConversation";
import type { Household, ScreenLang, UiChoice, Worker } from "../lib/types";
import { getUi, screenLangLabel, t, tr } from "../lib/i18n";
import { CHOICE_NATIVE, dateLocale, LANG_NAME_NATIVE, SPOKEN_LANGS } from "../lib/langs";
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
import { listProfiles, type Profile } from "../lib/profiles";
import { profileLabel } from "./Profiles";
import { stripIcons } from "../lib/shell";
import { Mic, micLabel, type MicState } from "./Mic";
import { useIconFilter } from "./iconFilter";
import { Icon, KindBadge, type IconName } from "./icons";
import { Conversation } from "./Conversation";
import { Today } from "./Today";
import { XRayPanel } from "./XRay";
import { setXRay, useXRay } from "../lib/xray";
import { Echo, isNative, type PodState } from "../native/echo";
import { CallCard, NotesCard, OfflineLine, RingScreen, useNotesCall } from "./NotesCall";
import { offlineMode } from "../lib/notes";

type Convo = ReturnType<typeof useConversation>;
type Tab = "today" | "houses" | "money" | "more";

type TabDef = { id: Tab; href: string; icon: IconName; label: Record<ScreenLang, string> };
const TABS: TabDef[] = [
  { id: "today", href: "#/", icon: "home", label: { en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" } },
  { id: "houses", href: "#/people", icon: "house", label: { en: "Houses", hi: "Ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" } },
  { id: "money", href: "#/overview", icon: "wallet", label: { en: "Money", hi: "Hisaab", mr: "हिशोब", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" } },
  { id: "more", href: "#/menu", icon: "grid", label: { en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" } },
];

/** The second tab is named for her work: Houses, Tenants, Students, Customers, Expenses… */
function tabsFor(w: Worker): TabDef[] {
  const p = primaryOf(w);
  const icon: IconName = p.party === "house" ? "house" : p.party === "expense" ? "receipt" : p.engine === "jobs" ? "wrench" : "user";
  return TABS.map((x) => x.id === "houses" ? { ...x, icon, label: partyWords(w).many } : x);
}

export interface ShellProps {
  convo: Convo;
  worker: Worker;
  /** The open profile (one kind of work, its own diary). */
  profile?: Profile;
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
  if (["/menu", "/settings", "/pod", "/language", "/account", "/work"].some((x) => path.startsWith(x))) return "more";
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
  const [closedTurn, setClosedTurn] = useState<number | null>(null);
  const p = convo.pending;
  const tab = tabOf(path);

  let page: ReactNode = sheetPage;
  if (path === "/draft") page = p ? <DraftEditor convo={convo} households={households} /> : null;
  else if (path === "/menu") page = <More {...props} onType={() => { props.quietNav("#/"); setTyping(true); }} />;
  else if (path === "/language") page = <LanguagePage value={props.choice} onPick={props.setChoice} />;
  else if (path === "/account" && cloudConfigured()) page = <AccountPage />;
  else if (path === "/work") page = <WorkPage worker={props.worker} onSave={props.onWorker} />;
  // Jobs and credit are written in the same correction form the voice uses, starting with one empty row.
  const addJobs = () => { convo.editBatch({ id: uid("job"), date: iso(new Date()), raw: "", language: convo.micLang, rows: [emptyJob()] }); window.location.hash = "#/draft"; };
  const tabs = tabsFor(props.worker);
  // After a save from the correction form, go back to Today without cutting off "Likh liya".
  useEffect(() => { if (path === "/draft" && !p) props.quietNav("#/"); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [path, p]);

  // Voice notes kept with no internet: the call back when it returns (rings, then reads each one back).
  const call = useNotesCall(convo, () => props.quietNav("#/"));

  const lastApp = [...convo.turns].reverse().find((x) => x.who === "app");
  const micState: MicState = convo.phase !== "idle" ? convo.phase : (convo.notice || !online ? "error" : "idle");
  const showConvo = typing || !!p || convo.phase !== "idle" || convo.choices.length > 0 || (!!lastApp && lastApp.id !== closedTurn);
  const failedVoice = ["failed", "muted", "unsure", "interrupted"].includes(convo.voice.status);

  // The phone's back button (Android): stop talking, close the conversation, go back one page; on Today, leave the
  // app (it keeps running in the background, so the Echo Pod still works).
  const backRef = useRef<(canGoBack: boolean) => void>(() => undefined);
  backRef.current = (canGoBack) => {
    if (convo.phase !== "idle") { convo.interrupt(); return; }
    if (typing) { setTyping(false); return; }
    const here = path || "/";
    if (here === "/" && showConvo && !p && !convo.choices.length) { setClosedTurn(lastApp?.id ?? null); return; }
    if (here !== "/") { if (canGoBack) window.history.back(); else props.quietNav("#/"); return; }
    void Echo.exitApp().catch(() => undefined);
  };
  useEffect(() => {
    if (!isNative()) return;
    const h = Echo.addListener("backButton", (e) => backRef.current(e.canGoBack));
    return () => { void h.then((x) => x.remove()); };
  }, []);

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
  else if (!online) note = offlineMode() === "later" ? <OfflineLine convo={convo} notes={call.notes} /> : stripIcons(t("offline"));
  else if (p && failedVoice) note = convo.voice.status === "muted" ? stripIcons(t("voiceMuted")) : tr({ en: "Couldn't play the voice. Check the entry and tap Yes, save.", hi: "Awaaz nahi chali. Entry dekhkar Haan, save dabaiye.", mr: "आवाज वाजला नाही. नोंद पाहून हो, जतन करा दाबा.", kn: "ಧ್ವನಿ ಕೇಳಿಸಲಾಗಲಿಲ್ಲ. ನಮೂದು ನೋಡಿ ಹೌದು, ಉಳಿಸಿ ಒತ್ತಿ.", ta: "குரல் ஒலிக்கவில்லை. பதிவைப் பார்த்து ஆமா, சேமி தொடுங்கள்.", te: "గొంతు వినిపించలేదు. నమోదు చూసి అవును, సేవ్ చేయి నొక్కండి." });

  const dateLine = new Date().toLocaleDateString(dateLocale(l), { weekday: "short", day: "numeric", month: "short" });

  return (
    <div ref={root} className={`v4 mode-${mode}`}>
      <a className="skip-link" href="#main">{tr({ en: "Skip to content", hi: "Content par jaayein", mr: "मजकुराकडे जा", kn: "ವಿಷಯಕ್ಕೆ ಹೋಗಿ", ta: "உள்ளடக்கத்திற்குச் செல்லவும்", te: "విషయానికి వెళ్ళండి" })}</a>
      <div className="v4-app">
        <header className={`v4-top${props.profile && listProfiles().length > 1 ? " has-profile" : ""}${props.pod && props.pod.state !== "unsupported" ? " has-pod" : ""}`}>
          <a className="v4-brand" href="#/" aria-label={stripIcons(t("appName"))}>
            <span className="v4-logo"><Icon name="rupee" size={22} /></span>
            <span className="v4-brand-text"><strong>Mera Hisaab</strong><small data-testid="context-line">{dateLine}</small></span>
          </a>
          {props.profile && listProfiles().length > 1 && (
            <a className={`v4-profile-chip pf-c${props.profile.color % 6}`} href="#/profiles" data-testid="top-profile" aria-label={`${tr({ en: "Profile", hi: "Profile", mr: "प्रोफाइल", kn: "ಪ್ರೊಫೈಲ್", ta: "சுயவிவரம்", te: "ప్రొఫైల్" })}: ${profileLabel(props.profile)}`}>
              <span className="pf-dot pf-avatar-mini"><Icon name={primaryOf(props.worker).icon} size={16} /></span>
              <span>{profileLabel(props.profile)}</span>
            </a>
          )}
          {/* The Echo Pod (Bluetooth mic): always here in the Android app, its dot says connected / connecting / off. */}
          {props.pod && props.pod.state !== "unsupported" && (
            <a className={`pod-chip pod-${props.pod.state}`} href="#/pod" data-testid="pod-chip"
              aria-label={`Echo Pod: ${props.pod.state === "connected" ? tr({ en: "connected", hi: "juda hai", mr: "जोडलेले", kn: "ಸಂಪರ್ಕವಾಗಿದೆ", ta: "இணைக்கப்பட்டது", te: "కనెక్ట్ అయింది" }) : tr({ en: "tap to connect", hi: "jodne ke liye dabaiye", mr: "जोडायला दाबा", kn: "ಸಂಪರ್ಕಿಸಲು ಒತ್ತಿ", ta: "இணைக்கத் தொடுங்கள்", te: "కనెక్ట్ చేయడానికి నొక్కండి" })}`}>
              <Icon name="bluetooth" size={20} /><span className="pod-dot" aria-hidden />
            </a>
          )}
          <a className="v4-lang" href="#/language" data-testid="top-lang" aria-label={`${screenLangLabel()}: ${CHOICE_NATIVE[props.choice]}`}>
            <Icon name="globe" size={18} />
            <span lang={props.choice}>{CHOICE_NATIVE[props.choice]}</span>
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
              {call.mode === "call" && <CallCard call={call} l={l} />}
              {(showConvo || call.mode === "call") && <Conversation convo={convo} households={households} l={l} typing={typing} setTyping={setTyping} onClose={() => setClosedTurn(lastApp?.id ?? null)} />}
              <NotesCard call={call} l={l} online={online} />
              <XRayPanel />
              <Today worker={props.worker} households={households} mode={mode} switchMode={props.switchMode} submit={(q) => { setClosedTurn(null); convo.submitText(q); }} onAddJobs={addJobs} listen={onMic} />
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
      {call.mode === "ringing" && <RingScreen call={call} />}
    </div>
  );
}

function TabLink({ x, on }: { x: TabDef; on: boolean }) {
  return (
    <a className={`v4-tab ${on ? "on" : ""}`} href={x.href} aria-current={on ? "page" : undefined} data-testid={`nav-${x.id}`}>
      <span className="tab-ic"><Icon name={x.icon} /></span>{tr(x.label)}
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
  const { convo, mode, muted, setMute } = props;
  const session = getSession();
  const work = categoriesOf(props.worker).map((c) => tr(categoryOf(c).name)).join(", ");
  const voice = useVoiceStatus();
  const real = props.households.filter((h) => !h.demo && h.role !== "person").length;
  const natural = voice.sarvam && voice.best;
  return (
    <div className="v4-page" data-testid="menu">
      <h1>{tr({ en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" })}</h1>

      {/* The Echo Pod first: the hardware she talks into, with its live state. */}
      <div className="v4-group">
        <a className={`v4-item pod-row pod-${props.pod?.state ?? "unsupported"}`} href="#/pod" data-testid="menu-pod">
          <span className={`kind-badge ${props.pod?.state === "connected" ? "tone-in" : "tone-brand"}`} style={{ width: 40, height: 40 }}><Icon name="bluetooth" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Echo Pod (Bluetooth mic)", hi: "Echo Pod (Bluetooth mic)", mr: "Echo Pod (ब्लूटूथ माइक)", kn: "Echo Pod (Bluetooth ಮೈಕ್)", ta: "Echo Pod (Bluetooth மைக்)", te: "Echo Pod (Bluetooth మైక్)" })}
            <small><span className="pod-dot" aria-hidden="true" /> {podLine(props.pod)}</small></span>
          <Icon name="right" className="chev" />
        </a>
      </div>

      <p className="v4-group-title">{tr({ en: "You", hi: "Aap", mr: "तुम्ही", kn: "ನೀವು", ta: "நீங்கள்", te: "మీరు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/profiles" data-testid="menu-profiles">
          <span className={`kind-badge pf-c${(props.profile?.color ?? 0) % 6} pf-badge`} style={{ width: 40, height: 40 }}><Icon name="user" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Profiles", hi: "Profiles", mr: "प्रोफाइल", kn: "ಪ್ರೊಫೈಲ್‌ಗಳು", ta: "சுயவிவரங்கள்", te: "ప్రొఫైల్‌లు" })}
            <small>{props.profile ? `${profileLabel(props.profile)} · ` : ""}{tr({ en: "switch, or add one for another kind of work", hi: "badlein, ya doosre kaam ke liye nayi", mr: "बदला, किंवा दुसऱ्या कामासाठी नवी", kn: "ಬದಲಿಸಿ, ಅಥವಾ ಇನ್ನೊಂದು ಕೆಲಸಕ್ಕೆ ಹೊಸದು", ta: "மாற்றுங்கள், அல்லது வேறு வேலைக்குப் புதியது", te: "మార్చండి, లేదా ఇంకో పనికి కొత్తది" })}</small></span>
          <Icon name="right" className="chev" />
        </a>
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
      </div>

      <p className="v4-group-title">{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/language" data-testid="menu-language">
          <span className="kind-badge tone-muted" style={{ width: 40, height: 40 }}><Icon name="globe" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Screen text", hi: "Screen ke akshar", mr: "पडद्यावरची अक्षरे", kn: "ಪರದೆಯ ಅಕ್ಷರ", ta: "திரை எழுத்து", te: "స్క్రీన్ అక్షరాలు" })}<small lang={props.choice}>{CHOICE_NATIVE[props.choice]}</small></span>
          <Icon name="right" className="chev" />
        </a>
        <label className="v4-item">
          <KindBadge kind="work" />
          <span className="v4-item-main">{tr({ en: "I speak", hi: "Main bolti hoon", mr: "मी बोलते", kn: "ನಾನು ಮಾತಾಡುವುದು", ta: "நான் பேசுவது", te: "నేను మాట్లాడేది" })}<small>{tr({ en: "The app answers in the language you speak", hi: "App usi bhasha mein jawab dega jo aap bolengi", mr: "तुम्ही ज्या भाषेत बोलाल त्याच भाषेत ॲप उत्तर देईल", kn: "ನೀವು ಮಾತಾಡುವ ಭಾಷೆಯಲ್ಲೇ ಆ್ಯಪ್ ಉತ್ತರಿಸುತ್ತದೆ", ta: "நீங்கள் பேசும் மொழியிலேயே ஆப் பதில் சொல்லும்", te: "మీరు మాట్లాడే భాషలోనే యాప్ జవాబు ఇస్తుంది" })}</small></span>
          <select value={convo.micAuto ? "auto" : convo.micLang} onChange={(e) => convo.chooseMicLang(e.target.value as ScreenLang | "auto")} data-testid="mic-lang">
            <option value="auto">{tr({ en: "Any (detect)", hi: "Koi bhi (pehchane)", mr: "कोणतीही (ओळखा)", kn: "ಯಾವುದಾದರೂ (ಗುರುತಿಸಿ)", ta: "எதுவும் (கண்டறி)", te: "ఏదైనా (గుర్తించు)" })}</option>
            {[...SPOKEN_LANGS, "en" as const].map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
          </select>
        </label>
      </div>

      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "குரல்", te: "గొంతు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="voice-status">
          <span className={`kind-badge ${natural ? "tone-in" : "tone-owed"}`} style={{ width: 40, height: 40 }}><Icon name="speaker" size={20} /></span>
          <span className="v4-item-main">
            {natural ? tr({ en: "Natural voice (Sarvam) is on", hi: "Asli awaaz (Sarvam) chalu hai", mr: "नैसर्गिक आवाज (Sarvam) चालू आहे", kn: "ಸಹಜ ಧ್ವನಿ (Sarvam) ಆನ್ ಆಗಿದೆ", ta: "இயல்பான குரல் (Sarvam) இயங்குகிறது", te: "సహజ గొంతు (Sarvam) ఆన్‌లో ఉంది" }) : tr({ en: "Using the phone's own voice", hi: "Phone ki apni awaaz chal rahi hai", mr: "फोनचा स्वतःचा आवाज वापरत आहे", kn: "ಫೋನಿನದೇ ಧ್ವನಿ ಬಳಸುತ್ತಿದೆ", ta: "போனின் சொந்தக் குரல் பயன்படுகிறது", te: "ఫోన్ సొంత గొంతు వాడుతోంది" })}
            <small className={natural ? "v4-status-ok" : "v4-status-warn"}>{natural ? tr({ en: "Best mode", hi: "Best mode", mr: "Best mode", kn: "ಉತ್ತಮ ಮೋಡ್", ta: "சிறந்த முறை", te: "ఉత్తమ మోడ్" })
              : !voice.sarvam ? tr({ en: "No Sarvam key on this phone. Tap to add it.", hi: "Is phone par Sarvam key nahi hai. Jodne ke liye dabaiye.", mr: "या फोनवर Sarvam key नाही. जोडण्यासाठी दाबा.", kn: "ಈ ಫೋನಿನಲ್ಲಿ Sarvam key ಇಲ್ಲ. ಸೇರಿಸಲು ಒತ್ತಿ.", ta: "இந்த போனில் Sarvam key இல்லை. சேர்க்கத் தொடுங்கள்.", te: "ఈ ఫోన్‌లో Sarvam key లేదు. చేర్చడానికి నొక్కండి." })
                : tr({ en: "Low cost mode. Tap to switch to Best.", hi: "Low cost mode. Best ke liye dabaiye.", mr: "Low cost mode. Best साठी दाबा.", kn: "ಕಡಿಮೆ ಖರ್ಚಿನ ಮೋಡ್. ಉತ್ತಮಕ್ಕೆ ಬದಲಿಸಲು ಒತ್ತಿ.", ta: "குறைந்த செலவு முறை. சிறந்ததற்கு மாற்றத் தொடுங்கள்.", te: "తక్కువ ఖర్చు మోడ్. ఉత్తమానికి మార్చడానికి నొక్కండి." })}</small>
          </span>
          <Icon name="right" className="chev" />
        </a>
        <XRayToggle />
        <button className="v4-item" onClick={() => setMute(!muted)} data-testid="menu-mute" aria-pressed={muted}>
          <KindBadge kind={muted ? "none" : "work"} />
          <span className="v4-item-main">{muted ? tr({ en: "Voice is off", hi: "Awaaz band hai", mr: "आवाज बंद आहे", kn: "ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ", ta: "குரல் அணைக்கப்பட்டுள்ளது", te: "గొంతు ఆఫ్‌లో ఉంది" }) : tr({ en: "Voice is on", hi: "Awaaz chalu hai", mr: "आवाज चालू आहे", kn: "ಧ್ವನಿ ಆನ್ ಆಗಿದೆ", ta: "குரல் இயங்குகிறது", te: "గొంతు ఆన్‌లో ఉంది" })}<small>{muted ? tr({ en: "Tap to turn on", hi: "Chalu karne ke liye dabaiye", mr: "चालू करायला दाबा", kn: "ಆನ್ ಮಾಡಲು ಒತ್ತಿ", ta: "இயக்கத் தொடுங்கள்", te: "ఆన్ చేయడానికి నొక్కండి" }) : tr({ en: "Tap to turn off", hi: "Band karne ke liye dabaiye", mr: "बंद करायला दाबा", kn: "ಆಫ್ ಮಾಡಲು ಒತ್ತಿ", ta: "அணைக்கத் தொடுங்கள்", te: "ఆఫ్ చేయడానికి నొక్కండి" })}</small></span>
          <Icon name={muted ? "mute" : "speaker"} className="chev" />
        </button>
      </div>

      <p className="v4-group-title">{tr({ en: "Other ways", hi: "Aur tareeke", mr: "इतर मार्ग", kn: "ಇತರ ದಾರಿಗಳು", ta: "வேறு வழிகள்", te: "ఇతర మార్గాలు" })}</p>
      <div className="v4-group">
        <button className="v4-item" onClick={props.onType} data-testid="menu-type"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="keyboard" size={20} /></span><span className="v4-item-main">{tr({ en: "Type instead of speaking", hi: "Bolne ki jagah likhiye", mr: "बोलण्याऐवजी लिहा", kn: "ಮಾತಿನ ಬದಲು ಟೈಪ್ ಮಾಡಿ", ta: "பேசுவதற்குப் பதில் டைப் செய்யுங்கள்", te: "మాట్లాడే బదులు టైప్ చేయండి" })}</span><Icon name="right" className="chev" /></button>
        <button className="v4-item" onClick={() => void props.switchMode(mode === "demo" ? "real" : "demo")} data-testid={mode === "demo" ? "menu-leave-demo" : "try-demo"}>
          <span className="kind-badge tone-owed" style={{ width: 40, height: 40 }}><Icon name="sparkle" size={20} /></span>
          <span className="v4-item-main">{mode === "demo" ? tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत", kn: "ನನ್ನ ಡೈರಿಗೆ ಹಿಂತಿರುಗಿ", ta: "என் டைரிக்குத் திரும்பு", te: "నా డైరీకి తిరిగి వెళ్ళు" }) : tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा", kn: "ಡೆಮೊ ಡೈರಿ ನೋಡಿ", ta: "டெமோ டைரியைப் பாருங்கள்", te: "డెమో డైరీ చూడండి" })}<small>{mode === "demo" ? "" : tr({ en: "Sample records, your diary is not touched", hi: "Sample records, aapki diary nahi badlegi", mr: "नमुना नोंदी, तुमची वही बदलत नाही", kn: "ಮಾದರಿ ದಾಖಲೆಗಳು, ನಿಮ್ಮ ಡೈರಿ ಮುಟ್ಟುವುದಿಲ್ಲ", ta: "மாதிரிப் பதிவுகள், உங்கள் டைரி மாறாது", te: "నమూనా రికార్డులు, మీ డైరీ మారదు" })}</small></span>
          <Icon name="right" className="chev" /></button>
      </div>

      <p className="v4-group-title">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="menu-settings"><span className="kind-badge tone-muted" style={{ width: 40, height: 40 }}><Icon name="settings" size={20} /></span><span className="v4-item-main">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు" })}<small>{tr({ en: `Name, ${partyWords(props.worker).many.en.toLowerCase()} (${real}), backup, keys`, hi: `Naam, ${partyWords(props.worker).many.hi} (${real}), backup, keys`, mr: `नाव, ${partyWords(props.worker).many.mr} (${real}), बॅकअप, keys`, kn: `ಹೆಸರು, ${partyWords(props.worker).many.kn} (${real}), ಬ್ಯಾಕಪ್, keys`, ta: `பெயர், ${partyWords(props.worker).many.ta} (${real}), பேக்கப், keys`, te: `పేరు, ${partyWords(props.worker).many.te} (${real}), బ్యాకప్, keys` })}</small></span><Icon name="right" className="chev" /></a>
      </div>
      <p className="ob-fine" style={{ display: "flex", justifyContent: "center", gap: 6 }}><Icon name="lock" size={16} />{stripIcons(t("privacy"))}</p>
    </div>
  );
}

/** The Echo Pod's state in a few words, for More. */
function podLine(pod: PodState | undefined): string {
  switch (pod?.state) {
    case "connected": return tr({ en: "Connected", hi: "Juda hai", mr: "जोडलेले", kn: "ಸಂಪರ್ಕವಾಗಿದೆ", ta: "இணைக்கப்பட்டது", te: "కనెక్ట్ అయింది" }) + (pod.battery != null ? ` · ${pod.battery}%` : "");
    case "scanning": case "connecting": return tr({ en: "Connecting…", hi: "Jud raha hai…", mr: "जोडत आहे…", kn: "ಸಂಪರ್ಕಿಸುತ್ತಿದೆ…", ta: "இணைக்கிறது…", te: "కనెక్ట్ అవుతోంది…" });
    case "bluetooth-off": return tr({ en: "Bluetooth is off", hi: "Bluetooth band hai", mr: "ब्लूटूथ बंद आहे", kn: "Bluetooth ಆಫ್ ಆಗಿದೆ", ta: "Bluetooth அணைந்துள்ளது", te: "Bluetooth ఆఫ్‌లో ఉంది" });
    case "idle": return tr({ en: "Not connected. Tap to connect", hi: "Juda nahi. Jodne ke liye dabaiye", mr: "जोडलेले नाही. जोडायला दाबा", kn: "ಸಂಪರ್ಕವಿಲ್ಲ. ಸಂಪರ್ಕಿಸಲು ಒತ್ತಿ", ta: "இணைக்கப்படவில்லை. இணைக்கத் தொடுங்கள்", te: "కనెక్ట్ కాలేదు. కనెక్ట్ చేయడానికి నొక్కండి" });
    default: return tr({ en: "Works in the Android app", hi: "Android app mein chalta hai", mr: "Android ॲपमध्ये चालते", kn: "Android ಆ್ಯಪ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ", ta: "Android ஆப்பில் வேலை செய்யும்", te: "Android యాప్‌లో పనిచేస్తుంది" });
  }
}

/** X-ray: under the conversation, how each sentence was understood and checked (for testers and mentors). */
function XRayToggle() {
  const { on } = useXRay();
  return (
    <button className="v4-item" onClick={() => setXRay(!on)} data-testid="menu-xray" aria-pressed={on}>
      <span className={`kind-badge ${on ? "tone-in" : "tone-muted"}`} style={{ width: 40, height: 40 }}><Icon name="search" size={20} /></span>
      <span className="v4-item-main">{tr({ en: "X-ray mode", hi: "X-ray mode", mr: "एक्स-रे मोड", kn: "ಎಕ್ಸ್-ರೇ ಮೋಡ್", ta: "எக்ஸ்-ரே முறை", te: "ఎక్స్-రే మోడ్" })}
        <small>{on ? tr({ en: "On: see how each sentence was checked. Tap to turn off.", hi: "Chalu: har vakya ki jaanch dikhegi. Band karne ke liye dabaiye.", mr: "चालू: प्रत्येक वाक्याची तपासणी दिसेल. बंद करायला दाबा.", kn: "ಆನ್: ಪ್ರತಿ ವಾಕ್ಯದ ಪರಿಶೀಲನೆ ಕಾಣುತ್ತದೆ. ಆಫ್ ಮಾಡಲು ಒತ್ತಿ.", ta: "ஆன்: ஒவ்வொரு வாக்கியத்தின் சரிபார்ப்பும் தெரியும். அணைக்கத் தொடுங்கள்.", te: "ఆన్: ప్రతి వాక్యం తనిఖీ కనిపిస్తుంది. ఆఫ్ చేయడానికి నొక్కండి." })
          : tr({ en: "Off. For testers: names, amounts and checks behind each answer.", hi: "Band. Testers ke liye: har jawab ke peeche naam, rakam aur jaanch.", mr: "बंद. तपासणाऱ्यांसाठी: प्रत्येक उत्तरामागची नावे, रक्कम, तपासणी.", kn: "ಆಫ್. ಪರೀಕ್ಷಕರಿಗೆ: ಪ್ರತಿ ಉತ್ತರದ ಹಿಂದಿನ ಹೆಸರು, ಮೊತ್ತ, ಪರಿಶೀಲನೆ.", ta: "ஆஃப். சோதனையாளர்களுக்கு: ஒவ்வொரு பதிலின் பின்னால் பெயர், தொகை, சரிபார்ப்பு.", te: "ఆఫ్. పరీక్షకులకు: ప్రతి జవాబు వెనుక పేర్లు, మొత్తాలు, తనిఖీలు." })}</small></span>
      <span className={`xr-switch${on ? " on" : ""}`} aria-hidden="true" />
    </button>
  );
}
