// One list of every saved record (household entries, salary received, money to pay / paid, service jobs),
// so Records, People & jobs and Overview read the same rows and agree with the assistant's answers.
import { timeOf, writtenLater } from "./when";
import { creditLeft } from "./payback";
import type { LineItem } from "./items";
import { db, getWorker } from "./db";
import { enginesOf, type Engine } from "./categories";
import { obligations } from "./ledger";
import type { Entry, Household, LedgerEntry, SalaryPayment, ScreenLang } from "./types";
import type { ServiceJob } from "./services";
import { nameKey } from "./services";

export type RecordKind = "work" | "leave" | "advance_in" | "extra" | "salary_in" | "to_pay" | "paid" | "job" | "credit" | "credit_paid" | "sale";
export type RecordDir = "in" | "out" | "owed" | "none";

export interface RecordRow {
  key: string;
  source: "entry" | "salary" | "ledger" | "service";
  id: string;
  date: string;
  partyId: string | null; // households/persons; jobs use jobKey
  jobKey: string | null;
  partyName: string;
  kind: RecordKind;
  direction: RecordDir;
  amount: number | null; // null = not recorded
  left?: number; // obligations: still to pay
  charged?: number | null; // jobs
  /** What was taken, sold or bought, item by item (credit, sales, jobs, spending). */
  items?: LineItem[];
  raw: string;
  /** "HH:MM" when it happened, where known (Phase 2). */
  time: string | null;
  /** When it was written down. */
  createdAt?: string;
  /** Written down on another day, or well after the time she said. */
  later: boolean;
  confirmed: boolean;
  deleted: boolean;
  history: number;
}

