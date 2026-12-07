// The app frame (DESIGN.md): a top bar (name, date, screen language), one page at a time, and a bottom bar
// that is always there: Today · Houses · (mic) · Money · More. The mic works from every page; what it hears
// is answered on Today. Pages are routes, so voice navigation ("records dikhao") opens them too.
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { useConversation } from "../useConversation";
import type { Household, ScreenLang, Worker } from "../lib/types";
import { getUi, SCREEN_LANG_LONG, screenLangLabel, t, tr } from "../lib/i18n";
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
import { Conversation } from "./Conversation";
import { Today } from "./Today";
import type { PodState } from "../native/echo";

type Convo = ReturnType<typeof useConversation>;
type Tab = "today" | "houses" | "money" | "more";

const TABS: { id: Tab; href: string; icon: IconName; label: { en: string; hi: string; mr: string } }[] = [
  { id: "today", href: "#/", icon: "home", label: { en: "Today", hi: "Aaj", mr: "आज" } },
  { id: "houses", href: "#/people", icon: "house", label: { en: "Houses", hi: "Ghar", mr: "घरं" } },
  { id: "money", href: "#/overview", icon: "wallet", label: { en: "Money", hi: "Hisaab", mr: "हिशोब" } },
  { id: "more", href: "#/menu", icon: "grid", label: { en: "More", hi: "Aur", mr: "अधिक" } },
];
const SHORT: Record<ScreenLang, string> = { en: "English", hi: "Hinglish", mr: "मराठी" };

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
  muted: boolean;
  setMute: (m: boolean) => void;
  switchMode: (m: Mode) => Promise<void>;
  quietNav: (hash: string) => void; // change route without interrupting the voice
}

