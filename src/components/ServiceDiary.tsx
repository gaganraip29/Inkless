import { useRef, useState, useEffect } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import type { useConversation } from "../useConversation";
import { db } from "../lib/db";
import { getUi, t } from "../lib/i18n";
import { completeRow, copy, copyWord, type ServiceJob, type ServiceRow } from "../lib/services";
import { formatINR } from "../lib/numbers";
import { VoiceLine } from "./DraftCard";

export const emptyJob = (): ServiceRow => ({ name: "", charged: null, received: null, unspecified: null });
type Convo = ReturnType<typeof useConversation>;
function Fields({ row, change }: { row: ServiceRow; change: (r: ServiceRow) => void }) {
  const l = getUi();
  return <div className="job-fields">
    <label>{copy.name[l]}<input value={row.name} onChange={e => change({ ...row, name: e.target.value })} /></label>
    <div className="job-money">{(["charged", "received"] as const).map(k => <label key={k}>{copyWord(k, l)} (₹)
      <input type="number" min="0" step="1" inputMode="numeric" value={row[k] ?? ""} onChange={e => change({ ...row, [k]: e.target.value === "" ? null : Number(e.target.value) })} />
    </label>)}</div>
    {row.unspecified !== null && <div className="job-choice"><strong>₹{formatINR(row.unspecified)} · {copyWord("unspecified", l)}</strong>
      {(["charged", "received"] as const).map(k => <button className="small-btn" key={k} onClick={() => change({ ...row, [k]: row.unspecified, unspecified: null })}>{copyWord(k, l)}</button>)}
    </div>}
  </div>;
}

export function BatchReview({ convo }: { convo: Convo }) {
  const batch = convo.pending!.batch!, l = getUi();
  const busy = convo.saveState === "saving";
  const [editing, setEditing] = useState<number | null>(() => batch.rows.findIndex(r => !completeRow(r)));
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, [batch.id]);
  return <section className="card job-review" data-testid="service-review">
    <h2 tabIndex={-1} ref={heading}>{copy.review[l]}</h2>
    <label className="field">{copy.date[l]}<input type="date" value={batch.date} disabled={busy} onChange={e => convo.editBatch({ ...batch, date: e.target.value })} /></label>
    <table className="jobs-table"><thead><tr><th scope="col">{copy.name[l]}</th>
      {(["charged", "received"] as const).filter(k => batch.rows.some(r => r[k] !== null)).map(k => <th key={k} scope="col">{copyWord(k, l)}</th>)}
      {batch.rows.some(r => r.unspecified !== null) && <th scope="col">{copyWord("unspecified", l)}</th>}
    </tr></thead><tbody>{batch.rows.map((row, i) => <tr key={i}>
      <th scope="row"><button className="job-edit" aria-label={copy.edit[l] + " " + (row.name || String(i + 1))} aria-expanded={editing === i} disabled={busy} onClick={() => setEditing(editing === i ? null : i)}>{row.name || copy.name[l]} <small>{copy.edit[l]}</small></button></th>
      {(["charged", "received", "unspecified"] as const).filter(k => batch.rows.some(r => r[k] !== null)).map(k => <td key={k}>{row[k] === null ? "—" : "₹" + formatINR(row[k]!)}</td>)}
    </tr>)}</tbody></table>
    {editing !== null && batch.rows[editing] && <fieldset disabled={busy}><legend>{copy.edit[l]} · {batch.rows[editing].name || copy.name[l]}</legend>
      <Fields row={batch.rows[editing]} change={next => convo.editBatch({ ...batch, rows: batch.rows.map((r, j) => editing === j ? next : r) })} />
      <button className="small-btn" disabled={!completeRow(batch.rows[editing])} onClick={() => setEditing(null)}>{({ en: "Done", hi: "Ho gaya", mr: "झाले", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" })[l]}</button>
    </fieldset>}
    <button className="small-btn" disabled={busy} onClick={() => { setEditing(batch.rows.length); convo.editBatch({ ...batch, rows: [...batch.rows, emptyJob()] }); }}>+ {copy.add[l]}</button>
    <div className="job-totals">{(["charged", "received"] as const).filter(k => batch.rows.some(r => r[k] !== null)).map(k =>
      <div key={k}>{copyWord("total", l)} · {copyWord(k, l)} <strong>₹{formatINR(batch.rows.reduce((sum, r) => sum + (r[k] ?? 0), 0))}</strong></div>)}</div>
    <VoiceLine voice={convo.voice} />
    {convo.saveState === "failed" && <p role="alert">{t("saveFailed")}</p>}
    <div className="row wrap"><button className="big-btn yes" data-testid="confirm" disabled={busy || !batch.date || !batch.rows.every(completeRow)} onClick={() => void convo.confirmPending()}>{busy ? t("saving") : t("confirmSave")}</button>
      <button className="small-btn" disabled={busy} onClick={() => void convo.cancelPending()}>{t("cancel")}</button>
      <button className="small-btn" disabled={busy} onClick={() => convo.editBatch(batch, true)}>{t("hearAgain")}</button></div>
  </section>;
}

export function ServiceHistory() {
  const l = getUi();
  const [limit, setLimit] = useState(15);
  const jobs = useLiveQuery(() => db.services.orderBy("date").reverse().filter((j) => !j.deleted).limit(limit + 1).toArray(), [limit], []);
  const [edit, setEdit] = useState<ServiceJob | null>(null);
  const [error, setError] = useState(false);
  if (!jobs.length) return null;
  return <details className="card job-history"><summary>{copy.history[l]}</summary>
    {jobs.slice(0, limit).map(j => <article key={j.id}><strong>{j.name}</strong> <time>{j.date}</time>
      <p>{(["charged", "received"] as const).filter(k => j[k] !== null).map(k => copyWord(k, l) + " ₹" + formatINR(j[k]!)).join(" · ")}</p>
      <button className="small-btn" onClick={() => { setEdit(j); setError(false); }}>{copy.edit[l]} {j.name}</button>
      {edit?.id === j.id && <div><p>{j.raw}</p><Fields row={edit} change={r => setEdit({ ...edit, ...r })} />
        <label>{copy.date[l]}<input type="date" value={edit.date} onChange={e => setEdit({ ...edit, date: e.target.value })} /></label>
        <button className="small-btn primary" disabled={!completeRow(edit) || !edit.date} onClick={async () => {
          try { await db.services.update(edit.id, { name: edit.name, charged: edit.charged, received: edit.received, date: edit.date }); setEdit(null); }
          catch { setError(true); }
        }}>{t("confirmSave")}</button>
        <button className="small-btn" onClick={() => setEdit(null)}>{t("cancel")}</button>{error && <p role="alert">{t("saveFailed")}</p>}</div>}
    </article>)}
    {jobs.length > limit && <button className="small-btn" onClick={() => setLimit(n => n + 15)}>{({ en: "Show more", hi: "Aur dekhein", mr: "आणखी पहा", kn: "ಇನ್ನಷ್ಟು ತೋರಿಸಿ", ta: "மேலும் காட்டு", te: "ఇంకా చూపించు" })[l]}</button>}
  </details>;
}
