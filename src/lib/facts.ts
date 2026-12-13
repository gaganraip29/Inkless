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
import { creditByCustomer, SPEND_HEADS, spendWhat, spendWhatFrom } from "./categories";
import { purposesOf, samePurpose } from "./purpose";
import { cleanItems, itemsText, itemsWithPrices, readShopSale } from "./shopItems";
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
  /** Each person's own amounts: an answer that names someone may only give amounts from that person's records. */
  people?: PersonNumbers[];
}

export interface PersonNumbers { id: string; names: string[]; numbers: number[] }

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
  const own: PersonNumbers[] = [];
  const ownOf = (name: string) => own.find((o) => o.names.some((n) => sameName(n, name)));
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
    own.push({ id: h.id, names: namesOf(h), numbers: numbersIn(lines.join(" ")) });
  }
  for (const c of book.filter((x) => !merged.has(x.key)).slice(0, 60)) {
    const full = small || focusCustomers.has(c.key);
    own.push({ id: `credit:${c.key}`, names: [c.name], numbers: numbersIn(`${rs(c.given)} ${rs(c.paid)} ${rs(c.left)} ${creditRows(d.jobs, c.name)}`) });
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
    recs.push({ date: p.date, at: p.created_at, who: hName(p.household_id), text: `received ${rs(p.amount)} ${h?.collect ? "rent/fee" : "salary"} from ${hName(p.household_id)} (for ${monthName(p.pay_month)})${purposesOf(p.raw_text ?? "").length ? `, said as ${purposesOf(p.raw_text ?? "").join(" ")}` : ""}` });
  }
  for (const j of d.jobs.filter((x) => x.date >= weekAgo)) {
    const t = j.charged != null && j.received != null ? `${j.name}: job / credit ${rs(j.charged)}, received ${rs(j.received)}`
      : j.charged != null ? `${j.name} took ${rs(j.charged)} on credit (udhaar)${j.items?.length ? ` for ${itemsWithPrices(j.items)}` : ""}` : `${j.name} paid her ${rs(j.received ?? 0)}`;
    recs.push({ date: j.date, at: "", who: j.name, text: t });
  }
  for (const r of ledger.filter((x) => x.date >= weekAgo)) {
    const who = r.party_id.startsWith("spend-") ? headName(r.party_id) : hName(r.party_id);
    const t = r.kind === "payment_in" ? `she received ${rs(r.amount)}${spendWhat(r) ? ` ("${spendWhat(r)}")` : ""}` : r.kind === "obligation" ? `she has to pay ${who} ${rs(r.amount)}${r.label ? ` (${r.label})` : ""}` : r.party_id.startsWith("spend-") ? `she spent ${rs(r.amount)} on ${who}${spendWhat(r) ? ` ("${spendWhat(r)}")` : ""}` : `she paid ${who} ${rs(r.amount)}${r.label ? ` (${r.label})` : ""}`;
    recs.push({ date: r.date, at: r.created_at, who, text: t });
  }
  recs.sort((a, b) => (b.date + b.at).localeCompare(a.date + a.at));
  for (const r of recs) ownOf(r.who)?.numbers.push(...numbersIn(r.text));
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
  const otherIn = ledger.filter((r) => thisMonth(r.date) && r.kind === "payment_in").reduce((a, r) => a + r.amount, 0);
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
    otherIn ? `money that came to her ${rs(otherIn)}` : "",
    spentTotal ? `she spent / paid out ${rs(spentTotal)} (${spent.slice(0, 6).map((r) => `${r.party_id.startsWith("spend-") ? headName(r.party_id) : hName(r.party_id)} ${rs(r.amount)}`).join(", ")})` : "",
  ].filter(Boolean);
  const overall = [
    rentDue ? `rent/fees still due to her this month ${rs(rentDue)}` : "",
    owedToHer ? `udhaar people still owe her ${rs(owedToHer)}` : "",
    sheOwes ? `she still owes others ${rs(sheOwes)}` : "",
  ].filter(Boolean);

  // One ready-made list of what is due now (the same list the app says itself), so an answer never works a due
  // out from the payments.
  const due = dueNow(d, today);
  for (const x of due.items) ownOf(x.name)?.numbers.push(x.left, x.extra, x.udhaar, x.together, x.agreed, x.got);
  const dueLines = due.items.map((x) => `${x.name}: ${[
    x.left ? `${rs(x.left)} ${x.collect ? "rent/fee still to pay her" : "salary still for her to get"}` : x.extra ? `nothing due this month (${rs(x.extra)} extra paid)` : x.agreed || x.got ? "nothing due this month (fully paid)" : "",
    x.udhaar ? `owes her ${rs(x.udhaar)} udhaar` : "",
    x.left && x.udhaar ? `together ${rs(x.together)}` : "",
  ].filter(Boolean).join("; ")}`);
  const out = [
    `FACTS FROM HER DIARY (exact; the app did the sums). Today is ${dayName(todayIso)} ${todayIso.slice(0, 4)}; this month is ${monthName(month)}.`,
    people.length ? `People:\n${people.join("\n")}` : "People: nobody in her diary yet.",
    `Recent records (newest first):\n${recent.join("\n")}`,
    `This month so far: ${totals.length ? totals.join("; ") : "nothing written"}.`,
    overall.length ? `Right now: ${overall.join("; ")}.` : "",
    dueLines.length ? `DUE NOW (use exactly these for any "how much is due / baaki" answer; never work a due out from the payments): ${dueLines.join("; ")}. Total still to come to her: ${rs(due.total)}${sheOwes ? `; she still owes others ${rs(sheOwes)}` : ""}.` : "",
  ].filter(Boolean).join("\n");
  const focusNames = [...hh.filter((h) => focus.has(h.id)).map((h) => h.display_name), ...book.filter((c) => focusCustomers.has(c.key) && !merged.has(c.key)).map((c) => c.name)];
  return { text: out, numbers: numbersIn(out), focus: focusNames, people: own.map((o) => ({ ...o, numbers: [...new Set(o.numbers)] })) };
}

