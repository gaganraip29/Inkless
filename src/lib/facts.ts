// What the agent knows about her diary: a short, exact "facts sheet" built from her own records for every
// turn, so the model can answer any question ("did Abhishek give extra?", "who has not paid rent?", "what did
// I write yesterday?") and understand remarks about things already written, instead of only picking from
// fixed question types. The app does all the sums here; the model only reads them.
//
//   her records ──► diaryFacts (sums, dates, extra / still due, today's records) ──► the agent's prompt
//   the model's reply ──► checkAnswer (every amount must come from the facts) ──► spoken, or the app's own answer
//
// This is retrieval for a small, structured diary: the people her sentence is about (any script) get every
// detail; everyone else one line. No vector search is needed: the diary is small and exact.
import { computePayday } from "./payday";
import { creditByCustomer, SPEND_HEADS } from "./categories";
import { toPay } from "./ledger";
import { mentions, sameName, type ServiceJob } from "./services";
import { formatINR } from "./numbers";
import { findParty } from "./assistant";
import { addDays, iso, monthKey } from "./dates";
import { isEmployer, type Entry, type Household, type LedgerEntry, type SalaryPayment } from "./types";

export interface Diary {
  households: Household[];
  entries: Entry[];
  payments: SalaryPayment[];
  jobs: ServiceJob[];
  ledger: LedgerEntry[];
}

export interface Facts {
  text: string;
  /** Every amount the facts mention (for checking the model's answer). */
  numbers: number[];
  /** The people the sentence is about, by display name. */
  focus: string[];
}

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = MONTHS.map((m) => m.slice(0, 3));
const rs = (n: number) => `₹${formatINR(Math.round(n))}`;
const dayName = (d: string) => `${Number(d.slice(8, 10))} ${SHORT[Number(d.slice(5, 7)) - 1]}`;
const monthName = (key: string) => `${MONTHS[Number(key.slice(5, 7)) - 1]} ${key.slice(0, 4)}`;
const prevMonth = (key: string) => {
  const y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7));
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
};
const live = <T extends { deleted?: boolean }>(rows: T[]) => rows.filter((r) => !r.deleted);
const namesOf = (h: Household) => [h.display_name, ...h.aliases];
const headName = (partyId: string) => {
  const id = partyId.replace(/^spend-/, "");
  return SPEND_HEADS.find((s) => s.id === id)?.name.en.toLowerCase() ?? id;
};

/** One money / work record in plain words, for the "recent records" list. */
interface Rec { date: string; at: string; who: string; text: string }

/**
 * The facts sheet for one turn. `text` is her sentence (the people in it get full detail), `lastParty` the person
 * the conversation is about, `pendingParty` the person in the entry on screen.
 */
