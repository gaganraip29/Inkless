import { useEffect, useRef, useState } from "react";
import { baseOf, isUiChoice, SCREEN_LANGS } from "./lib/langs";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getWorker, saveWorker } from "./lib/db";
import type { ScreenLang, UiChoice, Worker } from "./lib/types";
import { useConversation } from "./useConversation";
import { Onboarding } from "./components/Onboarding";
import { Houses } from "./v4/Houses";
import { Money } from "./v4/Money";
import { RecordsPage } from "./v4/RecordsPage";
import { SettingsPage } from "./v4/SettingsPage";
import { Home } from "./components/Home";
import { Settings } from "./components/Settings";
import { TestBench } from "./components/TestBench";
import { TestLab } from "./components/TestLab";
import { LabStrip } from "./components/LabStrip";
import { Records } from "./components/Records";
import { People } from "./components/People";
import { Overview } from "./components/Overview";
import { getUi, getUiChoice, resolveScreenLang, SCREEN_LANG_LABEL, setUiChoice, t, tr } from "./lib/i18n";
import { getSession, onSession } from "./lib/cloud";
import { startAutoSync } from "./lib/sync";
import { setCloudVoice, setMuted, setSavedVoice } from "./lib/speech";
import { getKeys, sarvamAudio, sarvamSavedAudio } from "./lib/upgrades";
import { onQualityChange, plan } from "./lib/quality";
import { enterDemo, getMode, leaveDemo, type Mode } from "./lib/demo";
import { addProfile, deleteProfile, listProfiles, needsPicker, openActiveProfile, openProfile, syncProfile, type Profile } from "./lib/profiles";
import { ProfilePicker } from "./v4/Profiles";
import { parseQuery } from "./lib/records";
import { getShell } from "./lib/shell";
import { V4Shell } from "./v4/Shell";
import { usePodBridge } from "./native/pod";
import { PodPanel } from "./components/PodPanel";
import { V4Frame } from "./v4/Frame";

const SHELL = getShell();

