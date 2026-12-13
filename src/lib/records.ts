// One list of every saved record (household entries, salary received, money to pay / paid, service jobs),
// so Records, People & jobs and Overview read the same rows and agree with the assistant's answers.
import { db } from "./db";
import { obligations } from "./ledger";
import { spendWhat } from "./categories";
import type { Entry, Household, LedgerEntry, SalaryPayment, ScreenLang } from "./types";
import type { ServiceJob } from "./services";
import { nameKey } from "./services";

export type RecordKind = "work" | "leave" | "advance_in" | "extra" | "salary_in" | "to_pay" | "paid" | "job" | "money_in";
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
  raw: string;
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
  money_in: { en: "Money in", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಬಂತು", ta: "பணம் வந்தது", te: "డబ్బు వచ్చింది" },
};

export interface AllData {
  households: Household[];
  entries: Entry[];
  payments: SalaryPayment[];
  ledger: LedgerEntry[];
  services: ServiceJob[];
}

export async function loadAll(): Promise<AllData> {
  const [households, entries, payments, ledger, services] = await Promise.all([
    db.households.toArray(), db.entries.toArray(), db.payments.toArray(), db.ledger.toArray(), db.services.toArray(),
  ]);
  return { households, entries, payments, ledger, services };
}

export function buildRows(d: AllData): RecordRow[] {
  const name = (id: string) => d.households.find((h) => h.id === id)?.display_name ?? "?";
  const rows: RecordRow[] = [];
  for (const e of d.entries) {
    const kind: RecordKind = e.type === "advance" ? "advance_in" : e.type;
    rows.push({
      key: `entry:${e.id}`, source: "entry", id: e.id, date: e.date, partyId: e.household_id, jobKey: null, partyName: name(e.household_id), kind,
      direction: e.type === "advance" ? "in" : "none", amount: e.type === "advance" || e.type === "extra" ? e.amount : null,
      raw: e.raw_text, confirmed: e.confirmed, deleted: !!e.deleted, history: e.history?.length ?? 0,
    });
  }
  for (const p of d.payments) {
    rows.push({
      key: `salary:${p.id}`, source: "salary", id: p.id, date: p.date, partyId: p.household_id, jobKey: null, partyName: name(p.household_id), kind: "salary_in",
      direction: "in", amount: p.amount, raw: p.note, confirmed: true, deleted: !!p.deleted, history: p.history?.length ?? 0,
    });
  }
  const left = new Map(obligations(d.ledger).map((s) => [s.o.id, s.left]));
  for (const l of d.ledger) {
    rows.push({
      key: `ledger:${l.id}`, source: "ledger", id: l.id, date: l.date, partyId: l.kind === "payment_in" ? null : l.party_id, jobKey: null, partyName: l.kind === "payment_in" ? spendWhat(l) || "Money in" : (l.party_id.startsWith("spend-") && spendWhat(l)) || name(l.party_id),
      kind: l.kind === "obligation" ? "to_pay" : l.kind === "payment_in" ? "money_in" : "paid", direction: l.kind === "obligation" ? "owed" : l.kind === "payment_in" ? "in" : "out", amount: l.amount,
      left: l.kind === "obligation" ? left.get(l.id) ?? l.amount : undefined, raw: l.raw_text, confirmed: true, deleted: !!l.deleted, history: l.history?.length ?? 0,
    });
  }
  for (const j of d.services) {
    rows.push({
      key: `service:${j.id}`, source: "service", id: j.id, date: j.date, partyId: null, jobKey: nameKey(j.name), partyName: j.name, kind: "job",
      direction: j.received !== null ? "in" : "none", amount: j.received, charged: j.charged, raw: j.raw, confirmed: true, deleted: false, history: 0,
    });
  }
  return rows.sort((a, b) => b.date.localeCompare(a.date) || a.key.localeCompare(b.key));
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
    if (q && !`${r.partyName} ${r.kind === "job" ? "" : r.raw} ${r.amount ?? ""} ${r.date}`.toLowerCase().includes(q)) return false;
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