export function diaryFacts(d: Diary, today: Date, opts: { text?: string; lastParty?: string | null; pendingParty?: string | null } = {}): Facts {
  const month = monthKey(today);
  const last = prevMonth(month);
  const hh = d.households.filter((h) => !h.demo);
  const entries = live(d.entries).filter((e) => e.confirmed !== false);
  const payments = live(d.payments);
  const ledger = live(d.ledger);
  const book = creditByCustomer(d.jobs);
  const text = opts.text ?? "";

  // ---- who the sentence is about (any script), then the conversation's person
  const focus = new Set<string>();
  for (const h of hh) if (text && namesOf(h).some((n) => n.trim().length > 1 && mentions(text, n))) focus.add(h.id);
  // spellings the exact match misses (Tamil has no "bh": அபிஷேக் = Abhishek): the app's fuzzy match
  const fuzzy = text ? findParty(text, hh) : null;
  if (fuzzy) focus.add(fuzzy.id);
  const named = (n: string | null | undefined) => n ? hh.find((h) => namesOf(h).some((x) => sameName(x, n))) : undefined;
  for (const n of [opts.lastParty, opts.pendingParty]) { const h = named(n); if (h) focus.add(h.id); }
  const focusCustomers = new Set(book.filter((c) => (text && mentions(text, c.name)) || [opts.lastParty, opts.pendingParty].some((n) => n && sameName(n, c.name))).map((c) => c.key));
  const small = hh.length + book.length <= 8; // a small diary: everyone in full

  const creditOf = (h: Household) => book.find((c) => namesOf(h).some((n) => sameName(n, c.name)));
  const merged = new Set<string>();
  const people: string[] = [];
  const paidLine = (items: { date: string; amount: number; note?: string }[]) =>
    items.map((x) => `${rs(x.amount)} on ${dayName(x.date)}${x.note ? ` (${x.note})` : ""}`).join(", ");

  /** A tenant's / student's month, or the salary at a house she works for. */
  const monthOf = (h: Household, key: string, full: boolean): string => {
    const es = entries.filter((e) => e.household_id === h.id && e.date.startsWith(key));
    const pays = payments.filter((p) => p.household_id === h.id && p.pay_month === key);
    const p = computePayday(h, es, key, pays);
    const label = key === month ? `This month (${monthName(key)})` : monthName(key);
    if (!es.length && !pays.length && (!p.monthly_pay || key < h.created_at.slice(0, 7))) return ""; // before she added them: nothing was due
    if (h.collect) {
      const items = [
        ...es.filter((e) => e.type === "advance").map((e) => ({ date: e.date, at: e.created_at, amount: e.amount, note: "noted as advance" })),
        ...pays.map((x) => ({ date: x.date, at: x.created_at, amount: x.amount })),
      ].sort((a, b) => (a.date + a.at).localeCompare(b.date + b.at));
      const paid = items.reduce((a, x) => a + x.amount, 0);
      const owed = p.monthly_pay + p.extras - p.leave_deduction;
      const bal = owed - paid;
      const status = bal > 0 ? `${rs(bal)} still to pay` : bal < 0 ? `paid ${rs(-bal)} MORE than due (${rs(-bal)} extra)` : "fully paid";
      if (!items.length) return `${label}: rent/fee ${rs(owed)}${p.extras ? ` (incl. ${rs(p.extras)} extra charges)` : ""}; nothing paid yet; ${status}.`;
      let s = `${label}: rent/fee ${rs(owed)}${p.extras ? ` (incl. ${rs(p.extras)} extra charges)` : ""}; paid ${rs(paid)} in all${full ? ` (${paidLine(items)})` : ""}; ${status}.`;
      if (full && items.length) {
        const lastPay = items[items.length - 1];
        s += ` Before the latest payment (${rs(lastPay.amount)} on ${dayName(lastPay.date)}), ${bal + lastPay.amount > 0 ? `${rs(bal + lastPay.amount)} was still due` : "nothing was due"}.`;
      }
      return s;
    }
    // a house she works for
    const bits = [`pay ${rs(p.monthly_pay)}`];
    if (p.days_worked) bits.push(`worked ${p.days_worked} day${p.days_worked > 1 ? "s" : ""}`);
    if (p.leave_days) bits.push(`${p.leave_days} leave day${p.leave_days > 1 ? "s" : ""}${p.leave_deduction ? ` (${rs(p.leave_deduction)} cut)` : ""}`);
    if (p.advances) bits.push(`advance taken ${rs(p.advances)}${full ? ` (${paidLine(es.filter((e) => e.type === "advance"))})` : ""}`);
    if (p.extras) bits.push(`extra work ${rs(p.extras)}`);
    bits.push(`salary due ${rs(p.due)}`);
    bits.push(p.received ? `received ${rs(p.received)}${full ? ` (${paidLine(pays)})` : ""}` : "salary not received yet");
    bits.push(p.balance > 0 ? `${rs(p.balance)} still to get` : p.balance < 0 ? `got ${rs(-p.balance)} MORE than due` : "fully paid");
    return `${label}: ${bits.join("; ")}.`;
  };

  for (const h of hh.slice(0, 60)) {
    const full = small || focus.has(h.id);
    const also = h.aliases.filter((a) => !h.display_name.toLowerCase().includes(a.toLowerCase())).slice(0, 3);
    const head = `- ${h.display_name}${also.length ? ` (also written ${also.join(", ")})` : ""}`;
    const lines: string[] = [];
    if (isEmployer(h)) {
      lines.push(h.collect ? `${head}: tenant/student; pays her rent/fee ${rs(h.monthly_pay)} a month.` : `${head}: a place she works; pays her ${rs(h.monthly_pay)} a month.`);
      const now = monthOf(h, month, full);
      if (now) lines.push(`  ${now}`);
      if (full) { const before = monthOf(h, last, false); lines.push(`  ${before || `${monthName(last)}: nothing written.`}`); }
    } else lines.push(`${head}: a person she deals with (customer / someone she pays).`);
    // what she owes them
    const owe = toPay(ledger.filter((r) => r.party_id === h.id), h.id);
    if (owe.left > 0) lines.push(`  SHE OWES ${h.display_name} ${rs(owe.left)}${full ? ` (${owe.items.filter((s) => s.left > 0).map((s) => `${rs(s.o.amount)} written ${dayName(s.o.date)}${s.paid ? `, ${rs(s.paid)} paid back` : ""}`).join("; ")})` : ""}.`);
    const out = ledger.filter((r) => r.party_id === h.id && r.kind === "payment_out" && r.date.startsWith(month));
    if (out.length && full) lines.push(`  She paid ${h.display_name} this month: ${paidLine(out)}.`);
    // their udhaar in the credit book, whatever script it was written in
    const c = creditOf(h);
    if (c) {
      merged.add(c.key);
      lines.push(`  Credit book (udhaar): took ${rs(c.given)}, paid back ${rs(c.paid)}; ${c.left > 0 ? `owes her ${rs(c.left)}` : "owes her nothing"}${full ? ` (${creditRows(d.jobs, c.name)})` : ""}.`);
    }
    people.push(lines.join("\n"));
  }
  for (const c of book.filter((x) => !merged.has(x.key)).slice(0, 60)) {
    const full = small || focusCustomers.has(c.key);
    people.push(`- ${c.name}: customer (credit book / jobs): charged ${rs(c.given)}, received ${rs(c.paid)}; ${c.left > 0 ? `owes her ${rs(c.left)}` : "owes her nothing"}${full ? ` (${creditRows(d.jobs, c.name)})` : ""}.`);
  }

  // ---- recent records, newest first (today and the last week)
  const recs: Rec[] = [];
  const hName = (id: string) => hh.find((h) => h.id === id)?.display_name ?? "?";
  const weekAgo = iso(addDays(today, -7));
  for (const e of entries.filter((x) => x.date >= weekAgo)) {
    const h = hh.find((x) => x.id === e.household_id);
    const what = e.type === "work" ? `worked at ${hName(e.household_id)}${e.tasks.length ? ` (${e.tasks.join(", ")})` : ""}`
      : e.type === "leave" ? `leave at ${hName(e.household_id)}`
      : e.type === "advance" ? (h?.collect ? `received ${rs(e.amount)} from ${hName(e.household_id)} (noted as advance)` : `advance ${rs(e.amount)} from ${hName(e.household_id)}`)
      : `extra ${rs(e.amount)} at ${hName(e.household_id)}`;
    recs.push({ date: e.date, at: e.created_at, who: hName(e.household_id), text: what });
  }
  for (const p of payments.filter((x) => x.date >= weekAgo)) {
    const h = hh.find((x) => x.id === p.household_id);
    recs.push({ date: p.date, at: p.created_at, who: hName(p.household_id), text: `received ${rs(p.amount)} ${h?.collect ? "rent/fee" : "salary"} from ${hName(p.household_id)} (for ${monthName(p.pay_month)})` });
  }
  for (const j of d.jobs.filter((x) => x.date >= weekAgo)) {
    const t = j.charged != null && j.received != null ? `${j.name}: job / credit ${rs(j.charged)}, received ${rs(j.received)}`
      : j.charged != null ? `${j.name} took ${rs(j.charged)} on credit (udhaar)` : `${j.name} paid her ${rs(j.received ?? 0)}`;
    recs.push({ date: j.date, at: "", who: j.name, text: t });
  }
  for (const r of ledger.filter((x) => x.date >= weekAgo)) {
    const who = r.party_id.startsWith("spend-") ? headName(r.party_id) : hName(r.party_id);
    const t = r.kind === "obligation" ? `she has to pay ${who} ${rs(r.amount)}${r.label ? ` (${r.label})` : ""}` : r.party_id.startsWith("spend-") ? `she spent ${rs(r.amount)} on ${who}` : `she paid ${who} ${rs(r.amount)}${r.label ? ` (${r.label})` : ""}`;
    recs.push({ date: r.date, at: r.created_at, who, text: t });
  }
  recs.sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  const todayIso = iso(today), yIso = iso(addDays(today, -1));
  const byDay = new Map<string, string[]>();
  for (const r of recs.slice(0, 30)) byDay.set(r.date, [...(byDay.get(r.date) ?? []), r.text]);
  const recent = [...byDay.entries()].map(([day, xs]) => `- ${day === todayIso ? "Today" : day === yIso ? "Yesterday" : ""}${day === todayIso || day === yIso ? ` (${dayName(day)})` : dayName(day)}: ${xs.join("; ")}.`);
  if (!byDay.has(todayIso)) recent.unshift(`- Today (${dayName(todayIso)}): nothing written yet.`);

  // ---- this month in totals
  const thisMonth = (date: string) => date.startsWith(month);
  const rentIn = payments.filter((p) => thisMonth(p.date) && hh.find((h) => h.id === p.household_id)?.collect).reduce((a, p) => a + p.amount, 0)
    + entries.filter((e) => thisMonth(e.date) && e.type === "advance" && hh.find((h) => h.id === e.household_id)?.collect).reduce((a, e) => a + e.amount, 0);
  const salaryIn = payments.filter((p) => thisMonth(p.date) && !hh.find((h) => h.id === p.household_id)?.collect).reduce((a, p) => a + p.amount, 0);
  const advIn = entries.filter((e) => thisMonth(e.date) && e.type === "advance" && !hh.find((h) => h.id === e.household_id)?.collect).reduce((a, e) => a + e.amount, 0);
  const jobsIn = d.jobs.filter((j) => thisMonth(j.date)).reduce((a, j) => a + (j.received ?? 0), 0);
  const creditGiven = d.jobs.filter((j) => thisMonth(j.date)).reduce((a, j) => a + (j.charged ?? 0), 0);
  const spent = ledger.filter((r) => thisMonth(r.date) && r.kind === "payment_out");
  const spentTotal = spent.reduce((a, r) => a + r.amount, 0);
  const owedToHer = book.reduce((a, c) => a + c.left, 0);
  const sheOwes = hh.reduce((a, h) => a + toPay(ledger.filter((r) => r.party_id === h.id), h.id).left, 0);
  const rentDue = hh.filter((h) => h.collect).reduce((a, h) => {
    const p = computePayday(h, entries.filter((e) => e.household_id === h.id && e.date.startsWith(month)), month, payments.filter((x) => x.household_id === h.id && x.pay_month === month));
    return a + Math.max(0, p.balance);
  }, 0);
  const totals = [
    rentIn ? `rent/fees received ${rs(rentIn)}` : "",
    salaryIn ? `salary received ${rs(salaryIn)}` : "",
    advIn ? `advances received ${rs(advIn)}` : "",
    jobsIn ? `money from customers/jobs ${rs(jobsIn)}` : "",
    creditGiven ? `credit (udhaar) given ${rs(creditGiven)}` : "",
    spentTotal ? `she spent / paid out ${rs(spentTotal)} (${spent.slice(0, 6).map((r) => `${r.party_id.startsWith("spend-") ? headName(r.party_id) : hName(r.party_id)} ${rs(r.amount)}`).join(", ")})` : "",
  ].filter(Boolean);
  const overall = [
    rentDue ? `rent/fees still due to her this month ${rs(rentDue)}` : "",
    owedToHer ? `udhaar people still owe her ${rs(owedToHer)}` : "",
    sheOwes ? `she still owes others ${rs(sheOwes)}` : "",
  ].filter(Boolean);

  const out = [
    `FACTS FROM HER DIARY (exact; the app did the sums). Today is ${dayName(todayIso)} ${todayIso.slice(0, 4)}; this month is ${monthName(month)}.`,
    people.length ? `People:\n${people.join("\n")}` : "People: nobody in her diary yet.",
    `Recent records (newest first):\n${recent.join("\n")}`,
    `This month so far: ${totals.length ? totals.join("; ") : "nothing written"}.`,
    overall.length ? `Right now: ${overall.join("; ")}.` : "",
  ].filter(Boolean).join("\n");
  const focusNames = [...hh.filter((h) => focus.has(h.id)).map((h) => h.display_name), ...book.filter((c) => focusCustomers.has(c.key) && !merged.has(c.key)).map((c) => c.name)];
  return { text: out, numbers: numbersIn(out), focus: focusNames };
}