export const KIND_LABEL: Record<RecordKind, Record<ScreenLang, string>> = {
  work: { en: "Worked", hi: "Kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ ಮಾಡಿದ್ದು", ta: "வேலை செய்தது", te: "పని చేసింది" },
  leave: { en: "Leave", hi: "Chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" },
  advance_in: { en: "Advance", hi: "Advance", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" },
  extra: { en: "Extra work (added to salary)", hi: "Extra kaam (tankhwah mein)", mr: "जादा काम (पगारात)", kn: "ಹೆಚ್ಚುವರಿ ಕೆಲಸ (ಸಂಬಳಕ್ಕೆ ಸೇರಿಸಲಾಗಿದೆ)", ta: "கூடுதல் வேலை (சம்பளத்தில் சேர்க்கப்பட்டது)", te: "అదనపు పని (జీతంలో కలిపారు)" },
  salary_in: { en: "Salary", hi: "Tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" },
  to_pay: { en: "Amount owed (planned)", hi: "Bakaya (abhi diya nahi)", mr: "बाकी (अजून दिले नाही)", kn: "ಕೊಡಬೇಕಾದ ಮೊತ್ತ (ಯೋಜಿತ)", ta: "கொடுக்க வேண்டிய தொகை (திட்டம்)", te: "ఇవ్వాల్సిన మొత్తం (అనుకున్నది)" },
  paid: { en: "Payment", hi: "Bhugtaan", mr: "भरणा", kn: "ಪಾವತಿ", ta: "கொடுத்த பணம்", te: "చెల్లింపు" },
  job: { en: "Service job", hi: "Service kaam", mr: "सेवेचे काम", kn: "ಸೇವಾ ಕೆಲಸ", ta: "சேவை வேலை", te: "సేవా పని" },
  credit: { en: "Credit given (they owe you)", hi: "Udhaar diya (lena baaki)", mr: "उधार दिले (घेणे बाकी)", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು (ಬರಬೇಕು)", ta: "கடன் கொடுத்தது (வர வேண்டும்)", te: "అప్పు ఇచ్చింది (రావాలి)" },
  credit_paid: { en: "Credit paid back", hi: "Udhaar wapas mila", mr: "उधारी परत मिळाली", kn: "ಸಾಲ ವಾಪಸ್ ಬಂತು", ta: "கடன் திரும்பக் கிடைத்தது", te: "అప్పు తిరిగి వచ్చింది" },
  sale: { en: "Sale", hi: "Bikri", mr: "विक्री", kn: "ಮಾರಾಟ", ta: "விற்பனை", te: "అమ్మకం" },
};

export interface AllData {
  households: Household[];
  entries: Entry[];
  payments: SalaryPayment[];
  ledger: LedgerEntry[];
  /** Udhaar, jobs and sales still counted (deleted ones left out): every total reads these. */
  services: ServiceJob[];
  /** All of them, deleted too: only the list of entries shows those (as deleted, restorable). */
  servicesAll?: ServiceJob[];
  /** Her kinds of work: rows saved before Phase 2 carry no credit mark, so a credit-book-only shop's rows are credit. */
  engines?: Set<Engine>;
}

export async function loadAll(): Promise<AllData> {
  const [households, entries, payments, ledger, services, worker] = await Promise.all([
    db.households.toArray(), db.entries.toArray(), db.payments.toArray(), db.ledger.toArray(), db.services.toArray(), getWorker(),
  ]);
  return { households, entries, payments, ledger, services: services.filter((j) => !j.deleted), servicesAll: services, engines: enginesOf(worker) };
}

/** What is still to come on each udhaar entry: everything a customer paid back settles their oldest udhaar first. */
/** What is left on each udhaar entry: payments pay the entries they name first, then the oldest. */
export const openCredit = creditLeft;

/** Time fields of a record row. */
function when(r: { date: string; time?: string; created_at?: string }): Pick<RecordRow, "time" | "createdAt" | "later"> {
  return { time: timeOf(r), ...(r.created_at ? { createdAt: r.created_at } : {}), later: writtenLater(r) };
}

export function buildRows(d: AllData): RecordRow[] {
  const name = (id: string) => d.households.find((h) => h.id === id)?.display_name ?? "?";
  const rows: RecordRow[] = [];
  for (const e of d.entries) {
    const kind: RecordKind = e.type === "advance" ? "advance_in" : e.type;
    rows.push({
      key: `entry:${e.id}`, source: "entry", id: e.id, date: e.date, partyId: e.household_id, jobKey: null, partyName: name(e.household_id), kind,
      direction: e.type === "advance" ? "in" : "none", amount: e.type === "advance" || e.type === "extra" ? e.amount : null,
      raw: e.raw_text, ...when(e), confirmed: e.confirmed, deleted: !!e.deleted, history: e.history?.length ?? 0,
    });
  }
  for (const p of d.payments) {
    rows.push({
      key: `salary:${p.id}`, source: "salary", id: p.id, date: p.date, partyId: p.household_id, jobKey: null, partyName: name(p.household_id), kind: "salary_in",
      direction: "in", amount: p.amount, raw: p.note, ...when(p), confirmed: true, deleted: !!p.deleted, history: p.history?.length ?? 0,
    });
  }
  const left = new Map(obligations(d.ledger).map((s) => [s.o.id, s.left]));
  for (const l of d.ledger) {
    rows.push({
      key: `ledger:${l.id}`, source: "ledger", id: l.id, date: l.date, partyId: l.party_id, jobKey: null, partyName: name(l.party_id),
      kind: l.kind === "obligation" ? "to_pay" : "paid", direction: l.kind === "obligation" ? "owed" : "out", amount: l.amount,
      left: l.kind === "obligation" ? left.get(l.id) ?? l.amount : undefined, raw: l.raw_text, ...when(l), confirmed: true, deleted: !!l.deleted, history: l.history?.length ?? 0, ...(l.items?.length ? { items: l.items } : {}),
    });
  }
  // A name is a customer when any of its rows is udhaar (as on People and Today): some udhaar was saved unmarked.
  const creditNames = new Set(d.services.filter((j) => j.credit).map((j) => nameKey(j.name)));
  const isCredit = (j: ServiceJob) => !!j.credit || (!j.sale && (creditNames.has(nameKey(j.name)) || (!j.created_at && !!d.engines?.has("credit") && !d.engines.has("jobs"))));
  // Balances run over every row with a price, as the credit book total does; only udhaar rows show it.
  const creditLeft = openCredit(d.services);
  for (const j of d.servicesAll ?? d.services) {
    // Credit book rows say what they are: udhaar given (they owe her), paid back, or a cash sale.
    const creditBook = isCredit(j);
    const kind: RecordKind = creditBook ? (j.charged != null ? "credit" : "credit_paid") : j.sale ? "sale" : "job";
    const owed = kind === "credit";
    rows.push({
      key: `service:${j.id}`, source: "service", id: j.id, date: j.date, partyId: null, jobKey: nameKey(j.name), partyName: j.name, kind,
      direction: owed ? "owed" : j.received !== null ? "in" : "none", amount: owed ? j.charged : j.received, charged: j.charged,
      ...(owed ? { left: creditLeft.get(j.id) ?? Math.max(0, (j.charged ?? 0) - (j.received ?? 0)) } : {}), raw: j.raw, ...when(j), confirmed: true, deleted: !!j.deleted, history: j.history?.length ?? 0, ...(j.items?.length ? { items: j.items } : {}),
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || (b.time ?? "").localeCompare(a.time ?? "") || a.key.localeCompare(b.key));
}

export interface RecordFilter {
  q?: string;
  party?: string; // household/person id or "job:<key>"
  period?: string; // "", YYYY-MM or YYYY-MM-DD
  from?: string;
  to?: string;
  dir?: "" | "in" | "out";
  kind?: "" | RecordKind;
  open?: boolean; // obligations with something still to pay
  deleted?: boolean;
}

export function filterRows(rows: RecordRow[], f: RecordFilter): RecordRow[] {
  const q = (f.q ?? "").trim().toLowerCase();
  return rows.filter((r) => {
    if (!f.deleted && r.deleted) return false;
    if (f.party) {
      if (f.party.startsWith("job:")) { if (r.jobKey !== f.party.slice(4)) return false; }
      else if (r.partyId !== f.party) return false;
    }
    if (f.period && !r.date.startsWith(f.period)) return false;
    if (f.from && r.date < f.from) return false;
    if (f.to && r.date > f.to) return false;
    if (f.dir === "in" && r.direction !== "in") return false;
    if (f.dir === "out" && r.direction !== "out" && r.direction !== "owed") return false;
    if (f.kind && r.kind !== f.kind) return false;
    if (f.open && !(r.kind === "to_pay" && (r.left ?? 0) > 0)) return false;
    // A job row matches on its own name/amount: several jobs share one spoken sentence.
    if (q && !`${r.partyName} ${r.kind === "job" ? "" : r.raw} ${r.amount ?? ""} ${r.date} ${(r.items ?? []).map((x) => x.name).join(" ")}`.toLowerCase().includes(q)) return false;
    return true;
  });
}

export function parseQuery(hash: string): Record<string, string> {
  const i = hash.indexOf("?");
  if (i < 0) return {};
  return Object.fromEntries(new URLSearchParams(hash.slice(i + 1)).entries());
}

export function recordsHref(f: Record<string, string | boolean | undefined>): string {
  const sp = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v !== undefined && v !== "" && v !== false) sp.set(k, String(v));
  const s = sp.toString();
  return `#/records${s ? `?${s}` : ""}`;
}
