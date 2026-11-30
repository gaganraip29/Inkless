import { useState } from "react";
import type { Draft, EntryType, Household } from "../lib/types";
import type { useConversation, VoiceState } from "../useConversation";
import { getUi, t, type StrKey } from "../lib/i18n";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { addDays, fromIso, iso } from "../lib/dates";
import { draftComplete } from "../lib/drafts";
import { DirPill } from "./ui";

type Convo = ReturnType<typeof useConversation>;

export const TYPE_ICON: Record<EntryType, string> = { work: "✅", leave: "🏖️", advance: "💸", extra: "➕" };
const TYPE_KEY: Record<EntryType, StrKey> = { work: "worked", leave: "leave", advance: "advance", extra: "extra" };

export function dayLabel(date: string): string {
  const today = new Date();
  if (date === iso(today)) return t("today");
  if (date === iso(addDays(today, -1))) return t("yesterday");
  const d = fromIso(date);
  return `${d.getDate()}/${d.getMonth() + 1}/${d.getFullYear()}`;
}

/** Voice playback state, in words (never colour or sound alone). */
export function VoiceLine({ voice, compact }: { voice: VoiceState; compact?: boolean }) {
  let msg = "";
  let cls = "";
  switch (voice.status) {
    case "loading":
    case "playing": msg = t("voicePlaying"); break;
    case "muted": msg = t("voiceMuted"); cls = "warn"; break;
    case "unsure": msg = compact ? "" : t("voiceUnsure"); break;
    case "failed":
      msg = voice.reason === "no-voice" ? t("voiceNoVoice") : voice.reason === "blocked" ? t("voiceBlocked") : t("voiceFailed");
      cls = "warn";
      break;
    default: return null;
  }
  if (!msg) return null;
  return <div className={`voice-line ${cls}`} role="status" aria-live="polite" data-testid="voice-status" data-status={voice.status}>{msg}</div>;
}

/**
 * The confirmation card. The household, the amount and the entry type are the biggest things on it,
 * so "₹300 advance · Sharma ji" can be checked at a glance. The original words are secondary detail.
 */
export function DraftCard({ convo, households }: { convo: Convo; households: Household[] }) {
  const p = convo.pending!;
  const [correcting, setCorrecting] = useState(false);
  const ui = getUi();
  const saving = convo.saveState === "saving";

  if (p.kind === "household" && p.hd) {
    const hd = p.hd;
    return (
      <section className="draft card" data-testid="draft-card" aria-label={t("checkEntry")}>
        <div className="draft-kicker">🏠 {t("addHouse").replace("＋ ", "")}</div>
        <div className="draft-house">{hd.display_name || "?"}</div>
        <div className="draft-amount">{hd.monthly_pay != null ? `₹${formatINR(hd.monthly_pay)}` : "—"}<small> {t("perMonth")}</small></div>
        <VoiceLine voice={convo.voice} />
        {convo.saveState === "failed" && <div className="voice-line warn" role="alert">{t("saveFailed")}</div>}
        <div className="confirm-bar" data-testid="confirm-bar">
          <button className="big-btn yes" disabled={saving || !p.readBack} onClick={() => void convo.confirmPending()} data-testid="confirm">{saving ? t("saving") : t("confirmSave")}</button>
          <button className="big-btn no" disabled={saving} onClick={() => void convo.cancelPending()}>✗ {t("cancel")}</button>
        </div>
        <button className="small-btn" onClick={() => void convo.replay()} disabled={!p.readBack}>{t("hearAgain")}</button>
      </section>
    );
  }

  const d = p.draft!;
  const h = households.find((x) => x.id === d.household_id);
  const money = d.type === "advance" || d.type === "extra";
  const complete = draftComplete(d);
  const tasks = d.tasks.map((tk) => taskLabelUi(tk, ui)).join(", ");
  const splitWork = d.type === "advance" && d.tasks.length > 0; // saves as work + advance

  return (
    <section className={`draft card ${complete ? "" : "incomplete"}`} data-testid="draft-card" aria-label={t("checkEntry")}>
      <div className="draft-kicker">{t("checkEntry")}</div>
      <div className="draft-main" data-testid="draft-summary">
        {money && <div className="draft-amount" data-testid="draft-amount">{d.amount != null ? `₹${formatINR(d.amount)}` : "₹ ?"} {d.type === "advance" && <DirPill dir="in" />}</div>}
        <div className="draft-type" data-testid="draft-type">
          {d.type ? <>{TYPE_ICON[d.type]} {t(TYPE_KEY[d.type])}</> : "❓"}
        </div>
        <div className="draft-house" data-testid="draft-house">🏠 {h ? householdLabel(h, ui) : <span className="missing">{t("chooseHouse")}</span>}</div>
        <div className="draft-date">📅 {dayLabel(d.date)}{tasks && (d.type === "work" || splitWork || d.type === "extra") ? ` · ${splitWork ? `${t("worked")}: ` : ""}${tasks}` : ""}</div>
      </div>

      <VoiceLine voice={convo.voice} />
      {convo.saveState === "failed" && <div className="voice-line warn" role="alert" data-testid="save-failed">{t("saveFailed")}</div>}

      {(correcting || !complete) && <CorrectForm draft={d} households={households} convo={convo} onDone={() => { setCorrecting(false); convo.rereadDraft(); }} />}

      <div className="confirm-bar" data-testid="confirm-bar">
        <button className="big-btn yes" disabled={!complete || saving} onClick={() => void convo.confirmPending()} data-testid="confirm" aria-label={t("confirmSave")}>
          {saving ? t("saving") : t("confirmSave")}
        </button>
        <button className="big-btn no" disabled={saving} onClick={() => setCorrecting((c) => !c)} data-testid="correct" aria-expanded={correcting}>
          {t("correct")}
        </button>
      </div>
      <div className="row wrap">
        <button className="small-btn" onClick={() => void convo.replay()} disabled={!p.readBack || saving} data-testid="hear-again">{t("hearAgain")}</button>
        <button className="small-btn" onClick={() => void convo.cancelPending()} disabled={saving}>✗ {t("cancel")}</button>
      </div>
      {d.raw_text && d.raw_text !== "(added by hand)" && (
        <details className="draft-said">
          <summary>🗣️ {t("whatYouSaid")}</summary>
          <p><i>“{d.raw_text}”</i></p>
        </details>
      )}
    </section>
  );
}

