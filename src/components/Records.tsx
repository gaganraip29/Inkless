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
          <h1>{tr({ en: "Records", hi: "Records", mr: "नोंदी", kn: "ದಾಖಲೆಗಳು", ta: "பதிவுகள்", te: "రికార్డులు" })}</h1>
          <p className="muted">{shown.length} {tr({ en: "shown", hi: "dikh rahe", mr: "दाखवल्या", kn: "ತೋರಿಸಲಾಗಿದೆ", ta: "காட்டப்பட்டவை", te: "చూపించినవి" })}</p>
        </header>
        <form className="filters" role="search" onSubmit={(e) => e.preventDefault()}>
          <label className="field grow">{tr({ en: "Search", hi: "Khojein", mr: "शोधा", kn: "ಹುಡುಕಿ", ta: "தேடு", te: "వెతుకు" })}
            <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={tr({ en: "Name, words or amount", hi: "Naam, shabd ya rakam", mr: "नाव, शब्द किंवा रक्कम", kn: "ಹೆಸರು, ಪದಗಳು ಅಥವಾ ಮೊತ್ತ", ta: "பெயர், வார்த்தைகள் அல்லது தொகை", te: "పేరు, మాటలు లేదా మొత్తం" })} data-testid="records-search" />
          </label>
          <label className="field">{tr({ en: "Person or job", hi: "Vyakti ya kaam", mr: "व्यक्ती किंवा काम", kn: "ವ್ಯಕ್ತಿ ಅಥವಾ ಕೆಲಸ", ta: "நபர் அல்லது வேலை", te: "వ్యక్తి లేదా పని" })}
            <select value={f.party} onChange={(e) => set({ party: e.target.value })} data-testid="records-party">
              <option value="">{tr({ en: "Everyone", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲರೂ", ta: "எல்லோரும்", te: "అందరూ" })}</option>
              {parties.map((h) => <option key={h.id} value={h.id}>{h.display_name}</option>)}
              {jobs.map(([k, n]) => <option key={k} value={`job:${k}`}>🛠 {n}</option>)}
            </select>
          </label>
          <label className="field">{tr({ en: "Period", hi: "Samay", mr: "कालावधी", kn: "ಅವಧಿ", ta: "காலம்", te: "కాలం" })}
            <select value={f.period} onChange={(e) => set({ period: e.target.value })} data-testid="records-period">
              <option value="">{tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" })}</option>
              <option value={thisMonth}>{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" })}</option>
              <option value={lastMonth}>{tr({ en: "Last month", hi: "Pichhle mahine", mr: "मागच्या महिन्यात", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" })}</option>
              {f.period && f.period !== thisMonth && f.period !== lastMonth && <option value={f.period}>{f.period}</option>}
            </select>
          </label>
          <fieldset className="seg" aria-label={tr({ en: "Money", hi: "Paisa", mr: "पैसे", kn: "ಹಣ", ta: "பணம்", te: "డబ్బు" })}>
            {([["", { en: "All", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }], ["in", { en: "↓ Money in", hi: "↓ Aaya", mr: "↓ आले", kn: "↓ ಬಂದ ಹಣ", ta: "↓ வந்த பணம்", te: "↓ వచ్చిన డబ్బు" }], ["out", { en: "↑ Money out", hi: "↑ Gaya", mr: "↑ गेले", kn: "↑ ಹೋದ ಹಣ", ta: "↑ போன பணம்", te: "↑ వెళ్ళిన డబ్బు" }]] as const).map(([v, label]) => (
              <button key={v} type="button" className={`seg-btn ${f.dir === v ? "on" : ""}`} aria-pressed={f.dir === v} onClick={() => set({ dir: v })} data-testid={`records-dir-${v || "all"}`}>{tr(label)}</button>
            ))}
          </fieldset>
          {(f.open || f.kind || f.deleted) && (
            <button type="button" className="small-btn" onClick={() => set({ open: undefined, kind: undefined, deleted: undefined })}>✕ {f.open ? tr({ en: "Only still to pay", hi: "Sirf baaki dena", mr: "फक्त द्यायचे बाकी", kn: "ಕೊಡಬೇಕಾದ್ದು ಮಾತ್ರ", ta: "கொடுக்க வேண்டியவை மட்டும்", te: "ఇవ్వాల్సినవి మాత్రమే" }) : f.kind ? KIND_LABEL[f.kind as RecordKind][l] : tr({ en: "Deleted shown", hi: "Hatai hui bhi", mr: "काढलेल्याही", kn: "ಅಳಿಸಿದವು ತೋರಿಸಲಾಗಿದೆ", ta: "நீக்கியவை காட்டப்படுகின்றன", te: "తొలగించినవి చూపబడుతున్నాయి" })}</button>
          )}
        </form>
        <div className="sum-strip" aria-live="polite">
          {/* direction in words too, never colour or arrow alone */}
          <span className="dir-text-in">↓ {tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })} ₹{formatINR(sums.in)}</span>
          <span className="dir-text-out">↑ {tr({ en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" })} ₹{formatINR(sums.out)}</span>
          {sums.owed > 0 && <span className="dir-text-owed">◷ ₹{formatINR(sums.owed)} {tr({ en: "still to pay", hi: "dena baaki", mr: "द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "இன்னும் கொடுக்க வேண்டும்", te: "ఇంకా ఇవ్వాలి" })}</span>}
        </div>
        {!data ? <p className="muted">…</p> : shown.length === 0 ? (
          <p className="empty">{tr({ en: "No records match these filters.", hi: "In filters se koi record nahi.", mr: "या फिल्टरनी नोंदी नाहीत.", kn: "ಈ ಆಯ್ಕೆಗಳಿಗೆ ಯಾವ ದಾಖಲೆಯೂ ಇಲ್ಲ.", ta: "இந்தத் தேர்வுகளுக்கு எந்தப் பதிவும் இல்லை.", te: "ఈ ఎంపికలకు ఏ రికార్డూ లేదు." })}</p>
        ) : (
          <table className="rec-table" data-testid="records-table">
            <thead><tr>
              <th scope="col">{tr({ en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" })}</th>
              <th scope="col">{tr({ en: "Person / job", hi: "Vyakti / kaam", mr: "व्यक्ती / काम", kn: "ವ್ಯಕ್ತಿ / ಕೆಲಸ", ta: "நபர் / வேலை", te: "వ్యక్తి / పని" })}</th>
              <th scope="col">{tr({ en: "What", hi: "Kya", mr: "काय", kn: "ಏನು", ta: "என்ன", te: "ఏమిటి" })}</th>
              <th scope="col" className="num">{tr({ en: "Amount", hi: "Rakam", mr: "रक्कम", kn: "ಮೊತ್ತ", ta: "தொகை", te: "మొత్తం" })}</th>
            </tr></thead>
            <tbody>
              {shown.map((r) => (
                <tr key={r.key} className={`${r.deleted ? "deleted" : ""} ${query.sel === r.key ? "selected" : ""}`} data-testid="record-row">
                  <td data-label={tr({ en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" })}>{fmtDate(r.date)}</td>
                  <td data-label="">
                    <a href={recordsHref({ ...query, sel: r.key })} className="rec-open" aria-label={`${r.partyName} · ${KIND_LABEL[r.kind][l]} · ${r.amount ?? ""}`}>{r.partyName}</a>
                  </td>
                  <td data-label=""><DirPill dir={r.direction} /> {KIND_LABEL[r.kind][l]}{!r.confirmed && <small className="unconf-tag"> ⏳</small>}
                    {r.kind === "to_pay" && r.left != null && <small className="muted"> · {r.left === 0 ? tr({ en: "settled", hi: "chuk gaya", mr: "चुकते", kn: "ತೀರಿದೆ", ta: "தீர்ந்தது", te: "తీరింది" }) : `${tr({ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" })} ₹${formatINR(r.left)}`}</small>}
                  </td>
                  <td className="num" data-label="">{r.amount == null ? (r.kind === "job" && r.charged != null ? <small>{tr({ en: "price", hi: "keemat", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" })} ₹{formatINR(r.charged)}</small> : "—") : `₹${formatINR(r.amount)}`}</td>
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
    <aside className="rec-detail card" aria-label={tr({ en: "Record details", hi: "Record vivaran", mr: "नोंदीचा तपशील", kn: "ದಾಖಲೆಯ ವಿವರ", ta: "பதிவு விவரம்", te: "రికార్డు వివరాలు" })} data-testid="record-detail">
      <div className="row spread"><h2>{KIND_LABEL[r.kind][l]}</h2><button className="small-btn" onClick={close} aria-label={tr({ en: "Close", hi: "Band karo", mr: "बंद करा", kn: "ಮುಚ್ಚಿ", ta: "மூடு", te: "మూసివేయి" })}>✕</button></div>
      <p className="detail-amt"><strong>{r.amount == null ? "—" : `₹${formatINR(r.amount)}`}</strong> <DirPill dir={r.direction} /></p>
      <dl className="dl">
        <dt>{tr({ en: "Person / job", hi: "Vyakti / kaam", mr: "व्यक्ती / काम", kn: "ವ್ಯಕ್ತಿ / ಕೆಲಸ", ta: "நபர் / வேலை", te: "వ్యక్తి / పని" })}</dt><dd>{r.partyId ? <a href={`#/people/${encodeURIComponent(r.partyId)}`}>{r.partyName}</a> : r.jobKey ? <a href={`#/people/job/${encodeURIComponent(r.jobKey)}`}>{r.partyName}</a> : r.partyName}</dd>
        <dt>{tr({ en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" })}</dt><dd>{fmtDate(r.date)} ({r.date})</dd>
        {r.kind === "job" && <><dt>{tr({ en: "Price", hi: "Keemat", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" })}</dt><dd>{r.charged == null ? "—" : `₹${formatINR(r.charged)}`}</dd></>}
        {r.kind === "to_pay" && <><dt>{tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "இன்னும் கொடுக்க வேண்டும்", te: "ఇంకా ఇవ్వాలి" })}</dt><dd>₹{formatINR(r.left ?? 0)}</dd></>}
        {r.source === "ledger" && (original as { settles?: string | null } | undefined)?.settles && <><dt>{tr({ en: "Counts against", hi: "Kis bakaya mein", mr: "कोणत्या बाकीत", kn: "ಇದರಿಂದ ಕಳೆಯಿರಿ", ta: "இதிலிருந்து கழி", te: "దీని నుండి తీసివేయి" })}</dt><dd>{(original as { settles: string }).settles}</dd></>}
        <dt>{tr({ en: "Status", hi: "Sthiti", mr: "स्थिती", kn: "ಸ್ಥಿತಿ", ta: "நிலை", te: "స్థితి" })}</dt><dd>{r.deleted ? tr({ en: "Deleted", hi: "Hatai gayi", mr: "काढली", kn: "ಅಳಿಸಲಾಗಿದೆ", ta: "நீக்கப்பட்டது", te: "తొలగించబడింది" }) : r.confirmed ? tr({ en: "Saved", hi: "Save hai", mr: "जतन", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది" }) : tr({ en: "Not confirmed", hi: "Pakki nahi", mr: "पक्की नाही", kn: "ಖಚಿತಪಡಿಸಿಲ್ಲ", ta: "உறுதி செய்யவில்லை", te: "నిర్ధారించలేదు" })}</dd>
      </dl>
      <p className="eyebrow">{tr({ en: "Original words", hi: "Asli shabd", mr: "मूळ शब्द", kn: "ಹೇಳಿದ ಮಾತುಗಳು", ta: "சொன்ன வார்த்தைகள்", te: "చెప్పిన మాటలు" })}</p>
      <blockquote className="raw">{r.raw ? `“${r.raw}”` : "—"}</blockquote>
      {history.length > 0 && <ul className="history">{history.map((h, i) => <li key={i}>✏️ {new Date(h.at).toLocaleString()} · {h.note}{h.amount != null ? ` (₹${h.amount})` : ""}</li>)}</ul>}
      {r.source === "ledger" && !r.deleted && (
        <form className="row wrap" onSubmit={async (e) => { e.preventDefault(); const n = Math.round(Number(amount)); if (n > 0) await editLedger(r.id, { amount: n }, "edited by hand"); }}>
          <label className="field">{tr({ en: "Correct amount", hi: "Rakam sudharein", mr: "रक्कम दुरुस्त करा", kn: "ಸರಿಯಾದ ಮೊತ್ತ", ta: "சரியான தொகை", te: "సరైన మొత్తం" })}
            <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => setAmount(e.target.value)} data-testid="detail-amount" />
          </label>
          <button className="small-btn primary" type="submit" data-testid="detail-save">{tr({ en: "💾 Save", hi: "💾 Save", mr: "💾 जतन", kn: "💾 ಉಳಿಸಿ", ta: "💾 சேமி", te: "💾 సేవ్ చేయి" })}</button>
        </form>
      )}
      {r.source !== "service" && <button className="small-btn danger" onClick={() => void del()}>{r.deleted ? tr({ en: "↩️ Restore", hi: "↩️ Wapas", mr: "↩️ परत", kn: "↩️ ಮರಳಿ ತನ್ನಿ", ta: "↩️ மீட்டெடு", te: "↩️ తిరిగి తెచ్చు" }) : tr({ en: "🗑️ Delete", hi: "🗑️ Hatao", mr: "🗑️ काढा", kn: "🗑️ ಅಳಿಸಿ", ta: "🗑️ நீக்கு", te: "🗑️ తొలగించు" })}</button>}
      <p className="muted small">{parties.length ? "" : ""}</p>
    </aside>
  );
}
