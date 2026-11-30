import { useState, type ReactNode } from "react";
import type { Entry, Household, Lang } from "../lib/types";
import { householdLabel, taskIcon, taskLabelUi, typeLabel } from "../lib/phrases";
import { getUi, t } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { fromIso } from "../lib/dates";

const TYPE_ICON: Record<Entry["type"], string> = { work: "✅", leave: "🏖️", advance: "💸", extra: "➕" };

export function EntryRow({ e, households, showHousehold, extra }: {
  e: Entry; lang?: Lang; households: Household[]; showHousehold?: boolean; extra?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const d = fromIso(e.date);
  const h = households.find((x) => x.id === e.household_id);
  const ui = getUi();
  return (
    <div className={`entry ${e.deleted ? "deleted" : ""} ${e.confirmed ? "" : "unconf"}`} data-testid="entry-row">
      <button className="entry-main" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="entry-icon" aria-hidden>{TYPE_ICON[e.type]}</span>
        <span className="entry-date">{d.getDate()}/{d.getMonth() + 1}</span>
        <span className="entry-what">
          {showHousehold && <b>{householdLabel(h, ui)} · </b>}
          {e.type === "work" || (e.type === "extra" && e.tasks.length)
            ? e.tasks.map((tk) => `${taskIcon(tk)} ${taskLabelUi(tk, ui)}`).join("  ") || typeLabel("work", ui)
            : typeLabel(e.type, ui)}
          {e.type === "extra" && e.tasks.length ? ` · ${typeLabel("extra", ui)}` : ""}
          {!e.confirmed && !e.deleted && <small className="unconf-tag"> ⏳ {t("notCounted")}</small>}
        </span>
        {(e.type === "advance" || e.type === "extra") && <span className="entry-amt">₹{formatINR(e.amount)}</span>}
      </button>
      {extra}
      {open && (
        <div className="entry-detail">
          <div>🗣️ <i>“{e.raw_text}”</i></div>
          <div className="muted">
            {e.source} · {new Date(e.created_at).toLocaleString()} · confidence {Math.round(e.confidence * 100)}%
            {e.confirmed ? " · ✓ confirmed" : " · ⏳ not confirmed"}
          </div>
          {e.history?.length ? (
            <ul className="history">
              {e.history.map((v, i) => (
                <li key={i}>✏️ {new Date(v.at).toLocaleString()}: {v.note} (was {v.type} {v.date}{v.amount ? ` ₹${v.amount}` : ""}{v.tasks.length ? ` [${v.tasks.join(", ")}]` : ""})</li>
              ))}
            </ul>
          ) : null}
        </div>
      )}
    </div>
  );
}