function creditRows(jobs: ServiceJob[], name: string): string {
  return jobs.filter((j) => sameName(j.name, name)).sort((a, b) => b.date.localeCompare(a.date)).slice(0, 4)
    .map((j) => j.charged != null && j.received == null ? `took ${rs(j.charged)} on ${dayName(j.date)}` : j.charged == null ? `paid back ${rs(j.received ?? 0)} on ${dayName(j.date)}` : `${rs(j.charged)} charged, ${rs(j.received ?? 0)} received on ${dayName(j.date)}`)
    .join(", ");
}

// ---------------------------------------------------------------- checking the model's answer

const NATIVE_DIGITS = /[०-९೦-೯౦-౯௦-௯]/g;
const DIGIT_ZERO = ["०", "೦", "౦", "௦"].map((z) => z.charCodeAt(0));
const ascii = (s: string) => s.replace(NATIVE_DIGITS, (ch) => {
  const c = ch.charCodeAt(0);
  const z = DIGIT_ZERO.find((z0) => c >= z0 && c <= z0 + 9)!;
  return String(c - z);
});

/** Every number written in a text ("₹2,800", "3000", "₹1,20,000", "३०००"). */
export function numbersIn(s: string): number[] {
  return [...ascii(s).matchAll(/\d[\d,]*(?:\.\d+)?/g)].map((m) => Number(m[0].replace(/,/g, ""))).filter((n) => Number.isFinite(n));
}

