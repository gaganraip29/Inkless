import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { buildRows, filterRows, KIND_LABEL, loadAll, recordsHref, type RecordFilter, type RecordKind, type RecordRow } from "../lib/records";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { fmtDate } from "../components/ui";
import { db, deleteEntry, deleteLedger, deletePayment, editLedger, restoreEntry, restoreLedger, restorePayment } from "../lib/db";
import { iso, monthKey } from "../lib/dates";
import { nameKey } from "../lib/services";
import { Icon, KindBadge } from "./icons";

const BADGE: Record<RecordKind, string> = { work: "work", leave: "leave", advance_in: "advance", extra: "extra", salary_in: "salary", to_pay: "to_pay", paid: "paid", job: "job" };

/** Every entry, newest first, grouped by day; search, quick filters, and one entry's full details. */
export function RecordsPage({ query }: { query: Record<string, string> }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const rows = useMemo(() => (data ? buildRows(data) : []), [data]);
  const [more, setMore] = useState(!!(query.party || query.period));
  const f: RecordFilter = {
    q: query.q ?? "", party: query.party ?? "", period: query.period ?? "", dir: (query.dir as RecordFilter["dir"]) ?? "",
    kind: (query.kind as RecordKind) ?? "", open: query.open === "1", deleted: query.deleted === "1", from: query.from, to: query.to,
  };
  const set = (patch: Record<string, string | boolean | undefined>) => {
    const href = recordsHref({ ...query, ...patch, sel: undefined });
    if (Object.keys(patch).length === 1 && "q" in patch) {
      history.replaceState(null, "", href);
      window.dispatchEvent(new HashChangeEvent("hashchange"));
    } else window.location.hash = href;
  };
  const shown = filterRows(rows, f);
  const sel = query.sel ? rows.find((r) => r.key === query.sel) : undefined;
  if (sel) return <RecordDetail r={sel} close={() => set({ sel: undefined })} />;

  const parties = data?.households ?? [];
  const jobs = [...new Map((data?.services ?? []).map((j) => [nameKey(j.name), j.name])).entries()];
  const sums = {
    in: shown.filter((r) => r.direction === "in").reduce((a, r) => a + (r.amount ?? 0), 0),
    out: shown.filter((r) => r.direction === "out").reduce((a, r) => a + (r.amount ?? 0), 0),
    owed: shown.filter((r) => r.direction === "owed").reduce((a, r) => a + (r.left ?? 0), 0),
  };
  const thisMonth = monthKey(new Date());
  const lastMonth = monthKey(new Date(new Date().getFullYear(), new Date().getMonth() - 1, 1));
  const groups: { date: string; rows: RecordRow[] }[] = [];
  for (const r of shown) {
    const g = groups[groups.length - 1];
    if (g && g.date === r.date) g.rows.push(r); else groups.push({ date: r.date, rows: [r] });
  }
  const extraFilter = f.open ? tr({ en: "Only still to pay", hi: "Sirf baaki dena", mr: "फक्त द्यायचे बाकी" }) : f.kind ? KIND_LABEL[f.kind as RecordKind][l] : f.deleted ? tr({ en: "Deleted shown", hi: "Hatai hui bhi", mr: "काढलेल्याही" }) : "";
  const dayLabel = (d: string) => {
    const now = new Date();
    const today = iso(now);
    const y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return d === today ? tr({ en: "Today", hi: "Aaj", mr: "आज" }) : d === y ? tr({ en: "Yesterday", hi: "Kal", mr: "काल" }) : fmtDate(d);
  };

  return (
    <div className="v4-page" data-testid="records">
      <header className="v4-page-head">
        <h1>{tr({ en: "All entries", hi: "Saari entries", mr: "सर्व नोंदी" })}</h1>
        <span className="v4-pill muted">{shown.length}</span>
      </header>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="v4-search">
          <Icon name="search" size={20} />
          <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={tr({ en: "Name, words or amount", hi: "Naam, shabd ya rakam", mr: "नाव, शब्द किंवा रक्कम" })}
            data-testid="records-search" aria-label={tr({ en: "Search", hi: "Khojein", mr: "शोधा" })} />
        </label>
        <div className="v4-chips" style={{ marginTop: 10 }}>
          {([["", { en: "All", hi: "Sab", mr: "सगळे" }, null], ["in", { en: "Money in", hi: "Aaya", mr: "आले" }, "arrowDown"], ["out", { en: "Money out", hi: "Gaya", mr: "गेले" }, "arrowUp"]] as const).map(([v, label, ic]) => (
            <button key={v} type="button" className={`v4-chip ${f.dir === v ? "on" : ""}`} aria-pressed={f.dir === v} onClick={() => set({ dir: v })} data-testid={`records-dir-${v || "all"}`}>
              {ic && <Icon name={ic} size={16} />}{tr(label)}
            </button>
          ))}
          <button type="button" className={`v4-chip ${more || f.party || f.period ? "on" : ""}`} aria-expanded={more} onClick={() => setMore(!more)} data-testid="records-more">
            <Icon name="filter" size={16} />{tr({ en: "Filter", hi: "Filter", mr: "फिल्टर" })}
          </button>
          {extraFilter && (
            <button type="button" className="v4-chip on" onClick={() => set({ open: undefined, kind: undefined, deleted: undefined })} aria-label={`${extraFilter} · ${tr({ en: "remove", hi: "hatao", mr: "काढा" })}`}>
              {extraFilter}<Icon name="x" size={16} />
            </button>
          )}
        </div>
        {more && (
          <div className="v4-filter-panel">
            <label className="field">{tr({ en: "Person or job", hi: "Vyakti ya kaam", mr: "व्यक्ती किंवा काम" })}
              <select value={f.party} onChange={(e) => set({ party: e.target.value })} data-testid="records-party">
                <option value="">{tr({ en: "Everyone", hi: "Sab", mr: "सगळे" })}</option>
                {parties.map((h) => <option key={h.id} value={h.id}>{h.display_name}</option>)}
                {jobs.map(([k, n]) => <option key={k} value={`job:${k}`}>{n}</option>)}
              </select>
            </label>
            <label className="field">{tr({ en: "When", hi: "Kab", mr: "केव्हा" })}
              <select value={f.period} onChange={(e) => set({ period: e.target.value })} data-testid="records-period">
                <option value="">{tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा" })}</option>
                <option value={thisMonth}>{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात" })}</option>
                <option value={lastMonth}>{tr({ en: "Last month", hi: "Pichhle mahine", mr: "मागच्या महिन्यात" })}</option>
                {f.period && f.period !== thisMonth && f.period !== lastMonth && <option value={f.period}>{f.period}</option>}
              </select>
            </label>
          </div>
        )}
      </form>

      <div className="v4-sum" aria-live="polite">
        <span className="v4-pill in"><Icon name="arrowDown" size={14} />{tr({ en: "In", hi: "Aaya", mr: "आले" })} ₹{formatINR(sums.in)}</span>
        <span className="v4-pill out"><Icon name="arrowUp" size={14} />{tr({ en: "Out", hi: "Gaya", mr: "गेले" })} ₹{formatINR(sums.out)}</span>
        {sums.owed > 0 && <span className="v4-pill owed"><Icon name="clock" size={14} />{tr({ en: "To pay", hi: "Dena", mr: "द्यायचे" })} ₹{formatINR(sums.owed)}</span>}
      </div>

      {!data ? null : shown.length === 0 ? (
        <div className="v4-empty"><span className="v4-empty-ic"><Icon name="search" size={34} /></span><strong>{tr({ en: "Nothing found", hi: "Kuch nahi mila", mr: "काही सापडले नाही" })}</strong>{tr({ en: "Try another word or remove a filter.", hi: "Doosra shabd likhiye ya filter hataiye.", mr: "दुसरा शब्द वापरा किंवा फिल्टर काढा." })}</div>
      ) : (
        <div data-testid="records-table">
          {groups.map((g) => (
            <section key={g.date}>
              <h2 className="v4-day">{dayLabel(g.date)}</h2>
              <ul className="v4-list v4-group plain-group">
                {g.rows.map((r) => (
                  <li key={r.key} data-testid="record-row" className={r.deleted ? "is-deleted" : ""}>
                    <a className="v4-row" href={recordsHref({ ...query, sel: r.key })} aria-label={`${r.partyName} · ${KIND_LABEL[r.kind][l]} · ${r.amount ?? ""}`}>
                      <KindBadge kind={BADGE[r.kind]} size={42} />
                      <span className="v4-row-main">
                        <span className="v4-row-title">{r.partyName}</span>
                        <span className="v4-row-sub">
                          {KIND_LABEL[r.kind][l]}
                          {!r.confirmed && <> · <span className="v4-status-warn">{tr({ en: "not confirmed", hi: "pakki nahi", mr: "पक्की नाही" })}</span></>}
                          {r.kind === "to_pay" && r.left != null && <> · {r.left === 0 ? tr({ en: "settled", hi: "chuk gaya", mr: "चुकते" }) : `${tr({ en: "left", hi: "baaki", mr: "बाकी" })} ₹${formatINR(r.left)}`}</>}
                          {r.deleted && <> · {tr({ en: "deleted", hi: "hata diya", mr: "काढले" })}</>}
                        </span>
                      </span>
                      <span className={`amt ${r.direction === "none" ? "" : r.direction}`}>
                        {r.amount == null ? (r.kind === "job" && r.charged != null ? `₹${formatINR(r.charged)}` : "") : `${r.direction === "out" ? "−" : r.direction === "in" ? "+" : ""}₹${formatINR(r.amount)}`}
                      </span>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}

function RecordDetail({ r, close }: { r: RecordRow; close: () => void }) {
  const l = getUi();
  const [amount, setAmount] = useState(String(r.amount ?? ""));
  const [saved, setSaved] = useState(false);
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
  const who = r.partyId ? <a href={`#/people/${encodeURIComponent(r.partyId)}`}>{r.partyName}</a> : r.jobKey ? <a href={`#/people/job/${encodeURIComponent(r.jobKey)}`}>{r.partyName}</a> : r.partyName;
  return (
    <div className="v4-page" data-testid="record-detail">
      <button className="v4-back" onClick={close}><Icon name="left" size={20} />{tr({ en: "All entries", hi: "Saari entries", mr: "सर्व नोंदी" })}</button>
      <section className="v4-card v4-detail">
        <div className="v4-entry-top">
          <KindBadge kind={BADGE[r.kind]} size={56} />
          <div>
            <p className="v4-entry-what">{KIND_LABEL[r.kind][l]}</p>
            <p className={`v4-entry-amt amt ${r.direction === "none" ? "" : r.direction}`}>{r.amount == null ? "—" : `₹${formatINR(r.amount)}`}</p>
          </div>
        </div>
        <dl className="v4-dl">
          <dt>{tr({ en: "Who", hi: "Kaun", mr: "कोण" })}</dt><dd>{who}</dd>
          <dt>{tr({ en: "Date", hi: "Tareekh", mr: "तारीख" })}</dt><dd>{fmtDate(r.date)}</dd>
          {r.kind === "job" && <><dt>{tr({ en: "Price", hi: "Keemat", mr: "किंमत" })}</dt><dd>{r.charged == null ? "—" : `₹${formatINR(r.charged)}`}</dd></>}
          {r.kind === "to_pay" && <><dt>{tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी" })}</dt><dd>₹{formatINR(r.left ?? 0)}</dd></>}
          <dt>{tr({ en: "Status", hi: "Sthiti", mr: "स्थिती" })}</dt>
          <dd>{r.deleted ? tr({ en: "Deleted", hi: "Hatai gayi", mr: "काढली" }) : r.confirmed ? tr({ en: "Saved", hi: "Save hai", mr: "जतन" }) : tr({ en: "Not confirmed", hi: "Pakki nahi", mr: "पक्की नाही" })}</dd>
        </dl>
        <p className="v4-group-title" style={{ margin: "14px 0 6px" }}>{tr({ en: "What you said", hi: "Aapne kya kaha", mr: "तुम्ही काय म्हणालात" })}</p>
        <blockquote className="v4-quote">{r.raw ? `“${r.raw}”` : "—"}</blockquote>
        {history.length > 0 && <ul className="v4-fine">{history.map((h, i) => <li key={i}>{new Date(h.at).toLocaleString()} · {h.note}{h.amount != null ? ` (₹${h.amount})` : ""}</li>)}</ul>}
        {r.source === "ledger" && !r.deleted && (
          <form className="v4-inline-form" onSubmit={async (e) => { e.preventDefault(); const n = Math.round(Number(amount)); if (n > 0) { await editLedger(r.id, { amount: n }, "edited by hand"); setSaved(true); } }}>
            <label className="field">{tr({ en: "Correct the amount", hi: "Rakam sudhaarein", mr: "रक्कम दुरुस्त करा" })}
              <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => { setAmount(e.target.value); setSaved(false); }} data-testid="detail-amount" />
            </label>
            <button className="v4-btn primary" type="submit" data-testid="detail-save"><Icon name="check" size={18} />{saved ? tr({ en: "Saved", hi: "Save ho gaya", mr: "जतन झाले" }) : tr({ en: "Save", hi: "Save", mr: "जतन" })}</button>
          </form>
        )}
        {r.source !== "service" && (
          <button className={`v4-btn block ${r.deleted ? "" : "danger"}`} style={{ marginTop: 12 }} onClick={() => void del()}>
            <Icon name={r.deleted ? "replay" : "trash"} size={18} />{r.deleted ? tr({ en: "Restore", hi: "Wapas laao", mr: "परत आणा" }) : tr({ en: "Delete", hi: "Hatao", mr: "काढा" })}
          </button>
        )}
      </section>
    </div>
  );
}