function tabOf(path: string): Tab {
  if (path.startsWith("/people") || path.startsWith("/house/")) return "houses";
  if (path.startsWith("/overview") || path.startsWith("/records")) return "money";
  if (path.startsWith("/menu") || path.startsWith("/settings") || path.startsWith("/pod")) return "more";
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
  if (convo.notice) note = <><span className="v4-note-text">{stripIcons(t(convo.notice))}</span><button className="v4-text-btn" onClick={() => convo.setNotice(null)}>OK</button></>;
  else if (!online) note = stripIcons(t("offline"));
  else if (p && failedVoice) note = convo.voice.status === "muted" ? stripIcons(t("voiceMuted")) : tr({ en: "Couldn't play the voice. Check the entry and tap Yes, save.", hi: "Awaaz nahi chali. Entry dekhkar Haan, save dabaiye.", mr: "आवाज वाजला नाही. नोंद पाहून हो, जतन करा दाबा." });

  const dateLine = new Date().toLocaleDateString(l === "mr" ? "mr-IN" : "en-IN", { weekday: "short", day: "numeric", month: "short" });

  return (
    <div ref={root} className={`v4 mode-${mode}`}>
      <a className="skip-link" href="#main">{tr({ en: "Skip to content", hi: "Content par jaayein", mr: "मजकुराकडे जा" })}</a>
      <div className="v4-app">
        <header className="v4-top">
          <a className="v4-brand" href="#/" aria-label={stripIcons(t("appName"))}>
            <span className="v4-logo"><Icon name="rupee" size={22} /></span>
            <span className="v4-brand-text"><strong>Mera Hisaab</strong><small data-testid="context-line">{dateLine}</small></span>
          </a>
          {/* Only while an Echo Pod is in use; otherwise it lives in More. */}
          {props.pod && ["scanning", "connecting", "connected"].includes(props.pod.state) && (
            <a className={`pod-chip pod-${props.pod.state}`} href="#/pod" data-testid="pod-chip" aria-label={`Echo Pod: ${props.pod.state}`}>
              <Icon name="bluetooth" size={20} /><span className="pod-dot" aria-hidden />
            </a>
          )}
          <label className="v4-lang">
            <span className="sr-only">{screenLangLabel()}</span>
            <Icon name="globe" size={18} />
            <select value={props.screen} onChange={(e) => props.setScreen(e.target.value as ScreenLang)} data-testid="top-lang" aria-label={screenLangLabel()}>
              {(["en", "hi", "mr"] as ScreenLang[]).map((x) => <option key={x} value={x}>{SHORT[x]}</option>)}
            </select>
            <Icon name="down" size={16} className="caret" />
          </label>
        </header>

        {(mode === "demo" || muted || note || (p && tab !== "today")) && (
          <div className="v4-status" role="status">
            {mode === "demo" && (
              <div className="v4-banner" data-testid="demo-bar"><Icon name="sparkle" /><p>{tr({ en: "Demo diary: sample records.", hi: "Demo diary: sample records.", mr: "डेमो वही: नमुना नोंदी." })}</p>
                <button className="v4-text-btn" onClick={() => void props.switchMode("real")} data-testid="leave-demo">{tr({ en: "My diary", hi: "Meri diary", mr: "माझी वही" })}</button></div>
            )}
            {muted && <div className="v4-banner"><Icon name="mute" /><p>{stripIcons(t("muted"))}</p><button className="v4-text-btn" onClick={() => setMute(false)} data-testid="unmute">{tr({ en: "Turn on", hi: "Chalu karo", mr: "चालू करा" })}</button></div>}
            {p && tab !== "today" && <div className="v4-banner"><Icon name="clock" /><p>{tr({ en: "An entry is waiting for your OK.", hi: "Ek entry aapki haan ka intezaar kar rahi hai.", mr: "एक नोंद तुमच्या होकाराची वाट पाहत आहे." })}</p><a className="v4-text-btn" href="#/">{tr({ en: "Open", hi: "Kholo", mr: "उघडा" })}</a></div>}
            {note && <p className="v4-note" data-testid="notice"><Icon name="info" />{note}</p>}
          </div>
        )}

        <main id="main" tabIndex={-1}>
          {page ?? (
            <>
              {showConvo && <Conversation convo={convo} households={households} l={l} typing={typing} setTyping={setTyping} onClose={() => setClosedTurn(lastApp?.id ?? null)} />}
              <Today worker={props.worker} households={households} mode={mode} switchMode={props.switchMode} submit={(q) => { setClosedTurn(null); convo.submitText(q); }} />
            </>
          )}
        </main>
      </div>

      <nav className="v4-nav" aria-label={tr({ en: "Main", hi: "Mukhya", mr: "मुख्य" })}>
        <div className="v4-nav-inner">
          {TABS.slice(0, 2).map((x) => <TabLink key={x.id} x={x} on={tab === x.id} />)}
          <div className="v4-nav-mic">
            <Mic state={micState} onTap={onMic} onLongPress={() => { props.quietNav("#/"); setTyping(true); }} activity={convo.interim} />
            <span className="v4-mic-label" aria-live="polite" data-testid="mic-state">{micLabel(micState)}</span>
          </div>
          {TABS.slice(2).map((x) => <TabLink key={x.id} x={x} on={tab === x.id} />)}
        </div>
      </nav>
    </div>
  );
}

function TabLink({ x, on }: { x: (typeof TABS)[number]; on: boolean }) {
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
      <a className="v4-back" href="#/"><Icon name="left" />{tr({ en: "Back", hi: "Peeche", mr: "मागे" })}</a>
      <h1>{tr({ en: "Change the entry", hi: "Entry badliye", mr: "नोंद बदला" })}</h1>
      <div className="v4-card">
        {p.batch ? <BatchReview key={p.batch.id} convo={convo} />
          : p.kind === "ledger" ? <LedgerCard convo={convo} households={households} />
            : p.kind === "salary" ? <SalaryCard convo={convo} households={households} />
              : <DraftCard convo={convo} households={households} />}
      </div>
    </div>
  );
}

