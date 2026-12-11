// Core records (PRD: "Data model and payday rules").
import type { LineItem } from "./items";
// Records on the phone: Worker, Household (with dated pay terms), Entry, SalaryPayment.

/** Spoken languages (speech in and voice replies). */
export type Lang = "hi" | "mr" | "kn" | "ta" | "te";
/** Screen (interface) language. Independent of the spoken language and the employer-summary language. */
export type ScreenLang = "en" | Lang;
/** Screen-only languages (Bengali, Gujarati, Punjabi, Malayalam, Odia): a dictionary over English, see extraLang.ts. */
export type ExtraLang = "bn" | "gu" | "pa" | "ml" | "or";
/** What the language picker offers: the six core screen languages and the five screen-only ones. */
export type UiChoice = ScreenLang | ExtraLang;
export type EmployerLang = ScreenLang;
/** The kinds of work a person picks at sign-up (see categories.ts). */
export type CategoryId =
  | "house_help" | "household_worker" | "mechanic_worker" | "ngo_worker"
  | "pg_rent" | "tuition" | "hobby_class" | "gym" | "school_van"
  | "garage" | "electrician_plumber" | "laundry"
  | "kirana" | "shop" | "small_business"
  | "personal_expenses";
export type EntryType = "work" | "leave" | "advance" | "extra";

export interface Worker {
  id: string;
  name: string;
  language: Lang; // spoken language (speech in and voice replies)
  screen_language?: ScreenLang; // what the screen shows; missing on installs from before v2
  /** The picker's choice when it is a screen-only language (then screen_language is "en", the fallback). */
  ui_choice?: UiChoice;
  /** The kinds of work she picked at sign-up; the first one names things on screen. Missing = house help (older installs). */
  categories?: CategoryId[];
  created_at: string;
}

/**
 * The pay agreement that applies from `from_month` (YYYY-MM) until the next terms record.
 * `from_month` "0000-01" means "from the start" (used by the v1 -> v2 migration and for a new household).
 */
export interface PayTerms {
  from_month: string;
  monthly_pay: number;
  allowed_leave_days: number;
  working_days_per_month: number;
  deduct_leave: boolean;
  set_at: string;
}

export const FROM_START = "0000-01";

export interface Household {
  id: string;
  display_name: string; // e.g. "Sharma ji"
  aliases: string[]; // spellings in both scripts, e.g. ["sharma", "शर्मा"]
  // The latest pay terms, kept on the record for older readers/exports. Payday maths uses `terms`.
  monthly_pay: number; // whole rupees
  agreed_tasks: string[]; // canonical task ids, e.g. ["jhaadu", "bartan"]
  allowed_leave_days: number;
  working_days_per_month: number;
  deduct_leave: boolean;
  employer_language: EmployerLang;
  created_at: string;
  terms?: PayTerms[]; // dated pay agreements (v2); always present after the migration
  demo?: boolean; // sample household from "Try a demo"; kept apart from real balances
  /** v4: "employer" (a household she works for; the default for every older record) or "person"
   *  (someone she pays or owes, e.g. a shopkeeper). Persons have no salary. */
  role?: "employer" | "person";
  /** She collects this monthly amount FROM them (a PG tenant's rent, a student's fee) instead of working there.
   *  Same maths as a salary: advances reduce what is due, extras (fines, late fees) add to it. */
  collect?: boolean;
  /** Their WhatsApp number (digits with the country code, e.g. 919876543210), saved the first time she sends. */
  wa?: string;
}

/**
 * v4: money going OUT, kept apart from incoming advances (Entry "advance"), salary received
 * (SalaryPayment) and service receipts (ServiceJob):
 *   obligation  - "Sharma ji ko ₹800 dena hai": planned / owed, nothing has been paid yet
 *   payment_out - "Maine Sharma ji ko ₹500 diye": money actually paid; `settles` names the obligation
 *                 it counts against (null = a payment on its own)
 * A promised payment is never treated as completed, and an old incoming advance is never re-read as outgoing.
 */
export interface LedgerEntry {
  id: string;
  party_id: string;
  kind: "obligation" | "payment_out";
  amount: number; // whole rupees
  date: string; // YYYY-MM-DD
  /** When it happened, "HH:MM" 24-hour: the time she said, or the moment she confirmed it (today). */
  time?: string;
  label: string; // e.g. "advance" when she said "advance dena hai"; "" otherwise
  note: string;
  settles: string | null;
  raw_text: string; // her words, never edited
  language: ScreenLang;
  created_at: string;
  source: "voice" | "typed" | "manual";
  /** What the money was for, item by item ("doodh 40, sabzi 60"); missing on older rows. */
  items?: LineItem[];
  deleted?: boolean;
  history?: { at: string; amount: number; date: string; settles: string | null; note: string }[];
}

export function isEmployer(h: Household): boolean {
  return h.role !== "person";
}

export interface EntryVersion {
  at: string;
  household_id: string;
  date: string;
  type: EntryType;
  tasks: string[];
  amount: number;
  note: string;
}

export interface Entry {
  id: string;
  household_id: string;
  date: string; // YYYY-MM-DD
  /** When it happened, "HH:MM" 24-hour: the time she said, or the moment she confirmed it (today). */
  time?: string;
  type: EntryType;
  tasks: string[];
  amount: number; // whole rupees (0 for work/leave)
  raw_text: string; // never edited
  language: Lang;
  confidence: number;
  confirmed: boolean;
  created_at: string;
  source: "voice" | "manual" | "typed";
  deleted?: boolean;
  history?: EntryVersion[]; // edits keep history (trust & audit)
}

export interface PaymentVersion {
  at: string;
  amount: number;
  date: string;
  pay_month: string;
  note: string;
}

/** Salary received for a pay month. Distinct from an advance (which reduces what is due). */
export interface SalaryPayment {
  id: string;
  household_id: string;
  pay_month: string; // YYYY-MM the payment settles
  date: string; // YYYY-MM-DD it was received
  /** When it happened, "HH:MM" 24-hour: the time she said, or the moment she confirmed it (today). */
  time?: string;
  amount: number; // whole rupees
  note: string;
  created_at: string;
  deleted?: boolean;
  history?: PaymentVersion[];
}

// The parser's output. Matches the "Entry JSON shared by the parser and the LLM".
export type Intent =
  | "log"
  | "total"
  | "today"
  | "add_household"
  | "confirm"
  | "deny"
  | "unknown";

export interface Draft {
  /** Stable id given when the draft is first read back; corrections keep it, so one draft saves exactly once. */
  id?: string;
  household_id: string | null;
  household_guess: string | null; // what she said, when it matched nothing
  date: string;
  /** A clock time she said ("shaam 5 baje"); otherwise the moment she confirms is used. */
  time?: string;
  type: EntryType | null;
  tasks: string[];
  amount: number | null;
  raw_text: string;
  confidence: number;
}

export interface HouseholdDraft {
  id?: string; // stable id, so a double-confirmed household is added once
  display_name: string;
  aliases: string[];
  monthly_pay: number | null;
  agreed_tasks: string[];
  allowed_leave_days: number;
  /** Added by voice as a person she pays / a customer ("person"), or a tenant/student she collects from. */
  role?: "employer" | "person";
  collect?: boolean;
}

export interface ParseResult {
  intent: Intent;
  draft?: Draft;
  householdDraft?: HouseholdDraft;
  household_id?: string | null; // for total
  month?: string; // YYYY-MM for total
  date?: string; // for today
  missing: ("household" | "type" | "amount" | "name" | "pay")[];
  confidence: number;
  via: "rules" | "llm";
}
