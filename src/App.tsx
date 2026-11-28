import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getWorker } from "./lib/db";
import type { Worker } from "./lib/types";
import { useConversation } from "./useConversation";
import { Onboarding } from "./components/Onboarding";
import { Home } from "./components/Home";
import { HouseholdPage } from "./components/HouseholdPage";
import { Settings } from "./components/Settings";
import { TestBench } from "./components/TestBench";
import { getUi, setUi, t, type UiLang } from "./lib/i18n";
import { setMuted, setNeuralTTS } from "./lib/speech";
import { getKeys, sarvamSpeak } from "./lib/upgrades";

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

export default function App() {
  const route = useHashRoute();
  const [worker, setWorker] = useState<Worker | null | undefined>(undefined);
  const [muted, setMute] = useState(false);
  const [ui, setUiState] = useState<UiLang>(getUi());
  const toggleUi = () => { const v: UiLang = ui === "en" ? "native" : "en"; setUi(v); setUiState(v); };
  const households = useLiveQuery(() => db.households.orderBy("display_name").toArray(), [], []);
  const entries = useLiveQuery(() => db.entries.toArray(), [], []);
  const convo = useConversation(worker ?? null, households, entries);

  useEffect(() => {
    getWorker().then((w) => setWorker(w));
  }, []);
  useEffect(() => setMuted(muted), [muted]);
  // With a Sarvam key, read-back uses a natural neural voice instead of the phone's built-in one.
  useEffect(() => {
    getKeys().then((k) => setNeuralTTS(k.sarvam ? (text, l) => sarvamSpeak(text, l, k) : null));
  }, [route]);
  useEffect(() => {
    if (worker) document.documentElement.lang = worker.language === "hi" ? "hi" : "mr";
  }, [worker]);

  if (worker === undefined) return <div className="boot">…</div>;

  // The test bench needs no setup, so an evaluator can open #/bench straight away.
  if (route.startsWith("/bench")) return <TestBench households={households} />;

  if (!worker) return <Onboarding onDone={(w) => { setWorker(w); setTimeout(() => convo.welcome(), 50); }} />;

  const lang = worker.language;
  let page;
  if (route.startsWith("/house/")) {
    const id = decodeURIComponent(route.slice("/house/".length));
    page = <HouseholdPage id={id} worker={worker} households={households} entries={entries} say={convo.say} />;
  } else if (route.startsWith("/settings")) {
    page = <Settings worker={worker} households={households} onWorker={setWorker} />;
  } else {
    page = <Home convo={convo} worker={worker} households={households} entries={entries} />;
  }

  return (
    <div className="app">
      <header className="topbar">
        <a href="#/" className="brand" aria-label="Home">
          <span className="logo" aria-hidden>📒</span>
          <span>
            <strong>{t("appName", lang)}</strong>
            <small>Mera Hisaab</small>
          </span>
        </a>
        <div className="topbar-actions">
          <button className="icon-btn ui-toggle" onClick={toggleUi} data-testid="ui-toggle"
            aria-label={ui === "en" ? "Switch interface to Hindi/Marathi" : "Switch interface to English"}
            title={ui === "en" ? "Interface: English (tap for हिंदी)" : "Interface: हिंदी/मराठी (tap for English)"}>
            {ui === "en" ? "हिं" : "EN"}
          </button>
          <button className="icon-btn" aria-label={muted ? "Unmute voice" : "Mute voice"} onClick={() => setMute(!muted)}>
            {muted ? "🔇" : "🔊"}
          </button>
          <a className="icon-btn" href="#/settings" aria-label="Settings">⚙️</a>
        </div>
      </header>
      <main key={ui}>{page}</main>
      <footer className="foot">{t("privacy", lang)}</footer>
    </div>
  );
}
