import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { buildRows, filterRows, KIND_LABEL, loadAll, recordsHref, type RecordFilter, type RecordKind, type RecordRow } from "../lib/records";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { DirPill, fmtDate } from "./ui";
import { db, deleteEntry, deleteLedger, deletePayment, editLedger, restoreEntry, restoreLedger, restorePayment } from "../lib/db";
import { monthKey } from "../lib/dates";
import { nameKey } from "../lib/services";

/** Records: search and filter every saved entry; open one to see its details and original words. */
export function Records({ query }: { query: Record<string, string> }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const rows = useMemo(() => (data ? buildRows(data) : []), [data]);
  const f: RecordFilter = {
    q: query.q ?? "", party: query.party ?? "", period: query.period ?? "", dir: (query.dir as RecordFilter["dir"]) ?? "",
    kind: (query.kind as RecordKind) ?? "", open: query.open === "1", deleted: query.deleted === "1", from: query.from, to: query.to,
  };
  const set = (patch: Record<string, string | boolean | undefined>) => {
    const href = recordsHref({ ...query, ...patch, sel: undefined });
    // Typing in the search box replaces the history entry, so Back does not step through every letter.
    if (Object.keys(patch).length === 1 && "q" in patch) {
      history.replaceState(null, "", href);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } else window.location.hash = href;
  };
  const shown = filterRows(rows, f);
  const sel = query.sel ? rows.find((r) => r.key === query.sel) : undefined;
  const parties = data?.households ?? [];
  const jobs = [...new Map((data?.services ?? []).map((j) => [nameKey(j.name), j.name])).entries()];
  const sums = {
    in: shown.filter((r) => r.direction === "in").reduce((a, r) => a + (r.amount ?? 0), 0),
    out: shown.filter((r) => r.direction === "out").reduce((a, r) => a + (r.amount ?? 0), 0),
    owed: shown.filter((r) => r.direction === "owed").reduce((a, r) => a + (r.left ?? 0), 0),
  };
  const thisMonth = monthKey(new Date());
  const lastMonth = monthKey(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));

  return (
    <div className={`records ${sel ? "has-detail" : ""}`}>
      <div className="records-main">
        <header className="page-head">
          <h1>{tr({ en: "Records", hi: "Records", mr: "नोंदी" })}</h1>
          <p className="muted">{shown.length} {tr({ en: "shown", hi: "dikh rahe", mr: "दाखवल्या" })}</p>
        </header>
        <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
          <label className="field grow">{tr({ en: "Search", hi: "Khojein", mr: "शोधा" })}
            <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={tr({ en: "Name, words or amount", hi: "Naam, shabd ya rakam", mr: "नाव, शब्द किंवा रक्कम" })} data-testid="records-search" />
          </label>
          <label className="field">{tr({ en: "Person or job", hi: "Vyakti ya kaam", mr: "व्यक्ती किंवा काम" })}
            <select value={f.party} onChange={(e) => set({ party: e.target.value })} data-testid="records-party">
              <option value="">{tr({ en: "Everyone", hi: "Sab", mr: "सगळे" })}</option>
              {parties.map((h) => <option key={h.id} value={h.id}>{h.display_name}</option>)}
              {jobs.map(([k, n]) => <option key={k} value={`job:${k}`}>🛠 {n}</option>)}
            </select>
          </label>
          <label className="field">{tr({ en: "Period", hi: "Samay", mr: "कालावधी" })}
            <select value={f.period} onChange={(e) => set({ period: e.target.value })} data-testid="records-period">
              <option value="">{tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा" })}</option>
              <option value={thisMonth}>{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात" })}</option>
              <option value={lastMonth}>{tr({ en: "Last month", hi: "Pichhle mahine", mr: "मागच्या महिन्यात" })}</option>
              {f.period && f.period !== thisMonth && f.period !== lastMonth && <option value={f.period}>{f.period}</option>}
            </select>
          </label>
          <fieldset className="seg" aria-label={tr({ en: "Money", hi: "Paisa", mr: "पैसे" })}>
            {([["", { en: "All", hi: "Sab", mr: "सगळे" }], ["in", { en: "↓ Money in", hi: "↓ Aaya", mr: "↓ आले" }], ["out", { en: "↑ Money out", hi: "↑ Gaya", mr: "↑ गेले" }]] as const).map(([v, label]) => (
              <button key={v} type="button" className={`seg-btn ${f.dir === v ? "on" : ""}`} aria-pressed={f.dir === v} onClick={() => set({ dir: v })} data-testid={`records-dir-${v || "all"}`}>{tr(label)}</button>
            ))}
          </fieldset>
          {(f.open || f.kind || f.deleted) && (
            <button type="button" className="small-btn" onClick={() => set({ open: undefined, kind: undefined, deleted: undefined })}>✕ {f.open ? tr({ en: "Only still to pay", hi: "Sirf baaki dena", mr: "फक्त द्यायचे बाकी" }) : f.kind ? KIND_LABEL[f.kind as RecordKind][l] : tr({ en: "Deleted shown", hi: "Hatai hui bhi", mr: "काढलेल्याही" })}</button>
          )}
        </form>
        <div className="sum-strip" aria-live="polite">
          {/* direction in words too, never colour or arrow alone */}
          <span className="dir-text-in">↓ {tr({ en: "Received", hi: "Mila", mr: "मिळाले" })} ₹{formatINR(sums.in)}</span>
          <span className="dir-text-out">↑ {tr({ en: "Paid", hi: "Diya", mr: "दिले" })} ₹{formatINR(sums.out)}</span>
          {sums.owed > 0 && <span className="dir-text-owed">◷ ₹{formatINR(sums.owed)} {tr({ en: "still to pay", hi: "dena baaki", mr: "द्यायचे बाकी" })}</span>}
        </div>
        {!data ? <p className="muted">…</p> : shown.length === 0 ? (
          <p className="empty">{tr({ en: "No records match these filters.", hi: "In filters se koi record nahi.", mr: "या फिल्टरनी नोंदी नाहीत." })}</p>
        ) : (
          <table className="rec-table" data-testid="records-table">
            <thead><tr>
              <th scope="col">{tr({ en: "Date", hi: "Tareekh", mr: "तारीख" })}</th>
              <th scope="col">{tr({ en: "Person / job", hi: "Vyakti / kaam", mr: "व्यक्ती / काम" })}</th>
              <th scope="col">{tr({ en: "What", hi: "Kya", mr: "काय" })}</th>
              <th scope="col" className="num">{tr({ en: "Amount", hi: "Rakam", mr: "रक्कम" })}</th>
            </tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className={`${r.deleted ? "deleted" : ""} ${query.sel === r.key ? "selected" : ""}`} data-testid="record-row">
                  <td data-label={tr({ en: "Date", hi: "Tareekh", mr: "तारीख" })}>{fmtDate(r.date)}</td>
                  <td data-label="">
                    <a href={recordsHref({ ...query, sel: r.key })} className="rec-open" aria-label={`${r.partyName} · ${KIND_LABEL[r.kind][l]} · ${r.amount ?? ""}`}>{r.partyName}</a>
                  </td>
                  <td data-label=""><DirPill dir={r.direction} /> {KIND_LABEL[r.kind][l]}{!r.confirmed && <small className="unconf-tag"> ⏳</small>}
                    {r.kind === "to_pay" && r.left != null && <small className="muted"> · {r.left === 0 ? tr({ en: "settled", hi: "chuk gaya", mr: "चुकते" }) : `${tr({ en: "left", hi: "baaki", mr: "बाकी" })} ₹${formatINR(r.left)}`}</small>}
                  </td>
                  <td className="num" data-label="">{r.amount == null ? (r.kind === "job" && r.charged != null ? <small>{tr({ en: "price", hi: "keemat", mr: "किंमत" })} ₹{formatINR(r.charged)}</small> : "—") : `₹${formatINR(r.amount)}`}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {sel && <RecordDetail r={sel} close={() => set({ sel: undefined })} parties={parties} />}
    </div>
  );
}

function RecordDetail({ r, close, parties }: { r: RecordRow; close: () => void; parties: { id: string; display_name: string }[] }) {
  const l = getUi();
  const [amount, setAmount] = useState(String(r.amount ?? ""));
  const original = useLiveQuery(async () => {
    if (r.source === "ledger") return db.ledger.get(r.id);
    if (r.source === "entry") return db.entries.get(r.id);
    if (r.source === "salary") return db.payments.get(r.id);
    return db.services.get(r.id);
  }, [r.key]);
  const history = (original as { history?: { at: string; note: string; amount?: number }[] } | undefined)?.history ?? [];
  const del = async () => {
    if (r.source === "ledger") await (r.deleted ? restoreLedger(r.id) : deleteLedger(r.id));
    if (r.source === "entry") await (r.deleted ? restoreEntry(r.id) : deleteEntry(r.id));
    if (r.source === "salary") await (r.deleted ? restorePayment(r.id) : deletePayment(r.id));
  };
  return (
    <aside className="rec-detail card" aria-label={tr({ en: "Record details", hi: "Record vivaran", mr: "नोंदीचा तपशील" })} data-testid="record-detail">
      <div className="row spread"><h2>{KIND_LABEL[r.kind][l]}</h2><button className="small-btn" onClick={close} aria-label={tr({ en: "Close", hi: "Band karo", mr: "बंद करा" })}>✕</button></div>
      <p className="detail-amt"><strong>{r.amount == null ? "—" : `₹${formatINR(r.amount)}`}</strong> <DirPill dir={r.direction} /></p>
      <dl className="dl">
        <dt>{tr({ en: "Person / job", hi: "Vyakti / kaam", mr: "व्यक्ती / काम" })}</dt><dd>{r.partyId ? <a href={`#/people/${encodeURIComponent(r.partyId)}`}>{r.partyName}</a> : r.jobKey ? <a href={`#/people/job/${encodeURIComponent(r.jobKey)}`}>{r.partyName}</a> : r.partyName}</dd>
        <dt>{tr({ en: "Date", hi: "Tareekh", mr: "तारीख" })}</dt><dd>{fmtDate(r.date)} ({r.date})</dd>
        {r.kind === "job" && <><dt>{tr({ en: "Price", hi: "Keemat", mr: "किंमत" })}</dt><dd>{r.charged == null ? "—" : `₹${formatINR(r.charged)}`}</dd></>}
        {r.kind === "to_pay" && <><dt>{tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी" })}</dt><dd>₹{formatINR(r.left ?? 0)}</dd></>}
        {r.source === "ledger" && (original as { settles?: string | null } | undefined)?.settles && <><dt>{tr({ en: "Counts against", hi: "Kis bakaya mein", mr: "कोणत्या बाकीत" })}</dt><dd>{(original as { settles: string }).settles}</dd></>}
        <dt>{tr({ en: "Status", hi: "Sthiti", mr: "स्थिती" })}</dt><dd>{r.deleted ? tr({ en: "Deleted", hi: "Hatai gayi", mr: "काढली" }) : r.confirmed ? tr({ en: "Saved", hi: "Save hai", mr: "जतन" }) : tr({ en: "Not confirmed", hi: "Pakki nahi", mr: "पक्की नाही" })}</dd>
      </dl>
      <p className="eyebrow">{tr({ en: "Original words", hi: "Asli shabd", mr: "मूळ शब्द" })}</p>
      <blockquote className="raw">{r.raw ? `“${r.raw}”` : "—"}</blockquote>
      {history.length > 0 && <ul className="history">{history.map((h, i) => <li key={i}>✏️ {new Date(h.at).toLocaleString()} · {h.note}{h.amount != null ? ` (₹${h.amount})` : ""}</li>)}</ul>}
      {r.source === "ledger" && !r.deleted && (
        <form className="row wrap" onSubmit={async (e) => { e.preventDefault(); const n = Math.round(Number(amount)); if (n > 0) await editLedger(r.id, { amount: n }, "edited by hand"); }}>
          <label className="field">{tr({ en: "Correct amount", hi: "Rakam sudharein", mr: "रक्कम दुरुस्त करा" })}
            <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="detail-amount" />
          </label>
          <button className="small-btn primary" type="submit" data-testid="detail-save">{tr({ en: "💾 Save", hi: "💾 Save", mr: "💾 जतन" })}</button>
        </form>
      )}
      {r.source !== "service" && <button className="small-btn danger" onClick={() => void del()}>{r.deleted ? tr({ en: "↩️ Restore", hi: "↩️ Wapas", mr: "↩️ परत" }) : tr({ en: "🗑️ Delete", hi: "🗑️ Hatao", mr: "🗑️ काढा" })}</button>}
      <p className="muted small">{parties.length ? "" : ""}</p>
    </aside>
  );
}
