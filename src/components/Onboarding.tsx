import { useState } from "react";
import { firstRun } from "../lib/db";
import type { Lang, ScreenLang, Worker } from "../lib/types";
import { SCREEN_LANG_LABEL, t } from "../lib/i18n";
import { TestVoice } from "./TestVoice";

// First use: spoken language + screen language (independent), an optional voice test, then Start.
// No sample households are added; the first real one is added on Home (by voice or by hand),
// and sample data is only ever loaded through an explicit "Try a demo".
export function Onboarding({ screen, onScreen, onDone }: { screen: ScreenLang; onScreen: (s: ScreenLang) => void; onDone: (w: Worker) => void }) {
  const [spoken, setSpoken] = useState<Lang | null>(null);
  const [busy, setBusy] = useState(false);
  const pickSpoken = (l: Lang) => {
    setSpoken(l);
    // A sensible default the worker can change right below: Marathi speakers usually read Marathi.
    if (l === "mr" && screen === "hi") onScreen("mr");
    if (l === "hi" && screen === "mr") onScreen("hi");
  };
  const start = async () => {
    if (!spoken) return;
    setBusy(true);
    onDone(await firstRun(spoken, screen));
  };
  return (
    <div className="onboard">
      <div className="onboard-hero">
        <div className="onboard-logo" aria-hidden>📒🎤</div>
        <h1>{screen === "mr" ? "माझा हिशोब" : "मेरा हिसाब"}</h1>
        <p className="onboard-sub">Mera Hisaab — {t("tagline")}</p>
      </div>

      <p className="onboard-q">{t("chooseSpoken")} · अपनी भाषा चुनिए · तुमची भाषा निवडा</p>
      <div className="lang-pick" role="radiogroup" aria-label={t("chooseSpoken")}>
        <button className={`lang-btn ${spoken === "hi" ? "on" : ""}`} role="radio" aria-checked={spoken === "hi"} onClick={() => pickSpoken("hi")} data-testid="spoken-hi">
          <span className="lang-big">हिंदी</span>
          <span className="lang-small">Hindi / Hinglish</span>
        </button>
        <button className={`lang-btn ${spoken === "mr" ? "on" : ""}`} role="radio" aria-checked={spoken === "mr"} onClick={() => pickSpoken("mr")} data-testid="spoken-mr">
          <span className="lang-big">मराठी</span>
          <span className="lang-small">Marathi</span>
        </button>
      </div>

      <p className="onboard-q">{t("chooseScreen")}</p>
      <div className="seg" role="radiogroup" aria-label={t("chooseScreen")}>
        {(["en", "hi", "mr"] as ScreenLang[]).map((l) => (
          <button key={l} role="radio" aria-checked={screen === l} className={`seg-btn ${screen === l ? "on" : ""}`} onClick={() => onScreen(l)} data-testid={`screen-${l}`}>
            {SCREEN_LANG_LABEL[l]}
          </button>
        ))}
      </div>

      {spoken && (
        <div className="card onboard-voice">
          <TestVoice lang={spoken} />
        </div>
      )}

      <button className="big-btn start-btn" disabled={!spoken || busy} onClick={() => void start()} data-testid="start">
        {t("start")} →
      </button>

      <ul className="onboard-points">
        <li>{t("privacy")}</li>
        <li>{t("noAccount")}</li>
        <li>{t("needsNet")}</li>
      </ul>
    </div>
  );
}
