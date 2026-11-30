import { useState } from "react";
import type { Household } from "../lib/types";
import type { useConversation } from "../useConversation";
import { getUi, t, tr } from "../lib/i18n";
import { householdLabel } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { MoneyLine } from "./ui";
import { dayLabel, VoiceLine } from "./DraftCard";

type Convo = ReturnType<typeof useConversation>;

/** Review card for money going out: "₹500 · To pay · Sharma ji" or "₹500 · Paid · Sharma ji". */
export function LedgerCard({ convo, households }: { convo: Convo; households: Household[] }) {
  const p = convo.pending!;
  const d = p.ledger!;
  const ui = getUi();
  const [editing, setEditing] = useState(false);
  const h = households.find((x) => x.id === d.party_id);
  const who = h ? householdLabel(h, ui) : d.party_name ?? "";
  const saving = convo.saveState === "saving";
  const complete = !!(d.amount && d.amount > 0) && !!(d.party_id || d.party_name);
  const target = d.settles ? p.open?.find((o) => o.id === d.settles) : undefined;
  return (
    <section className={`draft card ledger-card kind-${d.kind} ${complete ? "" : "incomplete"}`} data-testid="draft-card" aria-label={t("checkEntry")}>
      <div className="draft-kicker">{d.kind === "obligation" ? tr({ en: "Money to pay · not paid yet", hi: "Dena hai · abhi diya nahi", mr: "द्यायचे आहे · अजून दिले नाही" }) : tr({ en: "Payment made", hi: "Paisa diya", mr: "पैसे दिले" })}</div>
      <div className="draft-main" data-testid="draft-summary">
        <MoneyLine amount={d.amount} dir={d.kind === "obligation" ? "owed" : "out"} who={who || tr({ en: "Who?", hi: "Kisko?", mr: "कोणाला?" })} size="xl" />
        <div className="draft-date">📅 {dayLabel(d.date)}{d.label === "advance" ? ` · ${t("advance")}` : ""}{!h && d.party_name ? ` · ${tr({ en: "new person", hi: "naya vyakti", mr: "नवीन व्यक्ती" })}` : ""}</div>
        {target && (
          <div className="settle-note" data-testid="settle-note">
            {tr({ en: "Counts against", hi: "Is bakaya mein ginega", mr: "या बाकीत धरले जाईल" })}: ₹{formatINR(target.amount)} ({target.date}) · {tr({ en: "left after this", hi: "iske baad baaki", mr: "यानंतर बाकी" })} ₹{formatINR(Math.max(0, target.left - (d.amount ?? 0)))}
          </div>
        )}
        {d.kind === "payment_out" && (p.open?.length ?? 0) > 0 && (
          <label className="check">
            <input type="checkbox" checked={!!d.settles} onChange={(e) => convo.patchLedger({ settles: e.target.checked ? p.open![0].id : null })} />
            {tr({ en: "Count this against money I owe", hi: "Ise bakaya mein gino", mr: "हे बाकीत धरा" })}
          </label>
        )}
      </div>
      <VoiceLine voice={convo.voice} />
      {convo.saveState === "failed" && <div className="voice-line warn" role="alert" data-testid="save-failed">{t("saveFailed")}</div>}
      {(editing || !complete) && (
        <div className="correct-form" data-testid="correct-form">
          <label className="field">{t("house")}
            <select value={d.party_id ?? ""} onChange={(e) => convo.patchLedger({ party_id: e.target.value || null, party_name: households.find((x) => x.id === e.target.value)?.display_name ?? d.party_name })}>
              <option value="">{d.party_name ? `＋ ${d.party_name}` : "—"}</option>
              {households.map((x) => <option key={x.id} value={x.id}>{householdLabel(x, ui)}</option>)}
            </select>
          </label>
          <label className="field">{t("amountFor")}
            <input type="number" inputMode="numeric" min={1} value={d.amount ?? ""} data-testid="correct-amount"
              onChange={(e) => convo.patchLedger({ amount: e.target.value === "" ? null : Math.max(0, Math.round(Number(e.target.value))) })} />
          </label>
          <div className="seg">
            {(["obligation", "payment_out"] as const).map((k) => (
              <button key={k} type="button" className={`seg-btn ${d.kind === k ? "on" : ""}`} aria-pressed={d.kind === k} onClick={() => convo.patchLedger({ kind: k, settles: null })}>
                {k === "obligation" ? tr({ en: "◷ To pay", hi: "◷ Dena hai", mr: "◷ द्यायचे" }) : tr({ en: "↑ Paid", hi: "↑ Diya", mr: "↑ दिले" })}
              </button>
            ))}
          </div>
          <button type="button" className="small-btn primary" disabled={!complete} onClick={() => setEditing(false)}>✓ {t("done")}</button>
        </div>
      )}
      <div className="confirm-bar" data-testid="confirm-bar">
        <button className="big-btn yes" disabled={!complete || saving} onClick={() => void convo.confirmPending()} data-testid="confirm">{saving ? t("saving") : t("confirmSave")}</button>
        <button className="big-btn no" disabled={saving} onClick={() => setEditing((x) => !x)} data-testid="correct" aria-expanded={editing}>{t("correct")}</button>
      </div>
      <div className="row wrap">
        <button className="small-btn" onClick={() => void convo.replay()} disabled={!p.readBack || saving} data-testid="hear-again">{t("hearAgain")}</button>
        <button className="small-btn" onClick={() => void convo.cancelPending()} disabled={saving}>✗ {t("cancel")}</button>
      </div>
      {d.raw_text && <details className="draft-said"><summary>🗣️ {t("whatYouSaid")}</summary><p><i>“{d.raw_text}”</i></p></details>}
    </section>
  );
}

export function SalaryCard({ convo, households }: { convo: Convo; households: Household[] }) {
  const s = convo.pending!.salary!;
  const h = households.find((x) => x.id === s.household_id);
  const saving = convo.saveState === "saving";
  return (
    <section className="draft card" data-testid="draft-card">
      <div className="draft-kicker">{tr({ en: "Salary received · settles the month", hi: "Tankhwah mili · hisaab barabar", mr: "पगार मिळाला · हिशोब पूर्ण" })}</div>
      <MoneyLine amount={s.amount} dir="in" who={h ? householdLabel(h, getUi()) : ""} size="xl" />
      <VoiceLine voice={convo.voice} />
      <div className="confirm-bar">
        <button className="big-btn yes" disabled={saving} onClick={() => void convo.confirmPending()} data-testid="confirm">{saving ? t("saving") : t("confirmSave")}</button>
        <button className="big-btn no" disabled={saving} onClick={() => void convo.cancelPending()}>✗ {t("cancel")}</button>
      </div>
    </section>
  );
}
