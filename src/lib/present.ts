// plan.md Phase 4 — information presentation.
// One answer object (Insight) becomes a headline line, a money table (templates T1–T5) and the WhatsApp text.
// The spoken reply comes from the same answer (lib/answers.ts), so all four always carry the same figures
// (present.test.ts checks this).
import { fmtTime, timeOf } from "./when";
import { itemsLine } from "./items";
import type { BreakdownRow, Direction, Insight } from "./answers";
import type { Measure } from "./assistant";
import type { ScreenLang } from "./types";
import type { ServiceJob } from "./services";
import { formatINR } from "./numbers";
import { iso, MONTH_NAMES } from "./dates";

type L3 = Record<ScreenLang, string>;
export const rupees = (n: number) => `₹${formatINR(n)}`;

export type Cell = string | { text: string; href: string };
export interface Column { key: string; label: string; num?: boolean }
export interface TableRow { id: string; cells: Record<string, Cell>; strong?: boolean; dir?: Direction }
export interface MoneyTableModel {
  template: "T1" | "T2" | "T3" | "T4" | "T5";
  caption: string;
  columns: Column[];
  rows: TableRow[]; // newest first wherever rows have dates
  total?: TableRow;
  empty?: string;
}
export interface Headline {
  amount: number | null; // null = nothing recorded
  figure: string; // "₹300", or "Nothing recorded"
  what: string; // "Advance received"
  who: string | null; // "Sharma ji"
  when: string; // "Nov 2026"
  dir: Direction;
  line: string; // "₹300 · Advance received · Sharma ji · Nov 2026"
}

export const cellText = (c: Cell | undefined): string => (c == null ? "" : typeof c === "string" ? c : c.text);

