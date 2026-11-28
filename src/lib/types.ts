// Core records (PRD: "Data model and payday rules").
// Three records live on the phone: Worker, Household, Entry.

export type Lang = "hi" | "mr";
export type EmployerLang = "en" | "hi" | "mr";
export type EntryType = "work" | "leave" | "advance" | "extra";

export interface Worker {
  id: string;
  name: string;
  language: Lang;
  created_at: string;
}

export interface Household {
  id: string;
  display_name: string; // e.g. "Sharma ji"
  aliases: string[]; // spellings in both scripts, e.g. ["sharma", "शर्मा"]
  monthly_pay: number; // whole rupees
  agreed_tasks: string[]; // canonical task ids, e.g. ["jhaadu", "bartan"]
  allowed_leave_days: number;
  working_days_per_month: number;
  deduct_leave: boolean;
  employer_language: EmployerLang;
  created_at: string;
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
  household_id: string | null;
  household_guess: string | null; // what she said, when it matched nothing
  date: string;
  type: EntryType | null;
  tasks: string[];
  amount: number | null;
  raw_text: string;
  confidence: number;
}

export interface HouseholdDraft {
  display_name: string;
  aliases: string[];
  monthly_pay: number | null;
  agreed_tasks: string[];
  allowed_leave_days: number;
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
