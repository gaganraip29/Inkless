// The money figures for her kind of work, worked out once: the Hisaab tab shows them all, and Today shows the
// headline (blueprint Screen 07: "what money is outstanding?"). Both read from here so they never disagree.
import type { Household, ScreenLang, Worker } from "../lib/types";
import type { ServiceJob } from "../lib/services";
import { nameKey } from "../lib/services";
import type { AllData } from "../lib/records";
import { advancesIn, salaryIn, serviceIn, serviceOutstanding } from "../lib/ledger";
import { computePayday } from "../lib/payday";
import { creditByCustomer, moneyWords, PARTY, type Engine } from "../lib/categories";
import { enginesInOrder, partyFor, splitParties } from "./Work";

type Tr = Record<ScreenLang, string>;
export const JOBS_WORD: Tr = { en: "Jobs", hi: "Kaam", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" };
const UDHAAR_WORD: Tr = { en: "Credit", hi: "Udhaar", mr: "उधारी", kn: "ಸಾಲ", ta: "கடன்", te: "అప్పు" };

/** The names that are credit-book customers, not jobs (blueprint Screen 12): any name with an udhaar row (some udhaar
 *  was saved without the mark), and every name when the credit book is her only kind of service work. */
export function creditNameSet(services: ServiceJob[], engines: Engine[]): Set<string> {
  const onlyCredit = engines.includes("credit") && !engines.includes("jobs");
  return new Set(services.filter((j) => j.credit || onlyCredit).map((j) => nameKey(j.name)));
}

export function moneyFigures(data: AllData, worker: Worker, period: string, thisMonth: string) {
  const engines = enginesInOrder(worker);
  const primary = engines[0] ?? "salary";
  const month = period || thisMonth; // monthly money is worked out per month
  const { salary, fees } = splitParties(data.households, engines);
  const pay = (hs: Household[]) => hs.map((h) => ({ h, p: computePayday(h, data.entries, month, data.payments) }));
  const salaryRows = pay(salary), feeRows = pay(fees);
  const monthlyPending = [...salaryRows, ...feeRows].reduce((a, x) => a + x.p.pending, 0);
  const credit = engines.includes("credit");
  const customers = creditByCustomer(data.services).filter((c) => c.left > 0);
  // A credit book carries over from month to month, so what customers owe is always "till today".
  const outstanding = serviceOutstanding(data.services, period);
  const servicePending = credit ? customers.reduce((a, c) => a + c.left, 0) : outstanding.total;
  const toGet = monthlyPending + servicePending;
  // How many people the big figure is owed by, counted from the same rows that make it up ("Across 8 people").
  const owingPeople = [...salaryRows, ...feeRows].filter((x) => x.p.pending > 0).length
    + (credit ? customers.length : new Set(outstanding.items.map((j) => nameKey(j.name))).size);
  const received = advancesIn(data.entries, null, period).total + salaryIn(data.payments, null, period).total + serviceIn(data.services, period).total;
  const inPeriod = (d: string) => !period || d.startsWith(period);
  const spendRows = data.ledger.filter((r) => r.party_id.startsWith("spend-") && r.kind === "payment_out" && !r.deleted && inPeriod(r.date));
  const spent = spendRows.reduce((a, r) => a + r.amount, 0);
  // Who owes for udhaar and what is still to come for jobs, kept apart (a vehicle is not a customer).
  const creditNames = creditNameSet(data.services, engines);
  const owingCustomers = customers.filter((c) => creditNames.has(c.key));
  const owingJobs = customers.filter((c) => !creditNames.has(c.key));
  const creditPart = credit ? owingCustomers.reduce((a, c) => a + c.left, 0) : 0;
  // The big figure adds unlike money together only with its parts shown under it (blueprint Screen 17).
  const parts: { key: string; label: Tr; amount: number }[] = [
    { key: "salary", label: PARTY[partyFor(worker, "salary")].many, amount: salaryRows.reduce((a, x) => a + x.p.pending, 0) },
    { key: "fees", label: PARTY[partyFor(worker, "fees")].many, amount: feeRows.reduce((a, x) => a + x.p.pending, 0) },
    { key: "credit", label: UDHAAR_WORD, amount: creditPart },
    { key: "jobs", label: JOBS_WORD, amount: servicePending - creditPart },
  ].filter((p) => p.amount > 0);
  // Money due from more than one kind of work (monthly pay and udhaar) is added up, so it gets the general words.
  const mixed = parts.length > 1;
  const hero = primary === "spend" ? { label: moneyWords("spend").toGet, amount: spent, tone: "out" } : { label: moneyWords(mixed ? "salary" : primary).toGet, amount: toGet, tone: "owed" };
  return { engines, primary, month, salaryRows, feeRows, monthlyPending, customers, owingCustomers, owingJobs, servicePending, toGet, owingPeople, received, spendRows, spent, hero, parts };
}
