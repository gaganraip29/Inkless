import { useState } from "react";
import type { ScreenLang } from "../lib/types";
import { played, speak, voiceFor, type PlayOutcome } from "../lib/speech";
import { P } from "../lib/phrases";
import { t } from "../lib/i18n";

/**
 * "Test voice": plays one short line in the spoken language through the SAME playback path as real
 * replies, then asks her whether she heard it. A browser event alone never counts as "heard".
 */
export function TestVoice({ lang }: { lang: ScreenLang }) {
  const [state, setState] = useState<"idle" | "playing" | "reported" | "failed" | "heard" | "not-heard">("idle");
  const [outcome, setOutcome] = useState<PlayOutcome | null>(null);
  const run = async () => {
    setState("playing");
    const o = await speak(lang === "en" ? P.testVoice.hi.en! : P.testVoice[lang].speech, lang);
    setOutcome(o);
    setState(played(o) ? "reported" : "failed");
  };
  const v = voiceFor(lang);
  return (
    <div className="test-voice" data-testid="test-voice">
      <button className="small-btn primary" onClick={() => void run()} disabled={state === "playing"} data-testid="test-voice-btn">
        {t("testVoice")}
      </button>
      <div className="test-voice-msg" role="status" aria-live="polite" data-testid="test-voice-status">
        {state === "playing" && <span>{t("testPlaying")}</span>}
        {state === "reported" && (
          <>
            <span>{t("testReported")}{outcome?.result === "timeout" ? ` (${t("voiceUnsure")})` : ""}</span>
            <span className="row">
              <button className="small-btn primary" onClick={() => setState("heard")}>{t("heardYes")}</button>
              <button className="small-btn" onClick={() => setState("not-heard")}>{t("heardNo")}</button>
            </span>
          </>
        )}
        {state === "heard" && <span>✅ {t("heardThanks")}</span>}
        {(state === "failed" || state === "not-heard") && (
          <span className="warn-text">
            {state === "failed" ? (outcome?.result === "muted" ? t("voiceMuted") : outcome?.reason === "no-voice" ? t("voiceNoVoice") : outcome?.reason === "blocked" ? t("voiceBlocked") : t("voiceFailed")) : ""}{" "}
            {t("voiceTips")}
          </span>
        )}
      </div>
      <div className="muted small">{v ? `🗣️ ${v.name}${v.localService ? "" : " (online)"}` : "🗣️ —"}</div>
    </div>
  );
}
