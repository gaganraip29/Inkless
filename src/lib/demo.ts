// The demo lives in its OWN IndexedDB database ("mera-hisaab-demo"). Nothing done in the demo can touch
// the real diary, and the real diary's balances never include demo records. Dates are written relative
// to the day the demo is opened, so "this month" and "today" always have something to show.
import { _useDb, HisaabDB, newHousehold } from "./db";
import { profileDb } from "./profiles";
import { addDays, iso, monthKey } from "./dates";
import type { Entry, LedgerEntry, Worker } from "./types";
import type { ServiceJob } from "./services";

export type Mode = "real" | "demo";
const KEY = "mera-hisaab-mode";
let demoDb: HisaabDB | null = null;

export function getMode(): Mode {
  try { return localStorage.getItem(KEY) === "demo" ? "demo" : "real"; } catch { return "real"; }
}

function remember(m: Mode) {
  try { localStorage.setItem(KEY, m); } catch { /* private mode */ }
}

/** Builds the demo ledger for `today`. Pure, so tests can check the figures. */
export function demoRecords(today: Date, worker: Worker | null) {
  const inMonth = (back: number) => {
    const d = addDays(today, -back);
    return monthKey(d) === monthKey(today) ? iso(d) : iso(new Date(today.getFullYear(), today.getMonth(), 1));
  };
  const lastMonth = iso(new Date(today.getFullYear(), today.getMonth() - 1, 12));
  const now = new Date().toISOString();
  const sharma = newHousehold("Sharma ji", 3000, { id: "demo-sharma", aliases: ["sharma", "शर्मा"], agreed_tasks: ["jhaadu", "pocha", "bartan"], employer_language: "en" });
  const mehta = newHousehold("Mehta ji", 4000, { id: "demo-mehta", aliases: ["mehta", "मेहता"], agreed_tasks: ["khana"] });
  const ramesh = newHousehold("Ramesh bhai", 0, { id: "demo-ramesh", aliases: ["ramesh", "रमेश"], role: "person", agreed_tasks: [], terms: [] });
  const e = (id: string, hid: string, date: string, type: Entry["type"], amount: number, raw: string, tasks: string[] = []): Entry => ({
    id, household_id: hid, date, type, tasks, amount, raw_text: raw, language: "hi", confidence: 1, confirmed: true, created_at: now, source: "voice",
  });
  const entries: Entry[] = [
    e("demo-adv-1", sharma.id, inMonth(3), "advance", 300, "Sharma ji se ₹300 advance mila"),
    e("demo-adv-0", sharma.id, lastMonth, "advance", 200, "Sharma ji se do sau advance liya"),
    e("demo-work-1", sharma.id, inMonth(1), "work", 0, "Sharma ji, jhaadu-bartan ho gaya", ["jhaadu", "bartan"]),
    e("demo-work-2", mehta.id, inMonth(1), "work", 0, "Mehta ji ke yahan khana banaya", ["khana"]),
    e("demo-leave-1", mehta.id, inMonth(5), "leave", 0, "Mehta ji ke yahan chutti"),
  ];
  const l = (id: string, kind: LedgerEntry["kind"], amount: number, date: string, raw: string, settles: string | null = null): LedgerEntry => ({
    id, party_id: ramesh.id, kind, amount, date, label: "", note: "", settles, raw_text: raw, language: "hi", created_at: now, source: "voice",
  });
  const ledger: LedgerEntry[] = [
    l("demo-owe-1", "obligation", 800, inMonth(6), "Ramesh bhai ko ₹800 dena hai"),
    l("demo-pay-1", "payment_out", 500, inMonth(2), "Maine Ramesh bhai ko ₹500 diye", "demo-owe-1"),
  ];
  const job = (id: string, name: string, charged: number, received: number, raw: string): ServiceJob => ({ id, name, charged, received, unspecified: null, date: inMonth(0), raw });
  const services: ServiceJob[] = [
    job("demo-job/0", "Activa", 700, 700, "Activa ki servicing, ₹700 mile"),
    job("demo-job/1", "Splendor", 1200, 1000, "Splendor ka kaam ₹1200, ₹1000 mile"),
    job("demo-job/2", "Royal Enfield", 1800, 1800, "Royal Enfield ke ₹1800 mile"),
  ];
  const w: Worker = { id: "demo-worker", name: worker?.name || "Sunita", language: worker?.language ?? "hi", screen_language: worker?.screen_language, created_at: now };
  return { households: [sharma, mehta, ramesh], entries, ledger, services, worker: w };
}

/** Opens (and if needed re-seeds) the demo database and points the app at it. */
export async function enterDemo(worker: Worker | null, opts: { reset?: boolean } = {}): Promise<void> {
  demoDb = demoDb ?? new HisaabDB("mera-hisaab-demo");
  const today = iso(new Date());
  const seeded = (await demoDb.meta.get("demo_seeded"))?.value;
  if (opts.reset || seeded !== today) {
    const r = demoRecords(new Date(), worker);
    await demoDb.transaction("rw", [demoDb.households, demoDb.entries, demoDb.ledger, demoDb.services, demoDb.payments, demoDb.meta], async () => {
      await Promise.all([demoDb!.households.clear(), demoDb!.entries.clear(), demoDb!.ledger.clear(), demoDb!.services.clear(), demoDb!.payments.clear()]);
      await demoDb!.households.bulkPut(r.households);
      await demoDb!.entries.bulkPut(r.entries);
      await demoDb!.ledger.bulkPut(r.ledger);
      await demoDb!.services.bulkPut(r.services);
      await demoDb!.meta.put({ key: "worker", value: r.worker });
      await demoDb!.meta.put({ key: "demo_seeded", value: today });
    });
  }
  _useDb(demoDb);
  remember("demo");
}

export function leaveDemo(): void {
  _useDb(profileDb()); // back to the profile that was open
  remember("real");
}

export const DEMO_QUESTIONS = [
  "Sharma ji se kitna advance mila?",
  "Abhi mujhe kitna dena baaki hai?",
  "What did they pay for the Activa?",
];