const WHAT: Record<Measure, L3> = {
  balance_due: { en: "Still to receive", hi: "Milna baaki", mr: "मिळायचे बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" },
  advance_in: { en: "Advance received", hi: "Advance mila", mr: "उचल मिळाली", kn: "ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿತು", ta: "அட்வான்ஸ் கிடைத்தது", te: "అడ్వాన్స్ వచ్చింది" },
  salary_received: { en: "Salary received", hi: "Tankhwah mili", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" },
  to_pay: { en: "Still to pay", hi: "Dena baaki", mr: "द्यायचे बाकी", kn: "ಇನ್ನೂ ಕೊಡಬೇಕು", ta: "இன்னும் கொடுக்க வேண்டும்", te: "ఇంకా ఇవ్వాలి" },
  paid_out: { en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" },
};
const EXCESS: L3 = { en: "Received more than due", hi: "Banta se zyada mila", mr: "देयपेक्षा जास्त मिळाले", kn: "ಬರಬೇಕಾದ್ದಕ್ಕಿಂತ ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ", ta: "வர வேண்டியதைவிட அதிகம் கிடைத்தது", te: "రావాల్సిన దానికంటే ఎక్కువ వచ్చింది" };
const EVERYONE: L3 = { en: "Everyone", hi: "Sab", mr: "सगळे", kn: "ಎಲ್ಲರೂ", ta: "எல்லோரும்", te: "అందరూ" };
const NOTHING: L3 = { en: "Nothing recorded", hi: "Kuch darj nahi", mr: "काही नोंद नाही", kn: "ಏನೂ ಬರೆದಿಲ್ಲ", ta: "எதுவும் பதியவில்லை", te: "ఏమీ రాయలేదు" };
const NO_ROWS: L3 = { en: "No saved records match.", hi: "Koi saved record nahi mila.", mr: "जुळणारी नोंद नाही.", kn: "ಉಳಿಸಿದ ಯಾವ ದಾಖಲೆಯೂ ಹೊಂದುವುದಿಲ್ಲ.", ta: "சேமித்த எந்தப் பதிவும் பொருந்தவில்லை.", te: "సేవ్ చేసిన ఏ రికార్డూ సరిపోలేదు." };
const TOTAL: L3 = { en: "Total", hi: "Kul", mr: "एकूण", kn: "ಒಟ್ಟು", ta: "மொத்தம்", te: "మొత్తం" };
const COL = {
  date: { en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" },
  item: { en: "Item", hi: "Vivaran", mr: "तपशील", kn: "ವಿಷಯ", ta: "விவரம்", te: "అంశం" },
  amount: { en: "Amount", hi: "Rakam", mr: "रक्कम", kn: "ಮೊತ್ತ", ta: "தொகை", te: "మొత్తం" },
  from: { en: "Received from", hi: "Kisse mila", mr: "कोणाकडून", kn: "ಯಾರಿಂದ ಸಿಕ್ಕಿತು", ta: "யாரிடமிருந்து கிடைத்தது", te: "ఎవరి నుండి వచ్చింది" },
  to: { en: "Paid to", hi: "Kisko diya", mr: "कोणाला", kn: "ಯಾರಿಗೆ ಕೊಟ್ಟಿದ್ದು", ta: "யாருக்குக் கொடுத்தது", te: "ఎవరికి ఇచ్చింది" },
  items: { en: "What", hi: "Kya liya", mr: "काय", kn: "ಏನು", ta: "என்ன", te: "ఏమి" },
  words: { en: "Words she used", hi: "Aapke shabd", mr: "तुमचे शब्द", kn: "ಅವರು ಹೇಳಿದ ಮಾತು", ta: "அவர் சொன்ன வார்த்தைகள்", te: "ఆమె చెప్పిన మాటలు" },
  received: { en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" },
  paid: { en: "Paid", hi: "Diya", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" },
  entry: { en: "Entry", hi: "Entry", mr: "नोंद", kn: "ನಮೂದು", ta: "பதிவு", te: "నమోదు" },
  status: { en: "Status", hi: "Sthiti", mr: "स्थिती", kn: "ಸ್ಥಿತಿ", ta: "நிலை", te: "స్థితి" },
  job: { en: "Job", hi: "Kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" },
  price: { en: "Price", hi: "Daam", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" },
  balance: { en: "Balance", hi: "Baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" },
  figure: { en: "Figure", hi: "Aankda", mr: "आकडा", kn: "ಸಂಖ್ಯೆ", ta: "தொகை", te: "సంఖ్య" },
  opens: { en: "Opens", hi: "Kholta hai", mr: "उघडते", kn: "ತೆರೆಯುತ್ತದೆ", ta: "திறக்கும்", te: "తెరుస్తుంది" },
} satisfies Record<string, L3>;

function shortMonth(m: number, l: ScreenLang): string {
  return l === "mr" || l === "kn" || l === "ta" || l === "te" ? MONTH_NAMES[l][m - 1] : MONTH_NAMES.en[m - 1].slice(0, 3);
}
/** "Nov 2026", "26 Nov", "Today", or "as of today" — Latin on the English and Hinglish screens. */
export function periodLabel(key: string, l: ScreenLang, today = new Date()): string {
  if (!key) return { en: "as of today", hi: "aaj tak", mr: "आजपर्यंत", kn: "ಇವತ್ತಿನವರೆಗೆ", ta: "இன்று வரை", te: "ఈరోజు వరకు" }[l];
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m) return key;
  if (!d) return `${shortMonth(m, l)} ${y}`;
  if (key === iso(today)) return { en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" }[l];
  return `${d} ${shortMonth(m, l)}`;
}
/** "11 Dec, 5:00 pm" (the time where known), "Dec 2026" for a whole month. */
function dateCell(key: string, l: ScreenLang, time?: string | null): string {
  const [y, m, d] = key.split("-").map(Number);
  if (!y || !m) return key;
  return d ? `${d} ${shortMonth(m, l)}${time ? ", " + fmtTime(time) : ""}` : `${shortMonth(m, l)} ${y}`;
}
/** A row label on this screen: Hinglish (Latin) on the Hinglish screen, never Devanagari there. */
export function rowLabel(r: BreakdownRow, l: ScreenLang): string {
  return l === "hi" ? (r.hl ?? r.label.en) : r.label[l];
}
const newestFirst = (rows: BreakdownRow[]) => [...rows].sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "") || a.id.localeCompare(b.id));

/** The headline: amount · what · who · when. */
export function headline(ins: Insight, l: ScreenLang, today = new Date()): Headline {
  const m = ins.measure;
  const excess = m === "balance_due" && ins.direction === "in";
  const what = m ? (excess ? EXCESS[l] : WHAT[m][l]) : ins.title[l];
  const who = ins.who?.[l] ?? (m === "to_pay" || m === "paid_out" ? EVERYONE[l] : null);
  const when = m ? periodLabel(ins.periodKey ?? "", l, today) : ins.period[l];
  const figure = ins.amount == null ? NOTHING[l] : rupees(ins.amount);
  // Money still to come in is "received" in colour and words (teal); amber is only for money she must pay.
  const dir = m === "balance_due" ? "in" : ins.direction;
  return { amount: ins.amount, figure, what, who, when, dir, line: [figure, what, who, when].filter(Boolean).join(" · ") };
}

/** The records behind an answer, as the template for its measure (T1 statement, T2 money in/out, T3 money to pay). */
export function tableFor(ins: Insight, l: ScreenLang, today = new Date()): MoneyTableModel {
  const h = headline(ins, l, today);
  const caption = [h.what, h.who, h.when].filter(Boolean).join(" · ");
  const empty = NO_ROWS[l];
  // The total's label sits in the first column (its row header); the other text columns stay blank.
  const total = (label: string, amount: number | null, first: string, extra: Record<string, Cell> = {}): TableRow | undefined =>
    amount == null ? undefined : { id: "total", strong: true, dir: ins.direction, cells: { ...extra, [first]: label, amount: rupees(amount) } };

  if (ins.measure === "balance_due") {
    return {
      template: "T1", caption, empty,
      columns: [{ key: "label", label: COL.item[l] }, { key: "amount", label: COL.amount[l], num: true }],
      rows: ins.rows.map((r) => ({ id: r.id, strong: r.id.endsWith(":due"), dir: r.direction, cells: { label: rowLabel(r, l), amount: rupees(r.amount) } })),
      total: ins.rows.length ? total(h.what, ins.amount, "label") : undefined,
    };
  }
  if (ins.measure === "to_pay") {
    const everyone = !ins.who;
    const status = (r: BreakdownRow) => r.direction === "owed"
      ? (r.left === 0 ? { en: "Settled", hi: "Chuk gaya", mr: "चुकते", kn: "ತೀರಿದೆ", ta: "தீர்ந்தது", te: "తీరింది" }[l] : `${rupees(r.left ?? r.amount)} ${{ en: "left", hi: "baaki", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" }[l]}`)
      : { en: "Done", hi: "Ho gaya", mr: "झाले", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" }[l];
    return {
      template: "T3", caption, empty,
      columns: [{ key: "date", label: COL.date[l] }, { key: "entry", label: COL.entry[l] }, { key: "status", label: COL.status[l] }, { key: "amount", label: COL.amount[l], num: true }],
      rows: newestFirst(ins.rows).map((r) => ({
        id: r.id, dir: r.direction,
        cells: { date: dateCell(r.date, l, r.time), entry: (everyone ? `${rowLabel(r, l)} · ${r.who?.[l] ?? r.partyName}` : rowLabel(r, l)) + (r.items ? ` · ${r.items}` : ""), status: status(r), amount: rupees(r.amount) },
      })),
      total: total(`${h.what}, ${h.when}`, ins.amount, "date", { entry: "", status: "" }),
    };
  }
  // T2 — money in (advances, salary) or money paid out
  const out = ins.measure === "paid_out";
  return {
    template: "T2", caption, empty,
    columns: [
      { key: "date", label: COL.date[l] }, { key: "who", label: (out ? COL.to : COL.from)[l] }, { key: "words", label: COL.words[l] },
      { key: "amount", label: (out ? COL.paid : COL.received)[l], num: true },
    ],
    rows: newestFirst(ins.rows).map((r) => ({
      id: r.id, dir: r.direction,
      cells: { date: dateCell(r.date, l, r.time), who: r.who?.[l] ?? r.partyName, words: (r.items ? `${r.items} · ` : "") + (r.raw ? `“${r.raw}”` : rowLabel(r, l)), amount: rupees(r.amount) },
    })),
    total: total(`${TOTAL[l]}, ${h.when}`, ins.amount, "date", { who: "", words: "" }),
  };
}

/** T4 — service jobs (one day or one vehicle). Unknown amounts stay "—" and are left out of the totals. */
export function jobsTable(jobs: ServiceJob[], l: ScreenLang, caption: string, opts: { showJob?: boolean } = {}): MoneyTableModel {
  const sum = (f: (j: ServiceJob) => number | null) => jobs.reduce((a, j) => a + (f(j) ?? 0), 0);
  // A price with nothing received yet (credit, a job not paid) is all still to come; no price, no balance.
  const bal = (j: ServiceJob) => (j.charged != null ? j.charged - (j.received ?? 0) : null);
  const money = (n: number | null) => (n == null ? "—" : rupees(n));
  const showJob = opts.showJob ?? true;
  const showItems = jobs.some((j) => j.items?.length);
  return {
    template: "T4", caption, empty: NO_ROWS[l],
    columns: [
      { key: "date", label: COL.date[l] }, ...(showJob ? [{ key: "job", label: COL.job[l] }] : []), ...(showItems ? [{ key: "items", label: COL.items[l] }] : []), { key: "words", label: COL.words[l] },
      { key: "price", label: COL.price[l], num: true }, { key: "received", label: COL.received[l], num: true }, { key: "balance", label: COL.balance[l], num: true },
    ],
    rows: [...jobs].sort((a, b) => b.date.localeCompare(a.date) || (timeOf(b) ?? "").localeCompare(timeOf(a) ?? "")).map((j) => ({
      id: j.id, dir: "in" as Direction,
      cells: { date: dateCell(j.date, l, timeOf(j)), job: j.name, items: itemsLine(j.items), words: j.raw ? `“${j.raw}”` : "", price: money(j.charged), received: money(j.received), balance: money(bal(j)) },
    })),
    total: jobs.length ? { id: "total", strong: true, cells: { date: TOTAL[l], job: "", items: "", words: "", price: rupees(sum((j) => j.charged)), received: rupees(sum((j) => j.received)), balance: rupees(sum(bal)) } } : undefined,
  };
}

export interface OverviewFigure { key: string; label: string; amount: number | null; dir: Direction | "expected"; opens: { text: string; href: string } }
/** T5 — the overview figures for a period, each opening the records behind it. */
export function overviewTable(figs: OverviewFigure[], l: ScreenLang, caption: string): MoneyTableModel {
  return {
    template: "T5", caption,
    columns: [{ key: "label", label: COL.figure[l] }, { key: "amount", label: COL.amount[l], num: true }, { key: "opens", label: COL.opens[l] }],
    rows: figs.map((f) => ({ id: f.key, dir: f.dir === "expected" ? "none" : f.dir, cells: { label: f.label, amount: f.amount == null ? "—" : rupees(f.amount), opens: f.opens } })),
  };
}

/** WhatsApp text from the same headline and table: bold headline, one line per row, bold total. */
export function whatsappText(h: Headline | null, t: MoneyTableModel, footer = "Mera Hisaab"): string {
  const nums = t.columns.filter((c) => c.num);
  const words = t.columns.filter((c) => !c.num);
  const line = (r: TableRow) => {
    const text = words.map((c) => cellText(r.cells[c.key])).filter(Boolean).join(" · ");
    const money = nums.map((c) => ({ c, v: cellText(r.cells[c.key]) })).filter((x) => x.v && x.v !== "—")
      .map((x) => (nums.length > 1 ? `${x.c.label} ${x.v}` : x.v)).join(", ");
    return money ? `${text}: ${money}` : text;
  };
  const out: string[] = [];
  if (h) out.push(`*${h.line}*`);
  else out.push(`*${t.caption}*`);
  for (const r of t.rows) out.push(line(r));
  if (t.total) out.push(`*${line(t.total)}*`);
  out.push(`— ${footer}`);
  return out.join("\n").replace(/\u00a0/g, " "); // screen-only non-breaking spaces become plain ones in a message
}

/** Opens WhatsApp (or the phone's share sheet) with the text. Cancelling the share sheet stays here. */
export async function shareText(text: string): Promise<"shared" | "whatsapp" | "cancelled"> {
  const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
  if (nav.share) {
    try { await nav.share({ text }); return "shared"; } catch { return "cancelled"; }
  }
  window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener");
  return "whatsapp";
}