/** Correct by hand. Every change goes straight into the pending draft, so nothing is lost on a language switch. */
function CorrectForm({ draft, households, convo, onDone }: { draft: Draft; households: Household[]; convo: Convo; onDone: () => void }) {
  const ui = getUi();
  const money = draft.type === "advance" || draft.type === "extra";
  return (
    <div className="correct-form" data-testid="correct-form">
      <label className="field">{t("house")}
        <select value={draft.household_id ?? ""} onChange={(e) => convo.patchDraft({ household_id: e.target.value || null, household_guess: null })} data-testid="correct-house">
          <option value="">— {t("chooseHouse")} —</option>
          {households.map((h) => <option key={h.id} value={h.id}>{householdLabel(h, ui)}{h.demo ? ` (${t("demo")})` : ""}</option>)}
        </select>
      </label>
      <div className="field">{t("type")}
        <div className="seg">
          {(["work", "leave", "advance", "extra"] as EntryType[]).map((ty) => (
            <button key={ty} type="button" className={`seg-btn ${draft.type === ty ? "on" : ""}`} aria-pressed={draft.type === ty}
              onClick={() => convo.patchDraft({ type: ty })}>{TYPE_ICON[ty]} {t(TYPE_KEY[ty])}</button>
          ))}
        </div>
      </div>
      {money && (
        <label className="field">{t("amountFor")}
          <input type="number" inputMode="numeric" min={1} value={draft.amount ?? ""} data-testid="correct-amount"
            onChange={(e) => convo.patchDraft({ amount: e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))) })} />
        </label>
      )}
      <label className="field">{t("date")}
        <input type="date" value={draft.date} max={iso(new Date())} onChange={(e) => e.target.value && convo.patchDraft({ date: e.target.value })} />
      </label>
      <div className="row wrap">
        <button type="button" className="small-btn primary" onClick={onDone} disabled={!draftComplete(draft)} data-testid="correct-done">✓ {t("done")}</button>
        <button type="button" className="small-btn" onClick={() => convo.sayCorrection()}>{t("sayCorrection")}</button>
      </div>
    </div>
  );
}
