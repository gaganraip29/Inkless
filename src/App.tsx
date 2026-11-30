import { useEffect, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db, getWorker, saveWorker } from "./lib/db";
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
  /** One choice controls everything: screen text, the language the app listens in, and the voice that answers. */
  const chooseLanguage = async (code: "en" | "hi" | "mr", w: Worker | null = worker ?? null) => {
    const v: UiLang = code === "en" ? "en" : "native";
    setUi(v);
    setUiState(v);
    if (w && code !== "en" && w.language !== code) {
      const nw = { ...w, language: code };
      await saveWorker(nw);
      setWorker(nw);
    }
  };
  const current: "en" | "hi" | "mr" = ui === "en" ? "en" : worker?.language ?? "hi";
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

  if (!worker) return <Onboarding onDone={(w, code) => { setWorker(w); void chooseLanguage(code, w); setTimeout(() => convo.welcome(), 50); }} />;

  const lang = worker.language;
  let page;
  if (route.startsWith("/house/")) {
    const id = decodeURIComponent(route.slice("/house/".length));
    page = <HouseholdPage id={id} worker={worker} households={households} entries={entries} say={convo.say} />;
  } else if (route.startsWith("/settings")) {
    page = <Settings worker={worker} households={households} onWorker={setWorker} current={current} onLanguage={(c) => void chooseLanguage(c)} />;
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
          <div className="lang-switch" role="group" aria-label="Language" data-testid="ui-toggle">
            {(["en", "hi", "mr"] as const).map((c) => (
              <button key={c} className={current === c ? "on" : ""} aria-pressed={current === c}
                data-testid={`lang-${c}`} onClick={() => void chooseLanguage(c)}
                title={c === "en" ? "English: screen, listening and voice" : c === "hi" ? "हिंदी: स्क्रीन, सुनना और आवाज़" : "मराठी: स्क्रीन, ऐकणं आणि आवाज"}>
                {c === "en" ? "EN" : c === "hi" ? "हिं" : "मरा"}
              </button>
            ))}
          </div>
          <button className="icon-btn" aria-label={muted ? "Unmute voice" : "Mute voice"} onClick={() => setMute(!muted)}>
            {muted ? "🔇" : "🔊"}
          </button>
          <a className="icon-btn" href="#/settings" aria-label="Settings">⚙️</a>
        </div>
      </header>
      <main key={current}>{page}</main>
      <footer className="foot">{t("privacy", lang)}</footer>
    </div>
  );
}