/**
 * The model's answer is spoken only if every amount in it is in the facts or her sentence, or is the sum or
 * difference of two of them ("₹3,000 - ₹2,800 = ₹200 extra"). Small numbers (dates, counts up to 31) and
 * years pass. Returns the amounts that came from nowhere.
 */
export function checkAnswer(reply: string, facts: Pick<Facts, "numbers">, herText = ""): { ok: boolean; unknown: number[] } {
  const known = new Set([...facts.numbers, ...numbersIn(herText)]);
  const base = [...known].filter((n) => n >= 10);
  const unknown = numbersIn(reply).filter((n) => {
    if (n <= 31 || (n >= 1990 && n <= 2100 && Number.isInteger(n))) return false;
    if (known.has(n)) return false;
    for (let i = 0; i < base.length; i++) for (let j = i; j < base.length; j++) {
      if (base[i] + base[j] === n || Math.abs(base[i] - base[j]) === n) return false;
    }
    return true;
  });
  return { ok: unknown.length === 0, unknown };
}

/** Records already saved today for this person with this amount (the same money said again, in any book). */
export function savedToday(d: Diary, today: Date, who: { householdId?: string | null; name?: string | null }, amount: number): string[] {
  const day = iso(today);
  const h = who.householdId ? d.households.find((x) => x.id === who.householdId) : who.name ? d.households.find((x) => namesOf(x).some((n) => sameName(n, who.name!))) : undefined;
  const isHim = (name: string) => (h ? namesOf(h).some((n) => sameName(n, name)) : !!who.name && sameName(who.name, name));
  const out: string[] = [];
  if (h) {
    for (const p of live(d.payments)) if (p.household_id === h.id && p.date === day && p.amount === amount) out.push(`payment:${p.id}`);
    for (const e of live(d.entries)) if (e.household_id === h.id && e.date === day && e.amount === amount && e.type !== "work" && e.type !== "leave") out.push(`entry:${e.id}`);
    for (const r of live(d.ledger)) if (r.party_id === h.id && r.date === day && r.amount === amount) out.push(`ledger:${r.id}`);
  }
  for (const j of d.jobs) if (j.date === day && isHim(j.name) && (j.charged === amount || j.received === amount)) out.push(`job:${j.id}`);
  return out;
}
