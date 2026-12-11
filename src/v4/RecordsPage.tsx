import { fmtTime, hm } from "../lib/when";
import { fmtQty, itemsLine, type LineItem } from "../lib/items";
import { useMemo, useState } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { buildRows, filterRows, KIND_LABEL, loadAll, recordsHref, type RecordFilter, type RecordKind, type RecordRow } from "../lib/records";
import { getUi, tr } from "../lib/i18n";
import { formatINR } from "../lib/numbers";
import { fmtDate } from "../components/ui";
import { db, deleteEntry, deleteLedger, deletePayment, deleteService, editLedger, restoreEntry, restoreLedger, restorePayment, restoreService } from "../lib/db";
import type { ScreenLang } from "../lib/types";
import { iso, monthKey } from "../lib/dates";
import { nameKey } from "../lib/services";
import { Icon, KindBadge } from "./icons";

export const BADGE: Record<RecordKind, string> = { work: "work", leave: "leave", advance_in: "advance", extra: "extra", salary_in: "salary", to_pay: "to_pay", paid: "paid", job: "job", credit: "credit", credit_paid: "credit_paid", sale: "sale" };

/** Every entry, newest first, grouped by day; search, quick filters, and one entry's full details. */
export function RecordsPage({ query }: { query: Record<string, string> }) {
  const l = getUi();
  const data = useLiveQuery(loadAll, [], null);
  const rows = useMemo(() => (data ? buildRows(data) : []), [data]);
  const [more, setMore] = useState(!!(query.party || query.period || query.deleted));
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
  const extraFilter = f.open ? tr({ en: "Only still to pay", hi: "Sirf baaki dena", mr: "फक्त द्यायचे बाकी", kn: "ಕೊಡಬೇಕಾದ್ದು ಮಾತ್ರ", ta: "கொடுக்க வேண்டியவை மட்டும்", te: "ఇవ్వాల్సినవి మాత్రమే" }) : f.kind ? KIND_LABEL[f.kind as RecordKind][l] : f.deleted ? tr({ en: "Deleted shown", hi: "Hatai hui bhi", mr: "काढलेल्याही", kn: "ಅಳಿಸಿದವು ತೋರಿಸಲಾಗಿದೆ", ta: "நீக்கியவை காட்டப்படுகின்றன", te: "తొలగించినవి చూపబడుతున్నాయి" }) : "";
  const dayLabel = (d: string) => {
    const now = new Date();
    const today = iso(now);
    const y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
    return d === today ? tr({ en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" }) : d === y ? tr({ en: "Yesterday", hi: "Kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" }) : fmtDate(d);
  };

  return (
    <div className="v4-page" data-testid="records">
      <header className="v4-page-head">
        <h1>{tr({ en: "All entries", hi: "Saari entries", mr: "सर्व नोंदी", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳು", ta: "எல்லாப் பதிவுகளும்", te: "అన్ని నమోదులు" })}</h1>
        <span className="v4-pill muted">{shown.length}</span>
      </header>
      <form role="search" onSubmit={(e) => e.preventDefault()}>
        <label className="v4-search">
          <Icon name="search" size={20} />
          <input type="search" value={f.q} onChange={(e) => set({ q: e.target.value })} placeholder={tr({ en: "Name, amount or item", hi: "Naam, rakam ya saamaan", mr: "नाव, रक्कम किंवा वस्तू", kn: "ಹೆಸರು, ಮೊತ್ತ ಅಥವಾ ವಸ್ತು", ta: "பெயர், தொகை அல்லது பொருள்", te: "పేరు, మొత్తం లేదా వస్తువు" })}
            data-testid="records-search" aria-label={tr({ en: "Search", hi: "Khojein", mr: "शोधा", kn: "ಹುಡುಕಿ", ta: "தேடு", te: "వెతుకు" })} />
        </label>
        <div className="v4-chips" style={{ marginTop: 10 }}>
          {([["", { en: "All", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲಾ", ta: "எல்லாம்", te: "అన్నీ" }, null], ["in", { en: "Money in", hi: "Aaya", mr: "आले", kn: "ಬಂದ ಹಣ", ta: "வந்த பணம்", te: "వచ్చిన డబ్బు" }, "arrowDown"], ["out", { en: "Money out", hi: "Gaya", mr: "गेले", kn: "ಹೋದ ಹಣ", ta: "போன பணம்", te: "వెళ్ళిన డబ్బు" }, "arrowUp"]] as const).map(([v, label, ic]) => (
            <button key={v} type="button" className={`v4-chip ${f.dir === v ? "on" : ""}`} aria-pressed={f.dir === v} onClick={() => set({ dir: v })} data-testid={`records-dir-${v || "all"}`}>
              {ic && <Icon name={ic} size={16} />}{tr(label)}
            </button>
          ))}
          <button type="button" className={`v4-chip ${more || f.party || f.period || f.deleted ? "on" : ""}`} aria-expanded={more} onClick={() => setMore(!more)} data-testid="records-more">
            <Icon name="filter" size={16} />{tr({ en: "Filter", hi: "Filter", mr: "फिल्टर", kn: "ಆಯ್ಕೆ", ta: "வடிகட்டு", te: "ఫిల్టర్" })}
          </button>
          {extraFilter && (
            <button type="button" className="v4-chip on" onClick={() => set({ open: undefined, kind: undefined, deleted: undefined })} aria-label={`${extraFilter} · ${tr({ en: "remove", hi: "hatao", mr: "काढा", kn: "ತೆಗೆಯಿರಿ", ta: "நீக்கு", te: "తీసివేయి" })}`}>
              {extraFilter}<Icon name="x" size={16} />
            </button>
          )}
        </div>
        {more && (
          <div className="v4-filter-panel">
            <label className="field">{tr({ en: "Person or job", hi: "Vyakti ya kaam", mr: "व्यक्ती किंवा काम", kn: "ವ್ಯಕ್ತಿ ಅಥವಾ ಕೆಲಸ", ta: "நபர் அல்லது வேலை", te: "వ్యక్తి లేదా పని" })}
              <select value={f.party} onChange={(e) => set({ party: e.target.value })} data-testid="records-party">
                <option value="">{tr({ en: "Everyone", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲರೂ", ta: "எல்லோரும்", te: "అందరూ" })}</option>
                {parties.map((h) => <option key={h.id} value={h.id}>{h.display_name}</option>)}
                {jobs.map(([k, n]) => <option key={k} value={`job:${k}`}>{n}</option>)}
              </select>
            </label>
            <label className="field">{tr({ en: "When", hi: "Kab", mr: "केव्हा", kn: "ಯಾವಾಗ", ta: "எப்போது", te: "ఎప్పుడు" })}
              <select value={f.period} onChange={(e) => set({ period: e.target.value })} data-testid="records-period">
                <option value="">{tr({ en: "All dates", hi: "Sab tareekh", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" })}</option>
                <option value={thisMonth}>{tr({ en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" })}</option>
                <option value={lastMonth}>{tr({ en: "Last month", hi: "Pichhle mahine", mr: "मागच्या महिन्यात", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" })}</option>
                {f.period && f.period !== thisMonth && f.period !== lastMonth && <option value={f.period}>{f.period}</option>}
              </select>
            </label>
            {/* Deleted entries stay in the diary; showing them is how one is brought back (blueprint: deletion is undoable). */}
            <label className="v4-check">
              <input type="checkbox" checked={f.deleted} onChange={(e) => set({ deleted: e.target.checked || undefined })} data-testid="records-deleted" />
              {tr({ en: "Also show deleted entries", hi: "Hatai hui entries bhi dikhao", mr: "काढलेल्या नोंदीही दाखवा", kn: "ಅಳಿಸಿದ ನಮೂದುಗಳನ್ನೂ ತೋರಿಸಿ", ta: "நீக்கிய பதிவுகளையும் காட்டு", te: "తొలగించిన నమోదులు కూడా చూపించు" })}
            </label>
          </div>
        )}
      </form>

      <div className="v4-sum" aria-live="polite">
        {sums.in > 0 && <span className="v4-pill in"><Icon name="arrowDown" size={14} />{tr({ en: "In", hi: "Aaya", mr: "आले", kn: "ಬಂದದ್ದು", ta: "வந்தது", te: "వచ్చింది" })} ₹{formatINR(sums.in)}</span>}
        {sums.out > 0 && <span className="v4-pill out"><Icon name="arrowUp" size={14} />{tr({ en: "Out", hi: "Gaya", mr: "गेले", kn: "ಹೋದದ್ದು", ta: "போனது", te: "వెళ్ళింది" })} ₹{formatINR(sums.out)}</span>}
        {sums.owed > 0 && <span className="v4-pill owed"><Icon name="clock" size={14} />{tr({ en: "To pay", hi: "Dena", mr: "द्यायचे", kn: "ಕೊಡಬೇಕು", ta: "கொடுக்க வேண்டும்", te: "ఇవ్వాలి" })} ₹{formatINR(sums.owed)}</span>}
      </div>

      {!data ? null : shown.length === 0 ? (
        <div className="v4-empty"><span className="v4-empty-ic"><Icon name="search" size={34} /></span><strong>{tr({ en: "Nothing found", hi: "Kuch nahi mila", mr: "काही सापडले नाही", kn: "ಏನೂ ಸಿಗಲಿಲ್ಲ", ta: "எதுவும் கிடைக்கவில்லை", te: "ఏమీ దొరకలేదు" })}</strong>{tr({ en: "Try another word or remove a filter.", hi: "Doosra shabd likhiye ya filter hataiye.", mr: "दुसरा शब्द वापरा किंवा फिल्टर काढा.", kn: "ಬೇರೆ ಪದ ಪ್ರಯತ್ನಿಸಿ ಅಥವಾ ಒಂದು ಆಯ್ಕೆ ತೆಗೆಯಿರಿ.", ta: "வேறு வார்த்தையை முயலுங்கள் அல்லது ஒரு வடிகட்டியை நீக்குங்கள்.", te: "వేరే మాట ప్రయత్నించండి లేదా ఒక ఫిల్టర్ తీసివేయండి." })}</div>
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
                          {r.time && <span className="v4-time" data-testid="record-time">{fmtTime(r.time)} · </span>}
                          {KIND_LABEL[r.kind][l]}
                          {r.kind === "credit" && r.left != null && r.left !== r.amount && <> · {r.left === 0 ? tr({ en: "paid in full", hi: "poora mil gaya", mr: "पूर्ण मिळाले", kn: "ಪೂರ್ತಿ ಬಂತು", ta: "முழுதும் கிடைத்தது", te: "పూర్తిగా వచ్చింది" }) : `${tr({ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" })} ₹${formatINR(r.left)}`}</>}
                          {r.items?.length ? <> · <span data-testid="record-items">{itemsLine(r.items)}</span></> : null}
                          {!r.confirmed && <> · <span className="v4-status-warn">{tr({ en: "not confirmed", hi: "pakki nahi", mr: "पक्की नाही", kn: "ಖಚಿತಪಡಿಸಿಲ್ಲ", ta: "உறுதி செய்யவில்லை", te: "నిర్ధారించలేదు" })}</span></>}
                          {r.kind === "to_pay" && r.left != null && <> · {r.left === 0 ? tr({ en: "settled", hi: "chuk gaya", mr: "चुकते", kn: "ತೀರಿದೆ", ta: "தீர்ந்தது", te: "తీరింది" }) : `${tr({ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" })} ₹${formatINR(r.left)}`}</>}
                          {r.deleted && <> · {tr({ en: "deleted", hi: "hata diya", mr: "काढले", kn: "ಅಳಿಸಲಾಗಿದೆ", ta: "நீக்கப்பட்டது", te: "తొలగించబడింది" })}</>}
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

/** "11 Dec, 5:02 pm" for a moment saved as an ISO string. */
function stamp(at: string): string {
  const d = new Date(at);
  return Number.isNaN(d.getTime()) ? at : `${fmtDate(iso(d))}, ${fmtTime(hm(d))}`;
}

/** Each item on its own line: "2 × Bun maska", "1 × Chai", with a price when she said one. */
export function ItemList({ items }: { items: LineItem[] }) {
  return (
    <ul className="v4-items" data-testid="item-list">
      {items.map((x, i) => (
        <li key={i}><span className="v4-item-qty">{x.qty != null ? `${fmtQty(x.qty)}${x.unit ? " " + x.unit : ""} ×` : "•"}</span> <span>{x.name}</span>{x.price != null && <span className="v4-item-price">₹{formatINR(x.price)}</span>}</li>
      ))}
    </ul>
  );
}

const DIRECTION: Record<RecordRow["direction"], Record<string, string>> = {
  in: { en: "Money came in", hi: "Paise aaye", mr: "पैसे आले", kn: "ಹಣ ಬಂತು", ta: "பணம் வந்தது", te: "డబ్బు వచ్చింది" },
  out: { en: "Money went out", hi: "Paise gaye", mr: "पैसे गेले", kn: "ಹಣ ಹೋಯ್ತು", ta: "பணம் போனது", te: "డబ్బు వెళ్ళింది" },
  owed: { en: "Not paid yet", hi: "Abhi diya/liya nahi", mr: "अजून दिले/घेतले नाही", kn: "ಇನ್ನೂ ಕೊಟ್ಟಿಲ್ಲ/ತೆಗೆದುಕೊಂಡಿಲ್ಲ", ta: "இன்னும் கொடுக்கவில்லை/வாங்கவில்லை", te: "ఇంకా ఇవ్వలేదు/తీసుకోలేదు" },
  none: { en: "No money", hi: "Paisa nahi", mr: "पैसे नाहीत", kn: "ಹಣವಿಲ್ಲ", ta: "பணம் இல்லை", te: "డబ్బు లేదు" },
};
/** The notes kept in a record's history, in her words. */
const NOTE: Record<string, Record<string, string>> = {
  deleted: { en: "Deleted", hi: "Hataya", mr: "काढले", kn: "ಅಳಿಸಲಾಯಿತು", ta: "நீக்கப்பட்டது", te: "తొలగించారు" },
  restored: { en: "Brought back", hi: "Wapas laaya", mr: "परत आणले", kn: "ಮರಳಿ ತರಲಾಯಿತು", ta: "மீட்டெடுக்கப்பட்டது", te: "తిరిగి తెచ్చారు" },
  "edited by hand": { en: "Changed by hand", hi: "Haath se badla", mr: "हाताने बदलले", kn: "ಕೈಯಿಂದ ಬದಲಿಸಲಾಯಿತು", ta: "கையால் மாற்றப்பட்டது", te: "చేతితో మార్చారు" },
  "confirmed by tap": { en: "Confirmed with a tap", hi: "Tap se pakka kiya", mr: "टॅपने पक्के केले", kn: "ಟ್ಯಾಪ್‌ನಿಂದ ಖಚಿತಪಡಿಸಲಾಯಿತು", ta: "தட்டி உறுதி செய்யப்பட்டது", te: "ట్యాప్‌తో నిర్ధారించారు" },
  correction: { en: "Corrected", hi: "Sudhaara", mr: "दुरुस्त केले", kn: "ಸರಿಪಡಿಸಲಾಯಿತು", ta: "திருத்தப்பட்டது", te: "సరిచేశారు" },
  amount: { en: "Amount changed", hi: "Rakam badli", mr: "रक्कम बदलली", kn: "ಮೊತ್ತ ಬದಲಾಯಿತು", ta: "தொகை மாறியது", te: "మొత్తం మారింది" },
  household_id: { en: "Person changed", hi: "Vyakti badla", mr: "व्यक्ती बदलली", kn: "ವ್ಯಕ್ತಿ ಬದಲಾಯಿತು", ta: "நபர் மாறினார்", te: "వ్యక్తి మారారు" },
};
const inrOrDash = (n: number | null | undefined) => (n == null ? "—" : `₹${formatINR(n)}`);

/** One entry in full (blueprint Screen 19): what, who, how much and which way, when it happened and when it was
 *  written, the items, her own words (never changed), every change since, and Delete or Restore. */
function RecordDetail({ r, close }: { r: RecordRow; close: () => void }) {
  const l = getUi();
  const [amount, setAmount] = useState(String(r.amount ?? ""));
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const original = useLiveQuery(async () => {
    if (r.source === "ledger") return db.ledger.get(r.id);
    if (r.source === "entry") return db.entries.get(r.id);
    if (r.source === "salary") return db.payments.get(r.id);
    return db.services.get(r.id);
  }, [r.key]);
  const history = [...((original as { history?: { at: string; note: string; amount?: number }[] } | undefined)?.history ?? [])].reverse();
  const del = async () => {
    if (busy) return;
    setBusy(true);
    try {
      if (r.source === "ledger") await (r.deleted ? restoreLedger(r.id) : deleteLedger(r.id));
      if (r.source === "entry") await (r.deleted ? restoreEntry(r.id) : deleteEntry(r.id));
      if (r.source === "salary") await (r.deleted ? restorePayment(r.id) : deletePayment(r.id));
      if (r.source === "service") await (r.deleted ? restoreService(r.id) : deleteService(r.id));
    } finally { setBusy(false); }
  };
  const who = r.partyId ? <a href={`#/people/${encodeURIComponent(r.partyId)}`}>{r.partyName}</a> : r.jobKey ? <a href={`#/people/job/${encodeURIComponent(r.jobKey)}`}>{r.partyName}</a> : r.partyName;
  const label = (x: Record<string, string>) => tr(x as Record<ScreenLang, string>);
  const jobLeft = r.kind === "job" && r.charged != null ? Math.max(0, r.charged - (r.amount ?? 0)) : null;
  return (
    <div className="v4-page" data-testid="record-detail">
      <button className="v4-back" onClick={close}><Icon name="left" size={20} />{tr({ en: "All entries", hi: "Saari entries", mr: "सर्व नोंदी", kn: "ಎಲ್ಲಾ ನಮೂದುಗಳು", ta: "எல்லாப் பதிவுகளும்", te: "అన్ని నమోదులు" })}</button>
      {r.deleted && (
        <p className="v4-note warn" role="status" data-testid="detail-deleted-note"><Icon name="trash" size={18} />{tr({ en: "Deleted: it is not counted anywhere. Restore brings it back.", hi: "Hatai gayi: kisi hisaab mein nahi gini jaati. Wapas laao se wapas aa jaayegi.", mr: "काढली: कुठेही मोजली जात नाही. परत आणा ने परत येईल.", kn: "ಅಳಿಸಲಾಗಿದೆ: ಎಲ್ಲೂ ಲೆಕ್ಕಕ್ಕೆ ಬರುವುದಿಲ್ಲ. ಮರಳಿ ತನ್ನಿ ಒತ್ತಿದರೆ ವಾಪಸ್ ಬರುತ್ತದೆ.", ta: "நீக்கப்பட்டது: எங்கும் கணக்கில் இல்லை. மீட்டெடு மூலம் திரும்ப வரும்.", te: "తొలగించారు: ఎక్కడా లెక్కలోకి రాదు. తిరిగి తెచ్చు తో మళ్ళీ వస్తుంది." })}</p>
      )}
      <section className={`v4-card v4-detail ${r.deleted ? "is-deleted" : ""}`}>
        <div className="v4-entry-top">
          <KindBadge kind={BADGE[r.kind]} size={56} />
          <div>
            <p className="v4-entry-what" data-testid="detail-kind">{KIND_LABEL[r.kind][l]}</p>
            <p className={`v4-entry-amt amt ${r.direction === "none" ? "" : r.direction}`} data-testid="detail-amount-big">{r.amount == null ? (r.kind === "job" ? inrOrDash(r.charged) : "—") : `${r.direction === "out" ? "−" : r.direction === "in" ? "+" : ""}₹${formatINR(r.amount)}`}</p>
            <p className="v4-entry-dir" data-testid="detail-direction">{label(DIRECTION[r.direction])}</p>
          </div>
        </div>
        <dl className="v4-dl">
          <dt>{tr({ en: "Who", hi: "Kaun", mr: "कोण", kn: "ಯಾರು", ta: "யார்", te: "ఎవరు" })}</dt><dd>{who}</dd>
          <dt>{tr({ en: "When it happened", hi: "Kab hua", mr: "केव्हा झाले", kn: "ಯಾವಾಗ ಆಯ್ತು", ta: "எப்போது நடந்தது", te: "ఎప్పుడు జరిగింది" })}</dt><dd data-testid="detail-when">{fmtDate(r.date)}{r.time ? `, ${fmtTime(r.time)}` : ""}</dd>
          {r.createdAt && <><dt>{tr({ en: "Written down", hi: "Kab likha", mr: "केव्हा लिहिले", kn: "ಯಾವಾಗ ಬರೆದದ್ದು", ta: "எப்போது எழுதியது", te: "ఎప్పుడు రాసింది" })}</dt><dd className={r.later ? "" : "v4-dd-quiet"} data-testid="detail-written">{stamp(r.createdAt)}</dd></>}
          {r.items?.length ? <><dt>{tr({ en: "What", hi: "Kya", mr: "काय", kn: "ಏನು", ta: "என்ன", te: "ఏమి" })}</dt><dd><ItemList items={r.items} /></dd></> : null}
          {r.kind === "credit" && <>
            <dt>{tr({ en: "Credit given", hi: "Udhaar diya", mr: "उधारी दिली", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்த கடன்", te: "ఇచ్చిన అప్పు" })}</dt><dd>{inrOrDash(r.charged)}</dd>
            <dt>{tr({ en: "Paid back on it", hi: "Is par wapas mila", mr: "यावर परत मिळाले", kn: "ಇದಕ್ಕೆ ವಾಪಸ್ ಬಂದಿದ್ದು", ta: "இதற்குத் திரும்ப வந்தது", te: "దీనికి తిరిగి వచ్చింది" })}</dt><dd>₹{formatINR((r.charged ?? 0) - (r.left ?? 0))}</dd>
            <dt>{tr({ en: "Still to get", hi: "Lena baaki", mr: "घेणे बाकी", kn: "ಇನ್ನೂ ಬರಬೇಕು", ta: "இன்னும் வர வேண்டும்", te: "ఇంకా రావాలి" })}</dt><dd className="amt owed" data-testid="detail-left">₹{formatINR(r.left ?? 0)}</dd>
          </>}
          {(r.kind === "job" || r.kind === "sale") && <>
            <dt>{tr({ en: "Price", hi: "Keemat", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" })}</dt><dd>{inrOrDash(r.charged)}</dd>
            <dt>{tr({ en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" })}</dt><dd>{inrOrDash(r.amount)}</dd>
            {jobLeft != null && jobLeft > 0 && <><dt>{tr({ en: "Still to get", hi: "Lena baaki", mr: "घेणे बाकी", kn: "ಇನ್ನೂ ಬರಬೇಕು", ta: "இன்னும் வர வேண்டும்", te: "ఇంకా రావాలి" })}</dt><dd className="amt owed" data-testid="detail-left">₹{formatINR(jobLeft)}</dd></>}
          </>}
          {r.kind === "to_pay" && <><dt>{tr({ en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "இன்னும் கொடுக்க வேண்டும்", te: "ఇంకా ఇవ్వాలి" })}</dt><dd className="amt owed" data-testid="detail-left">₹{formatINR(r.left ?? 0)}</dd></>}
          <dt>{tr({ en: "Status", hi: "Sthiti", mr: "स्थिती", kn: "ಸ್ಥಿತಿ", ta: "நிலை", te: "స్థితి" })}</dt>
          <dd data-testid="detail-status">{r.deleted ? tr({ en: "Deleted", hi: "Hatai gayi", mr: "काढली", kn: "ಅಳಿಸಲಾಗಿದೆ", ta: "நீக்கப்பட்டது", te: "తొలగించబడింది" }) : r.confirmed ? tr({ en: "Saved", hi: "Save hai", mr: "जतन", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది" }) : tr({ en: "Not confirmed: not counted yet", hi: "Pakki nahi: abhi gini nahi jaati", mr: "पक्की नाही: अजून मोजली नाही", kn: "ಖಚಿತಪಡಿಸಿಲ್ಲ: ಇನ್ನೂ ಲೆಕ್ಕಕ್ಕಿಲ್ಲ", ta: "உறுதி இல்லை: இன்னும் கணக்கில் இல்லை", te: "నిర్ధారించలేదు: ఇంకా లెక్కలోకి రాలేదు" })}</dd>
        </dl>

        <p className="v4-group-title" style={{ margin: "16px 0 6px" }}>{tr({ en: "What you said", hi: "Aapne kya kaha", mr: "तुम्ही काय म्हणालात", kn: "ನೀವು ಹೇಳಿದ್ದು", ta: "நீங்கள் சொன்னது", te: "మీరు చెప్పింది" })}</p>
        <blockquote className="v4-quote" data-testid="detail-words">{r.raw && !r.raw.startsWith("(") ? `“${r.raw}”` : tr({ en: "Written by tapping, not spoken.", hi: "Tap karke likha, bola nahi.", mr: "टॅप करून लिहिले, बोलले नाही.", kn: "ಟ್ಯಾಪ್ ಮಾಡಿ ಬರೆದದ್ದು, ಹೇಳಿದ್ದಲ್ಲ.", ta: "தட்டி எழுதியது, சொன்னது அல்ல.", te: "ట్యాప్ చేసి రాసింది, చెప్పింది కాదు." })}</blockquote>
        <p className="v4-fine">{tr({ en: "Your words are kept as you said them, even if the entry is changed.", hi: "Aapke shabd waise hi rakhe jaate hain, entry badle tab bhi.", mr: "तुमचे शब्द तसेच ठेवले जातात, नोंद बदलली तरी.", kn: "ನಮೂದು ಬದಲಾದರೂ ನಿಮ್ಮ ಮಾತುಗಳು ಹಾಗೆಯೇ ಇರುತ್ತವೆ.", ta: "பதிவு மாறினாலும் உங்கள் வார்த்தைகள் அப்படியே இருக்கும்.", te: "నమోదు మారినా మీ మాటలు అలాగే ఉంటాయి." })}</p>

        <p className="v4-group-title" style={{ margin: "16px 0 6px" }}>{tr({ en: "Changes", hi: "Badlav", mr: "बदल", kn: "ಬದಲಾವಣೆಗಳು", ta: "மாற்றங்கள்", te: "మార్పులు" })}</p>
        {history.length === 0
          ? <p className="v4-fine" data-testid="detail-no-changes">{tr({ en: "No changes since it was saved.", hi: "Save hone ke baad koi badlav nahi.", mr: "जतन झाल्यापासून बदल नाही.", kn: "ಉಳಿಸಿದ ನಂತರ ಯಾವ ಬದಲಾವಣೆಯೂ ಇಲ್ಲ.", ta: "சேமித்த பிறகு மாற்றம் இல்லை.", te: "సేవ్ అయిన తర్వాత మార్పులు లేవు." })}</p>
          : <ul className="v4-history" data-testid="detail-history">
              {history.map((h, i) => (
                <li key={i}>
                  <span className="v4-history-when">{stamp(h.at)}</span>
                  <span>{NOTE[h.note] ? label(NOTE[h.note]) : h.note}{h.amount != null && h.amount !== r.amount ? ` · ${tr({ en: "was", hi: "pehle", mr: "आधी", kn: "ಹಿಂದೆ", ta: "முன்பு", te: "ముందు" })} ₹${formatINR(h.amount)}` : ""}</span>
                </li>
              ))}
            </ul>}

        {r.source === "ledger" && !r.deleted && (
          <form className="v4-inline-form" onSubmit={async (e) => { e.preventDefault(); const n = Math.round(Number(amount)); if (n > 0) { await editLedger(r.id, { amount: n }, "edited by hand"); setSaved(true); } }}>
            <label className="field">{tr({ en: "Correct the amount", hi: "Rakam sudhaarein", mr: "रक्कम दुरुस्त करा", kn: "ಮೊತ್ತ ಸರಿಪಡಿಸಿ", ta: "தொகையைத் திருத்து", te: "మొత్తం సరిచేయి" })}
              <input type="number" inputMode="numeric" min={1} value={amount} onChange={(e) => { setAmount(e.target.value); setSaved(false); }} data-testid="detail-amount" />
            </label>
            <button className="v4-btn primary" type="submit" data-testid="detail-save"><Icon name="check" size={18} />{saved ? tr({ en: "Saved", hi: "Save ho gaya", mr: "जतन झाले", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది" }) : tr({ en: "Save", hi: "Save", mr: "जतन", kn: "ಉಳಿಸಿ", ta: "சேமி", te: "సేవ్ చేయి" })}</button>
          </form>
        )}
        <button className={`v4-btn block ${r.deleted ? "primary" : "danger"}`} style={{ marginTop: 14 }} onClick={() => void del()} disabled={busy} data-testid={r.deleted ? "detail-restore" : "detail-delete"}>
          <Icon name={r.deleted ? "replay" : "trash"} size={18} />{r.deleted ? tr({ en: "Restore", hi: "Wapas laao", mr: "परत आणा", kn: "ಮರಳಿ ತನ್ನಿ", ta: "மீட்டெடு", te: "తిరిగి తెచ్చు" }) : tr({ en: "Delete", hi: "Hatao", mr: "काढा", kn: "ಅಳಿಸಿ", ta: "நீக்கு", te: "తొలగించు" })}
        </button>
        {!r.deleted && <p className="v4-fine">{tr({ en: "A deleted entry is kept and can be brought back.", hi: "Hatai hui entry rakhi jaati hai, wapas laa sakte hain.", mr: "काढलेली नोंद ठेवली जाते, परत आणता येते.", kn: "ಅಳಿಸಿದ ನಮೂದು ಉಳಿಯುತ್ತದೆ, ಮರಳಿ ತರಬಹುದು.", ta: "நீக்கிய பதிவு வைக்கப்படும், திரும்பக் கொண்டு வரலாம்.", te: "తొలగించిన నమోదు ఉంటుంది, తిరిగి తేవచ్చు." })}</p>}
      </section>
    </div>
  );
}