/** More: language, voice, typing, the pod, the demo, settings. */
function More(props: ShellProps & { onType: () => void }) {
  const { convo, mode, screen, setScreen, muted, setMute } = props;
  const voice = useVoiceStatus();
  const real = props.households.filter((h) => !h.demo && h.role !== "person").length;
  const natural = voice.sarvam && voice.best;
  return (
    <div className="v4-page" data-testid="menu">
      <h1>{tr({ en: "More", hi: "Aur", mr: "अधिक" })}</h1>

      <p className="v4-group-title">{tr({ en: "Language", hi: "Bhasha", mr: "भाषा" })}</p>
      <div className="v4-group">
        <label className="v4-item">
          <KindBadge kind="none" />
          <span className="v4-item-main">{tr({ en: "Screen text", hi: "Screen ke akshar", mr: "पडद्यावरची अक्षरे" })}<small>{tr({ en: "What you read", hi: "Jo aap padhti hain", mr: "तुम्ही जे वाचता" })}</small></span>
          <select value={screen} onChange={(e) => setScreen(e.target.value as ScreenLang)} data-testid="screen-lang">
            {(["en", "hi", "mr"] as ScreenLang[]).map((x) => <option key={x} value={x}>{SCREEN_LANG_LONG[x]}</option>)}
          </select>
        </label>
        <label className="v4-item">
          <KindBadge kind="work" />
          <span className="v4-item-main">{tr({ en: "I speak", hi: "Main bolti hoon", mr: "मी बोलते" })}<small>{tr({ en: "The app answers in the language you speak", hi: "App usi bhasha mein jawab dega jo aap bolengi", mr: "तुम्ही ज्या भाषेत बोलाल त्याच भाषेत ॲप उत्तर देईल" })}</small></span>
          <select value={convo.micAuto ? "auto" : convo.micLang} onChange={(e) => convo.chooseMicLang(e.target.value as ScreenLang | "auto")} data-testid="mic-lang">
            <option value="auto">{tr({ en: "Any (detect)", hi: "Koi bhi (pehchane)", mr: "कोणतीही (ओळखा)" })}</option>
            <option value="hi">हिंदी</option><option value="mr">मराठी</option><option value="en">English</option>
          </select>
        </label>
      </div>

      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="voice-status">
          <span className={`kind-badge ${natural ? "tone-in" : "tone-owed"}`} style={{ width: 40, height: 40 }}><Icon name="speaker" size={20} /></span>
          <span className="v4-item-main">
            {natural ? tr({ en: "Natural voice (Sarvam) is on", hi: "Asli awaaz (Sarvam) chalu hai", mr: "नैसर्गिक आवाज (Sarvam) चालू आहे" }) : tr({ en: "Using the phone's own voice", hi: "Phone ki apni awaaz chal rahi hai", mr: "फोनचा स्वतःचा आवाज वापरत आहे" })}
            <small className={natural ? "v4-status-ok" : "v4-status-warn"}>{natural ? tr({ en: "Best mode", hi: "Best mode", mr: "Best mode" })
              : !voice.sarvam ? tr({ en: "No Sarvam key on this phone. Tap to add it.", hi: "Is phone par Sarvam key nahi hai. Jodne ke liye dabaiye.", mr: "या फोनवर Sarvam key नाही. जोडण्यासाठी दाबा." })
                : tr({ en: "Low cost mode. Tap to switch to Best.", hi: "Low cost mode. Best ke liye dabaiye.", mr: "Low cost mode. Best साठी दाबा." })}</small>
          </span>
          <Icon name="right" className="chev" />
        </a>
        <button className="v4-item" onClick={() => setMute(!muted)} data-testid="menu-mute" aria-pressed={muted}>
          <KindBadge kind={muted ? "none" : "work"} />
          <span className="v4-item-main">{muted ? tr({ en: "Voice is off", hi: "Awaaz band hai", mr: "आवाज बंद आहे" }) : tr({ en: "Voice is on", hi: "Awaaz chalu hai", mr: "आवाज चालू आहे" })}<small>{muted ? tr({ en: "Tap to turn on", hi: "Chalu karne ke liye dabaiye", mr: "चालू करायला दाबा" }) : tr({ en: "Tap to turn off", hi: "Band karne ke liye dabaiye", mr: "बंद करायला दाबा" })}</small></span>
          <Icon name={muted ? "mute" : "speaker"} className="chev" />
        </button>
      </div>

      <p className="v4-group-title">{tr({ en: "Other ways", hi: "Aur tareeke", mr: "इतर मार्ग" })}</p>
      <div className="v4-group">
        <button className="v4-item" onClick={props.onType} data-testid="menu-type"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="keyboard" size={20} /></span><span className="v4-item-main">{tr({ en: "Type instead of speaking", hi: "Bolne ki jagah likhiye", mr: "बोलण्याऐवजी लिहा" })}</span><Icon name="right" className="chev" /></button>
        <a className="v4-item" href="#/records" data-testid="menu-records"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="list" size={20} /></span><span className="v4-item-main">{tr({ en: "All entries", hi: "Saari entries", mr: "सर्व नोंदी" })}</span><Icon name="right" className="chev" /></a>
        <button className="v4-item" data-testid="menu-add-jobs" onClick={() => { convo.editBatch({ id: uid("job"), date: iso(new Date()), raw: "", language: convo.micLang, rows: [emptyJob()] }); window.location.hash = "#/draft"; }}>
          <span className="kind-badge tone-in" style={{ width: 40, height: 40 }}><Icon name="wrench" size={20} /></span><span className="v4-item-main">{tr({ en: "Add jobs by hand", hi: "Kaam haath se jodiye", mr: "कामे हाताने जोडा" })}</span><Icon name="right" className="chev" /></button>
        <a className="v4-item" href="#/pod" data-testid="menu-pod"><span className="kind-badge tone-brand" style={{ width: 40, height: 40 }}><Icon name="bluetooth" size={20} /></span><span className="v4-item-main">{tr({ en: "Echo Pod (Bluetooth mic)", hi: "Echo Pod (Bluetooth mic)", mr: "Echo Pod (ब्लूटूथ माइक)" })}</span><Icon name="right" className="chev" /></a>
        <button className="v4-item" onClick={() => void props.switchMode(mode === "demo" ? "real" : "demo")} data-testid={mode === "demo" ? "menu-leave-demo" : "try-demo"}>
          <span className="kind-badge tone-owed" style={{ width: 40, height: 40 }}><Icon name="sparkle" size={20} /></span>
          <span className="v4-item-main">{mode === "demo" ? tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत" }) : tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा" })}<small>{mode === "demo" ? "" : tr({ en: "Sample records, your diary is not touched", hi: "Sample records, aapki diary nahi badlegi", mr: "नमुना नोंदी, तुमची वही बदलत नाही" })}</small></span>
          <Icon name="right" className="chev" /></button>
      </div>

      <p className="v4-group-title">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/settings" data-testid="menu-settings"><span className="kind-badge tone-muted" style={{ width: 40, height: 40 }}><Icon name="settings" size={20} /></span><span className="v4-item-main">{tr({ en: "Settings", hi: "Settings", mr: "सेटिंग्ज" })}<small>{tr({ en: `Name, houses (${real}), backup, keys`, hi: `Naam, ghar (${real}), backup, keys`, mr: `नाव, घरं (${real}), बॅकअप, keys` })}</small></span><Icon name="right" className="chev" /></a>
      </div>
      <p className="ob-fine" style={{ display: "flex", justifyContent: "center", gap: 6 }}><Icon name="lock" size={16} />{stripIcons(t("privacy"))}</p>
    </div>
  );
}