/** One person's money right now: this month's rent / salary against what came in, and their udhaar. */
export interface DueItem { id: string; name: string; collect: boolean; agreed: number; got: number; left: number; extra: number; udhaar: number; together: number }

/**
 * What is due to her right now, person by person, and the total: the one list behind the facts sheet's DUE NOW,
 * the app's own "who owes me?" answer, and the check on the model's answers.
 */
export function dueNow(d: Diary, today: Date): { items: DueItem[]; total: number } {
  const month = monthKey(today);
  const hh = d.households.filter((h) => !h.demo && !h.id.startsWith("spend-"));
  const entries = live(d.entries).filter((e) => e.confirmed !== false && e.date.startsWith(month));
  const payments = live(d.payments).filter((p) => p.pay_month === month);
  const book = creditByCustomer(d.jobs);
  const used = new Set<string>();
  const items: DueItem[] = [];
  for (const h of hh) {
    const c = book.find((x) => namesOf(h).some((n) => sameName(n, x.name)));
    if (c) used.add(c.key);
    const udhaar = c?.left ?? 0;
    const p = isEmployer(h) ? computePayday(h, entries.filter((e) => e.household_id === h.id), month, payments.filter((x) => x.household_id === h.id)) : null;
    if (!udhaar && (!p || (!p.agreed && !p.got))) continue;
    const left = Math.max(0, p?.balance ?? 0);
    items.push({ id: h.id, name: h.display_name, collect: !!h.collect, agreed: p?.agreed ?? 0, got: p?.got ?? 0, left, extra: Math.max(0, -(p?.balance ?? 0)), udhaar, together: left + udhaar });
  }
  for (const c of book.filter((x) => x.left > 0 && !used.has(x.key))) items.push({ id: `credit:${c.key}`, name: c.name, collect: false, agreed: 0, got: 0, left: 0, extra: 0, udhaar: c.left, together: c.left });
  return { items, total: items.reduce((a, x) => a + x.together, 0) };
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
 * The model's answer is spoken only if every amount in it comes from her records. Rules, so every number it says
 * tallies with the app:
 *  - an amount must be in the facts or her sentence;
 *  - a sum or difference ("₹3,000 mile, ₹200 zyada, to ₹2,800 banta tha") passes only when both parts are said in
 *    the same sentence: a due silently worked out from the payments ("He still owes ₹2,800.") is caught;
 *  - a clause that names a person ("Abhishek se ₹2,800") may only give that person's own amounts, or a total of
 *    two named people's ("dono se kul ₹9,200"). A clause after a name ("he / unka …") may give that person's
 *    amounts or a ready-made figure from the facts, but no sum of its own.
 * Small numbers (dates, counts up to 31) and years pass. Returns the amounts that came from nowhere.
 */
export function checkAnswer(reply: string, facts: Pick<Facts, "numbers" | "people">, herText = ""): { ok: boolean; unknown: number[] } {
  const hers = new Set(numbersIn(herText));
  const known = new Set([...facts.numbers, ...hers]);
  const small = (n: number) => n <= 31 || (n >= 1990 && n <= 2100 && Number.isInteger(n));
  const pairOf = (n: number, pool: number[]) => pool.some((a, i) => pool.slice(i).some((b) => a + b === n || Math.abs(a - b) === n));
  const people = facts.people ?? [];
  const asParties = people.map((p) => ({ id: p.id, display_name: p.names[0], aliases: p.names.slice(1) }) as unknown as Household);
  const unknown = new Set<number>();
  let last: PersonNumbers[] = []; // the person the answer is talking about ("he", "unka")
  // never split inside "₹9,200" or "₹2.5"
  for (const sentence of ascii(reply).split(/[!?।\n]|\.(?!\d)/u)) {
    const shown = [...new Set([...numbersIn(sentence), ...hers])].filter((n) => n >= 10 && known.has(n));
    for (const clause of sentence.split(/[;:()]|,(?!\d)|—|\s-\s/u)) {
      const amounts = numbersIn(clause).filter((n) => !small(n) && !hers.has(n));
      let named = people.filter((p) => p.names.some((n) => n.trim().length > 1 && mentions(clause, n)));
      if (!named.length && people.length && clause.trim()) { const hit = findParty(clause, asParties); if (hit) named = people.filter((p) => p.id === hit.id); }
      if (named.length) last = named;
      if (!amounts.length) continue;
      if (named.length) {
        const theirs = new Set(named.flatMap((p) => p.numbers));
        const across = named.length > 1 ? named.flatMap((p, i) => named.slice(i + 1).flatMap((q) => p.numbers.flatMap((a) => q.numbers.map((b) => a + b)))) : [];
        for (const n of amounts) if (!theirs.has(n) && !across.includes(n)) unknown.add(n);
      } else if (last.length) {
        const theirs = new Set(last.flatMap((p) => p.numbers));
        for (const n of amounts) if (!theirs.has(n) && !known.has(n)) unknown.add(n);
      } else {
        for (const n of amounts) if (!known.has(n) && !pairOf(n, shown)) unknown.add(n);
      }
    }
  }
  return { ok: unknown.size === 0, unknown: [...unknown] };
}

/** Two expenses whose own names differ ("birthday cake" / "cement") are two expenses, listed kind or not. */
function sameExpense(r: { party_id: string; label: string }, said?: string): boolean {
  const was = spendWhat(r).toLowerCase(), now = said && r.party_id.startsWith("spend-") ? spendWhatFrom(said).toLowerCase() : "";
  return !was || !now || !!purposesOf(was).length || !!purposesOf(now).length || was.includes(now) || now.includes(was);
}

/** Other things for the same money (2 teas, then 1 juice) are new money. */
function otherItems(j: ServiceJob, said?: string): boolean {
  if (!j.items?.length || !said) return false;
  const now = readShopSale(said, [], [{ name: j.name }])?.items;
  return !!now && itemsText(now).toLowerCase() !== itemsText(cleanItems(j.items)).toLowerCase();
}

/**
 * Records already saved today for this person with this amount (the same money said again, in any book).
 * With her sentence (`said`), a record that was for something else is not the same money (purpose.ts).
 */
export function savedToday(d: Diary, today: Date, who: { householdId?: string | null; name?: string | null }, amount: number, said?: string): string[] {
  const same = (was: string) => !said || samePurpose(was, said);
  const day = iso(today);
  const h = who.householdId ? d.households.find((x) => x.id === who.householdId) : who.name ? d.households.find((x) => namesOf(x).some((n) => sameName(n, who.name!))) : undefined;
  const isHim = (name: string) => (h ? namesOf(h).some((n) => sameName(n, name)) : !!who.name && sameName(who.name, name));
  const out: string[] = [];
  if (h) {
    for (const p of live(d.payments)) if (p.household_id === h.id && p.date === day && p.amount === amount && same(p.raw_text ?? p.note)) out.push(`payment:${p.id}`);
    for (const e of live(d.entries)) if (e.household_id === h.id && e.date === day && e.amount === amount && e.type !== "work" && e.type !== "leave" && same(e.raw_text)) out.push(`entry:${e.id}`);
    for (const r of live(d.ledger)) if (r.party_id === h.id && r.date === day && r.amount === amount && same(`${spendWhat(r)} ${r.raw_text}`) && sameExpense(r, said)) out.push(`ledger:${r.id}`);
  }
  for (const j of d.jobs) if (j.date === day && isHim(j.name) && (j.charged === amount || j.received === amount) && same(j.raw) && !otherItems(j, said)) out.push(`job:${j.id}`);
  return out;
}