function useHashRoute(): string {
  const [hash, setHash] = useState(() => window.location.hash.replace(/^#/, "") || "/");
  useEffect(() => {
    const on = () => {
      setHash(window.location.hash.replace(/^#/, "") || "/");
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return hash;
}

function useOnline(): boolean {
  const [on, setOn] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const up = () => setOn(true);
    const down = () => setOn(false);
    window.addEventListener("online", up);
    window.addEventListener("offline", down);
    return () => { window.removeEventListener("online", up); window.removeEventListener("offline", down); };
  }, []);
  return on;
}

const NAV = [
  { path: "/", icon: "🎤", label: { en: "Assistant", hi: "Sahayak", mr: "सहाय्यक", kn: "ಸಹಾಯಕ", ta: "உதவியாளர்", te: "సహాయకుడు" }, testid: "nav-assistant" },
  { path: "/records", icon: "📜", label: { en: "Records", hi: "Records", mr: "नोंदी", kn: "ದಾಖಲೆಗಳು", ta: "பதிவுகள்", te: "రికార్డులు" }, testid: "nav-records" },
  { path: "/people", icon: "👥", label: { en: "People & jobs", hi: "Log, kaam", mr: "लोक, कामे", kn: "ಜನರು ಮತ್ತು ಕೆಲಸಗಳು", ta: "ஆட்கள் & வேலைகள்", te: "వ్యక్తులు & పనులు" }, testid: "nav-people" },
  { path: "/overview", icon: "📊", label: { en: "Overview", hi: "Saransh", mr: "आढावा", kn: "ಸಾರಾಂಶ", ta: "சுருக்கம்", te: "సారాంశం" }, testid: "nav-overview" },
];

export default function App() {
  const route = useHashRoute();
  const [worker, setWorker] = useState<Worker | null | undefined>(undefined);
  const [muted, setMute] = useState(false);
  const [screen, setScreenState] = useState<ScreenLang>(getUi());
  // What the screen shows: one of the six full languages, or a newer screen-only one (Bengali, Gujarati…)
  // that is drawn over English. `screen` is always the full language underneath.
  const [choice, setChoiceState] = useState<UiChoice>(getUiChoice());
  const [signedIn, setSignedIn] = useState(() => !!getSession());
  const [mode, setModeState] = useState<Mode | null>(null);
  const [justOnboarded, setJustOnboarded] = useState(false);
  // OTT-style profiles: one kind of work each, each with its own diary. "Who's using?" first when there are several.
  const [profile, setProfile] = useState<Profile>(() => openActiveProfile());
  const [picking, setPicking] = useState(() => needsPicker());

  const setChoice = (c: UiChoice) => {
    void setUiChoice(c).then(() => {
      const base = baseOf(c);
      setScreenState(base);
      setChoiceState(c); // re-renders in place: drafts, typed amounts and open forms are kept
      if (worker && mode === "real" && (worker.screen_language !== base || (worker.ui_choice ?? worker.screen_language) !== c)) {
        const w = { ...worker, screen_language: base, ui_choice: c };
        setWorker(w);
        void saveWorker(w);
      }
    });
  };
  const setScreen = (v: ScreenLang) => setChoice(v);

  /** Reads the open profile's diary: her worker record, her screen language, the demo if it was open. */
  const load = async () => {
    const w = await getWorker();
    if (w) {
      const p = syncProfile(w);
      if (p) setProfile(p); // the chip shows the kind of work at once
      const c = isUiChoice(w.ui_choice) ? w.ui_choice : resolveScreenLang(w.screen_language, w.language);
      await setUiChoice(c);
      setScreenState(baseOf(c));
      setChoiceState(c);
    }
    setWorker(w);
    if (w && getMode() === "demo") await enterDemo(w);
    setModeState(w ? getMode() : "real");
  };
  useEffect(() => { if (!picking) void load(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // Her kind of work or name changed (My work, a pull from the cloud): the profile's tile follows.
  useEffect(() => { if (!worker) return; const p = syncProfile(worker, profile.id); if (p) setProfile(p); }, [worker, profile.id]);

  /** Opens a profile's diary in place (no reload: the Echo Pod stays connected). */
  const pickProfile = async (p: Profile) => {
    if (getMode() === "demo") leaveDemo();
    const next = openProfile(p.id);
    setPicking(false);
    setJustOnboarded(false);
    if (next.id !== profile.id || worker === undefined) {
      setWorker(undefined);
      setModeState(null);
      setProfile(next);
      await load();
    }
    window.location.hash = "#/";
  };
  const [spokenBefore, setSpokenBefore] = useState<ScreenLang | null>(null);
  const addNewProfile = () => { setSpokenBefore(worker?.language ?? spokenBefore); void pickProfile(addProfile()); };
  /** Setup of a new profile closed with "Cancel": the empty profile goes, back to the list. */
  const cancelNewProfile = async () => {
    const id = profile.id;
    setWorker(undefined);
    setModeState(null);
    setProfile(openProfile("main"));
    await deleteProfile(id);
    setPicking(true);
  };
  useEffect(() => { setMuted(muted); }, [muted]);
  useEffect(() => onSession((s) => setSignedIn(!!s)), []);
  // Logged in: copy the diary to the server every minute, when the net comes back and when the app is put away.
  // A pull that brought changes may have changed her name or work, so the worker is read again.
  const hasWorker = !!worker;
  useEffect(() => {
    if (!signedIn || mode !== "real" || !hasWorker || profile.id !== "main") return; // only the first profile goes online
    return startAutoSync((r) => { if (r.ok && r.pulled > 0) void getWorker().then((w) => { if (w) setWorker(w); }); });
  }, [signedIn, mode, hasWorker, profile.id]);
  useEffect(() => {
    // Sarvam's voice in Best mode; Low cost speaks with the phone's own (free) voice.
    const apply = () => getKeys().then((k) => {
      setCloudVoice(k.sarvam && plan().cloudVoice ? (text, l, signal) => sarvamAudio(text, l, k, signal) : null);
      // Clips already on the phone play in every mode and with no internet: they cost nothing more.
      setSavedVoice(k.sarvam ? (text, l) => sarvamSavedAudio(text, l, k) : null);
    });
    void apply();
    return onQualityChange(() => void apply());
    // signedIn: logging in during setup switches to Sarvam's voice at once (it stayed on the phone voice until
    // she changed page, so the voice changed in the middle of the first conversation).
  }, [route, mode, signedIn]);

  if (picking || (route.startsWith("/profiles") && worker)) {
    return (
      <V4Frame>
        <ProfilePicker current={picking ? undefined : profile.id} onPick={(p) => void pickProfile(p)} onAdd={addNewProfile}
          onClose={picking ? undefined : () => { window.location.hash = "#/menu"; }} />
      </V4Frame>
    );
  }
  if (worker === undefined || mode === null) return <div className="boot">…</div>;
  if (route.startsWith("/bench")) return <TestBench households={[]} />;
  if (route.startsWith("/lab")) return <TestLab />; // Test lab (admin), also Settings -> Advanced
  if (!worker) {
    const added = profile.id !== "main";
    const ob = <Onboarding key={profile.id} screen={choice} onScreen={setChoice} added={added} spokenBefore={added ? spokenBefore : null} onCancel={added ? () => void cancelNewProfile() : undefined}
      onDone={(w) => { const p = syncProfile(w, profile.id); if (p) setProfile(p); setWorker(w); setModeState("real"); setJustOnboarded(true); }} />;
    return SHELL === "v4" ? <V4Frame>{ob}</V4Frame> : ob;
  }

  const switchMode = async (m: Mode) => {
    if (m === "demo") await enterDemo(worker);
    else leaveDemo();
    setModeState(m);
    window.location.hash = "#/";
  };

  return (
    <>
      <Diary key={`${mode}:${profile.id}`} mode={mode} profile={profile} worker={worker} setWorker={setWorker} route={route} screen={screen} setScreen={setScreen}
        choice={choice} setChoice={setChoice} muted={muted} setMute={setMute} switchMode={switchMode} welcome={justOnboarded}
        onPickProfile={async (id) => { const p = listProfiles().find((x) => x.id === id); if (p) await pickProfile(p); }} onAddProfile={addNewProfile} />
      <LabStrip />
    </>
  );
}

/** Everything that reads the database. Keyed by mode, so the demo and the real diary never share live queries. */
function Diary({ mode, profile, worker, setWorker, route, screen, setScreen, choice, setChoice, muted, setMute, switchMode, welcome, onPickProfile, onAddProfile }: {
  onPickProfile: (id: string) => Promise<void>; onAddProfile: () => void;
  mode: Mode; profile: Profile; worker: Worker; setWorker: (w: Worker) => void; route: string; screen: ScreenLang; setScreen: (s: ScreenLang) => void;
  choice: UiChoice; setChoice: (c: UiChoice) => void;
  muted: boolean; setMute: (m: boolean) => void; switchMode: (m: Mode) => Promise<void>; welcome: boolean;
}) {
  const online = useOnline();
  const households = useLiveQuery(() => db.households.orderBy("display_name").toArray(), [], []);
  // Voice commands may change the page or mute the voice ("records dikhao", "chup").
  // The screen language only changes what she reads. The mic and the voice follow what she SPEAKS:
  // every reply is in the language of her last sentence (detected per sentence), whatever the screen shows.
  // Each profile (and the demo) keeps its own conversation: a half-said entry never follows her into another diary.
  const convo = useConversation(worker.language, households, `${mode}:${profile.id}`, {
    screen,
    navigate: (hash) => { window.location.hash = hash; },
    setMuted: setMute,
    // The voice runs the app too ("screen Hindi mein karo", "tuition wala profile kholo", "demo dikhao").
    setScreen: (l) => setChoice(l),
    pickProfile: onPickProfile,
    addProfile: onAddProfile,
    switchMode,
    mode,
  });
  // The Echo Pod (Bluetooth mic, Android app): its speech goes into this same conversation.
  const pod = usePodBridge(convo, screen);
  const path = route.split("?")[0];
  const query = parseQuery(route);
  useEffect(() => { if (welcome && mode === "real") convo.welcome(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  // Leaving a screen stops anything being said or heard (the draft itself is kept).
  const first = useRef(true);
  const quiet = useRef(false);
  const quietNav = (hash: string) => { if (window.location.hash !== hash) { quiet.current = true; window.location.hash = hash; } };
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    // A page opened by voice is announced and the hands-free session goes on; a tap stops everything.
    if (quiet.current) quiet.current = false;
    else if (!convo.consumeVoiceAction("nav")) convo.interrupt();
    // Move focus to the new page's heading so a screen reader (and the keyboard) starts there.
    setTimeout(() => {
      const target = (document.querySelector(".v4-sheet.open h1") ?? document.querySelector("main h1") ?? document.querySelector("main")) as HTMLElement | null;
      if (target) { if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1"); target.focus({ preventScroll: true }); }
    }, 80);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [path]);
  useEffect(() => { if (muted && !convo.consumeVoiceAction("mute")) convo.interrupt(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [muted]);

  let page;
  let active = "/";
  const v4 = SHELL === "v4";
  if (path.startsWith("/records")) { active = "/records"; page = v4 ? <RecordsPage query={query} /> : <Records query={query} />; }
  else if (path.startsWith("/people") || path.startsWith("/house/")) {
    active = "/people";
    const raw = path.startsWith("/house/") ? decodeURIComponent(path.slice(7)) : path.length > 8 ? path.slice(8) : null;
    const sel = raw && !raw.startsWith("job/") ? decodeURIComponent(raw) : raw;
    page = v4 ? <Houses sel={sel} worker={worker} households={households} say={convo.say} /> : <People sel={sel} worker={worker} households={households} say={convo.say} />;
  } else if (path.startsWith("/overview")) { active = "/overview"; page = v4 ? <Money query={query} worker={worker} /> : <Overview query={query} />; }
  else if (path.startsWith("/settings")) {
    active = "/settings";
    const sp = { worker, households, onWorker: setWorker, screen, onScreen: setScreen, onDemo: () => void switchMode("demo"), demo: mode === "demo" };
    page = v4 ? <SettingsPage {...sp} /> : <Settings {...sp} />;
  }
  else if (path.startsWith("/pod")) { active = "/pod"; page = <PodPanel native={pod.native} state={pod.state} speech={pod.speech} />; }
  else if (SHELL !== "v4") page = <Home convo={convo} worker={worker} households={households} online={online} demo={mode === "demo"} />;
  if (SHELL === "v4") {
    return (
      <V4Shell convo={convo} worker={worker} profile={profile} households={households} online={online} mode={mode} path={path}
        sheetPage={active === "/" ? null : page} screen={screen} setScreen={setScreen} choice={choice} setChoice={setChoice} onWorker={setWorker} muted={muted} setMute={setMute}
        switchMode={switchMode} quietNav={quietNav} pod={pod.state} />
    );
  }
  const pendingDot = !!convo.pending && active !== "/";

  return (
    <div className={`shell mode-${mode}`}>
      <a className="skip-link" href="#main">{tr({ en: "Skip to content", hi: "Content par jaayein", mr: "मजकुराकडे जा", kn: "ವಿಷಯಕ್ಕೆ ಹೋಗಿ", ta: "உள்ளடக்கத்திற்குச் செல்லவும்", te: "విషయానికి వెళ్ళండి" })}</a>
      <header className="topbar">
        <a href="#/" className="brand" aria-label={t("appName")}>
          <span className="logo" aria-hidden>📒</span>
          <span><strong>{t("appName")}</strong>{screen === "mr" && <small>Mera Hisaab</small>}</span>
        </a>
        <div className="topbar-actions">
          {mode === "real"
            ? <button className="pill-btn" onClick={() => void switchMode("demo")} data-testid="try-demo">🧪 {tr({ en: "Try demo", hi: "Demo dekho", mr: "डेमो पाहा", kn: "ಡೆಮೊ ನೋಡಿ", ta: "டெமோ பாருங்கள்", te: "డెమో చూడండి" })}</button>
            : null}
          <label className="lang-select">
            <span className="sr-only">{t("screenLang")}</span>
            <select value={screen} onChange={(e) => setScreen(e.target.value as ScreenLang)} data-testid="screen-lang" aria-label={t("screenLang")}>
              {SCREEN_LANGS.map((l) => <option key={l} value={l}>{SCREEN_LANG_LABEL[l]}</option>)}
            </select>
          </label>
          <button className={`icon-btn ${muted ? "is-muted" : ""}`} aria-pressed={muted} aria-label={muted ? t("unmute") : t("mute")} onClick={() => setMute(!muted)} data-testid="mute">
            <span aria-hidden>{muted ? "🔇" : "🔊"}</span>
          </button>
          <a className={`icon-btn ${active === "/settings" ? "on" : ""}`} href="#/settings" aria-label={t("settings")} aria-current={active === "/settings" ? "page" : undefined}><span aria-hidden>⚙️</span></a>
        </div>
      </header>
      {mode === "demo" && (
        <div className="demo-bar" role="status" data-testid="demo-bar">
          <span>🧪 <strong>{tr({ en: "Demo diary", hi: "Demo diary", mr: "डेमो वही", kn: "ಡೆಮೊ ಡೈರಿ", ta: "டெமோ டைரி", te: "డెమో డైరీ" })}</strong> — {tr({ en: "sample records; your real diary is untouched.", hi: "sample records; aapki asli diary pe asar nahi.", mr: "नमुना नोंदी; तुमची खरी वही बदलत नाही.", kn: "ಮಾದರಿ ದಾಖಲೆಗಳು; ನಿಮ್ಮ ನಿಜವಾದ ಡೈರಿ ಹಾಗೇ ಇದೆ.", ta: "மாதிரி பதிவுகள்; உங்கள் உண்மையான டைரி மாறவில்லை.", te: "నమూనా రికార్డులు; మీ అసలు డైరీ అలాగే ఉంది." })}</span>
          <button className="small-btn primary" onClick={() => void switchMode("real")} data-testid="leave-demo">← {tr({ en: "Back to my diary", hi: "Apni diary par wapas", mr: "माझ्या वहीत परत", kn: "ನನ್ನ ಡೈರಿಗೆ ಹಿಂತಿರುಗಿ", ta: "என் டைரிக்குத் திரும்பு", te: "నా డైరీకి తిరిగి వెళ్ళు" })}</button>
        </div>
      )}
      {!online && <div className="offline-bar" role="status">📴 {t("offline")}</div>}
      {muted && <div className="muted-bar" role="status">🔇 {t("muted")}</div>}
      <nav className="nav" aria-label={tr({ en: "Main", hi: "Mukhya", mr: "मुख्य", kn: "ಮುಖ್ಯ", ta: "முதன்மை", te: "ముఖ్యం" })}>
        {NAV.map((n) => (
          <a key={n.path} href={`#${n.path}`} className={`nav-item ${active === n.path ? "on" : ""}`} aria-current={active === n.path ? "page" : undefined} data-testid={n.testid}>
            <span className="nav-icon" aria-hidden>{n.icon}</span>
            <span className="nav-label">{tr(n.label)}</span>
            {n.path === "/" && pendingDot && <span className="nav-dot" aria-label={tr({ en: "draft waiting", hi: "entry baaki", mr: "नोंद बाकी", kn: "ಉಳಿಸಲು ಕಾಯುತ್ತಿದೆ", ta: "சேமிக்கக் காத்திருக்கிறது", te: "సేవ్ చేయడానికి వేచి ఉంది" })} />}
          </a>
        ))}
      </nav>
      {active !== "/" && (
        // The mic is reachable from every page, so a hands-free session can start or continue anywhere.
        <button className={`float-mic ${convo.phase} ${convo.session ? "in-session" : ""}`} onClick={convo.toggleMic} data-testid="float-mic"
          aria-label={convo.phase === "listening" ? t("listening") : t("tapToSpeak")}>
          <span aria-hidden>{convo.phase === "listening" ? "⏹" : convo.phase === "speaking" ? "🔊" : "🎤"}</span>
          <span className="float-mic-label">{convo.phase === "listening" ? t("listening") : convo.phase === "speaking" ? t("speaking") : t("tapToSpeak")}</span>
        </button>
      )}
      {convo.session && (
        <div className="session-pill" role="status" data-testid="session-pill">
          <span>🎙 {tr({ en: "Hands-free on — say “bas” to stop", hi: "Hands-free chalu — rokne ke liye “bas” boliye", mr: "हँड्स-फ्री चालू — थांबवायला “बस” म्हणा", kn: "ಕೈ ಬಳಸದೆ ಮಾತು ಆನ್ — ನಿಲ್ಲಿಸಲು “ಸಾಕು” ಎನ್ನಿ", ta: "கை இல்லாமல் பேசும் முறை ஆன் — நிறுத்த “போதும்” என்று சொல்லுங்கள்", te: "చేతులు లేకుండా మాట్లాడడం ఆన్ — ఆపడానికి “చాలు” అనండి" })}</span>
          <button className="small-btn" onClick={convo.endSession} data-testid="end-session">{tr({ en: "Stop", hi: "Roko", mr: "थांबवा", kn: "ನಿಲ್ಲಿಸಿ", ta: "நிறுத்து", te: "ఆపు" })}</button>
        </div>
      )}
      <main id="main" tabIndex={-1} className={`page page-${active.slice(1) || "assistant"}`}>{page}</main>
      <footer className="foot">{t("privacy")}</footer>
    </div>
  );
}
