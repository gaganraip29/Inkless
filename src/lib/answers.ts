// Answers to money questions, computed from saved records only (a draft on screen is never counted).
// Each answer carries the figure itself and the records behind it, so the screen can show
// "₹300 left to pay" next to the ₹800 obligation and the ₹500 payment that explain it.
import { timeOf } from "./when";
import { db, entriesBetween } from "./db";
import { fromIso, iso, monthKey, monthLabel } from "./dates";
import { formatINR } from "./numbers";
import { householdLabel, householdName, type PhraseFn } from "./phrases";
import { answers as R, ledgerReadBackReply, nameFor, type Who } from "./replies";
import { advancesIn, balanceDue, openObligations, paidOut, salaryIn, toPay } from "./ledger";
import type { ConvContext, Measure, PartyHit } from "./assistant";
import type { Entry, Household, LedgerEntry, SalaryPayment, ScreenLang } from "./types";
import { itemsLine, type LineItem } from "./items";

export type Direction = "in" | "out" | "owed" | "none";
export interface BreakdownRow {
  id: string;
  date: string;
  partyName: string;
  label: Record<ScreenLang, string>;
  amount: number;
  direction: Direction; // in = received, out = paid, owed = still to pay (planned)
  note?: Record<ScreenLang, string>;
  raw?: string;
  hl?: string; // Hinglish (Latin) label, for "aur batao" on the Hinglish screen
  who?: Record<ScreenLang, string>; // the person, as the screen shows them (Marathi name on the Marathi screen)
  left?: number; // money to pay: what is still open on this obligation
  items?: string; // "2 × Bun maska · 1 × Chai", when the entry has items
  time?: string; // "HH:MM" when it happened, where known
}
export interface Insight {
  title: Record<ScreenLang, string>;
  amount: number | null; // null = nothing recorded (unknown), 0 = a recorded zero
  direction: Direction;
  partyName: string | null;
  period: Record<ScreenLang, string>;
  rows: BreakdownRow[];
  excluded?: Record<ScreenLang, string>; // e.g. an unsaved draft that was left out
  /** Phase 4: one result object drives the headline, the table, the spoken reply and the WhatsApp text. */
  measure?: Measure;
  periodKey?: string; // "2026-11", "2026-11-26", or "" (as of today)
  who?: Record<ScreenLang, string> | null;
}
export interface MoneyAnswer {
  phrase: PhraseFn;
  insight: Insight | null;
  ctx: ConvContext;
  /** Two saved people matched the name: she picks one (by voice "pehla"/name, or a tap). */
  candidates?: PartyHit[];
}

export const DIR_LABEL: Record<Direction, Record<ScreenLang, string>> = {
  in: { en: "Received", hi: "मिला", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" },
  out: { en: "Paid", hi: "दिया", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" },
  owed: { en: "To pay", hi: "देना है", mr: "द्यायचे", kn: "ಕೊಡಬೇಕು", ta: "கொடுக்க வேண்டும்", te: "ఇవ్వాలి" },
  none: { en: "Note", hi: "नोट", mr: "नोंद", kn: "ಸೂಚನೆ", ta: "குறிப்பு", te: "గమనిక" },
};

export function periodWords(period: string, today: Date, l: ScreenLang): string {
  if (!period) return { en: "so far", hi: "अब तक", mr: "आतापर्यंत", kn: "ಇಲ್ಲಿಯವರೆಗೆ", ta: "இதுவரை", te: "ఇప్పటివరకు" }[l];
  if (period === iso(today)) return { en: "today", hi: "आज", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" }[l];
  if (period.length === 7) {
    if (period === monthKey(today)) return { en: "this month", hi: "इस महीने", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }[l];
    const prev = monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1));
    if (period === prev) return { en: "last month", hi: "पिछले महीने", mr: "मागच्या महिन्यात", kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" }[l];
    return { en: `in ${monthLabel(period, "en")}`, hi: `${monthLabel(period, "hi")} में`, mr: `${monthLabel(period, "mr")} मध्ये`, kn: `${monthLabel(period, "kn")} ನಲ್ಲಿ`, ta: `${monthLabel(period, "ta")} மாதத்தில்`, te: `${monthLabel(period, "te")} లో` }[l];
  }
  return fromIso(period).toLocaleDateString(l === "en" ? "en-IN" : `${l}-IN`, { day: "numeric", month: "long" });
}
const all3 = (f: (l: ScreenLang) => string): Record<ScreenLang, string> => ({ en: f("en"), hi: f("hi"), mr: f("mr"), kn: f("kn"), ta: f("ta"), te: f("te") });

export function partyLabel(h: Household | undefined, l: ScreenLang, fallback = "?"): string {
  if (!h) return fallback;
  return l === "en" ? h.display_name : householdName(h, l, true);
}

const whoOf = (h: Household | undefined, fallback = "?") => all3((l) => (h ? householdLabel(h, l) : fallback));

/** { time } of a saved row, for its line in a table. */
function tm(r: { date: string; time?: string; created_at?: string }): { time?: string } {
  const t = timeOf(r);
  return t ? { time: t } : {};
}

function ledgerRow(r: LedgerEntry, parties: Household[], left?: number): BreakdownRow {
  const h = parties.find((p) => p.id === r.party_id);
  const adv = r.label === "advance";
  return {
    id: r.id, date: r.date, ...tm(r), partyName: h?.display_name ?? "?", amount: r.amount, raw: r.raw_text, who: whoOf(h), left: r.kind === "obligation" ? left : undefined, ...(r.items?.length ? { items: itemsLine(r.items) } : {}),
    direction: r.kind === "obligation" ? "owed" : "out",
    hl: r.kind === "obligation" ? (adv ? "Advance bakaya" : "Bakaya") : (adv ? "Advance diya" : "Diya"),
    label: r.kind === "obligation"
      ? { en: adv ? "Advance owed" : "Amount owed", hi: adv ? "एडवांस बकाया" : "बकाया रकम", mr: adv ? "उचल बाकी" : "बाकी रक्कम", kn: adv ? "ಅಡ್ವಾನ್ಸ್ ಬಾಕಿ" : "ಬಾಕಿ ಮೊತ್ತ", ta: adv ? "அட்வான்ஸ் நிலுவை" : "நிலுவைத் தொகை", te: adv ? "అడ్వాన్స్ బాకీ" : "బాకీ మొత్తం" }
      : { en: adv ? "Advance payment" : "Payment", hi: adv ? "एडवांस भुगतान" : "भुगतान", mr: adv ? "उचल भरणा" : "भरणा", kn: adv ? "ಅಡ್ವಾನ್ಸ್ ಪಾವತಿ" : "ಪಾವತಿ", ta: adv ? "அட்வான்ஸ் செலுத்தியது" : "செலுத்தியது", te: adv ? "అడ్వాన్స్ చెల్లింపు" : "చెల్లింపు" },
    note: r.kind === "obligation" && left != null
      ? all3((l) => left === 0 ? { en: "settled", hi: "चुक गया", mr: "चुकते", kn: "ತೀರಿದೆ", ta: "தீர்ந்தது", te: "తీరింది" }[l] : `${{ en: "left", hi: "बाकी", mr: "बाकी", kn: "ಉಳಿದಿದೆ", ta: "மீதம்", te: "మిగిలింది" }[l]} ₹${formatINR(left)}`)
      : r.kind === "payment_out" && r.settles ? all3((l) => ({ en: "counted against money to pay", hi: "बकाया में गिना", mr: "बाकीत धरले", kn: "ಕೊಡಬೇಕಾದ ಹಣದಿಂದ ಕಳೆಯಲಾಗಿದೆ", ta: "கொடுக்க வேண்டிய பணத்தில் கழிக்கப்பட்டது", te: "ఇవ్వాల్సిన డబ్బు నుండి తీసివేయబడింది" }[l])) : undefined,
  };
}

function entryRow(e: Entry, parties: Household[]): BreakdownRow {
  const h = parties.find((p) => p.id === e.household_id);
  return { id: e.id, date: e.date, ...tm(e), partyName: h?.display_name ?? "?", who: whoOf(h), amount: e.amount, direction: "in", raw: e.raw_text, hl: "Advance mila", label: { en: "Advance", hi: "एडवांस", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" } };
}

type Query = { measure: Measure; partyId: string | null; partyName: string | null; period: string; periodGiven: boolean; candidates?: PartyHit[] };

/** Records for ONE person, read through the person-first indexes (strict scoping, docs/retrieval-contract.md). */
async function partyEntries(id: string, from: string, to: string): Promise<Entry[]> {
  return db.entries.where("[household_id+date]").between([id, from], [id, to], true, true).toArray();
}
async function partyPayments(id: string): Promise<SalaryPayment[]> {
  return db.payments.where("household_id").equals(id).toArray();
}
async function partyLedger(id: string | null): Promise<LedgerEntry[]> {
  return id ? db.ledger.where("party_id").equals(id).toArray() : db.ledger.toArray();
}

/** Answers a resolved look-up. `draftNote` is described in the answer when a draft is on screen. */
export async function answerMoney(q: Query, parties: Household[], today: Date, lang: ScreenLang, draftNote?: Record<ScreenLang, string>): Promise<MoneyAnswer> {
  const a = await answerInner(q, parties, today, lang, draftNote);
  return { ...a, ctx: { ...a.ctx, figure: a.insight?.amount ?? null } };
}

async function answerInner(q: Query, parties: Household[], today: Date, lang: ScreenLang, draftNote?: Record<ScreenLang, string>): Promise<MoneyAnswer> {
  // Two saved people match the name: name both and ask; read nobody's records yet.
  if (q.candidates && q.candidates.length > 1) {
    const phrase = R.whichOne((l, sp) => q.candidates!.map((c) => nameFor({ h: parties.find((p) => p.id === c.id), name: c.name }, l, sp)), lang);
    return { phrase, insight: null, ctx: { measure: q.measure, period: q.period, lang, at: Date.now() }, candidates: q.candidates };
  }
  const h = q.partyId ? parties.find((p) => p.id === q.partyId) : undefined;
  // No name and no context: ask whose. Totals across people only when she asks for everyone.
  if (!h && !q.partyName && q.measure !== "to_pay" && q.measure !== "paid_out") {
    const phrase = R.whose(lang);
    return { phrase, insight: null, ctx: { measure: q.measure, period: q.period, lang, at: Date.now() } };
  }
  const ctx: ConvContext = { partyId: q.partyId, partyName: h?.display_name ?? q.partyName, measure: q.measure, period: q.period, lang, at: Date.now() };
  const name = (l: ScreenLang) => partyLabel(h, l, q.partyName ?? "?");
  const who: Who = { h, name: q.partyName ?? "?" };

  // A name that is not saved: say so; never answer for somebody else.
  if (!h && q.partyName) {
    const phrase = R.notSaved(q.partyName, lang);
    return { phrase, insight: null, ctx: { ...ctx, partyId: null } };
  }

  if (q.measure === "balance_due" && h) {
    const month = (q.period || monthKey(today)).slice(0, 7);
    const b = balanceDue(h, await partyEntries(h.id, `${month}-01`, `${month}-31`), await partyPayments(h.id), month);
    const pd = b.payday;
    const phrase = R.balance({ who, period: month, today, lang }, b);
    const HL: Record<string, string> = { pay: "Mahine ki tankhwah", adv: "− Mila advance", extra: "+ Extra kaam", leave: "− Chutti katauti", due: "= Mahine ka banta", salary: "− Mili tankhwah" };
    const row = (id: string, label: Record<ScreenLang, string>, amount: number, direction: Direction): BreakdownRow => ({ id: `${h.id}:${month}:${id}`, date: month, partyName: h.display_name, label, amount, direction, hl: HL[id] });
    const rows: BreakdownRow[] = [
      row("pay", { en: "Monthly salary", hi: "महीने की तनख्वाह", mr: "मासिक पगार", kn: "ತಿಂಗಳ ಸಂಬಳ", ta: "மாதச் சம்பளம்", te: "నెల జీతం" }, pd.monthly_pay, "none"),
      ...(pd.advances ? [row("adv", { en: "− Advances received", hi: "− मिला एडवांस", mr: "− मिळालेली उचल", kn: "− ಸಿಕ್ಕ ಅಡ್ವಾನ್ಸ್", ta: "− கிடைத்த அட்வான்ஸ்", te: "− వచ్చిన అడ్వాన్స్" }, pd.advances, "in")] : []),
      ...(pd.extras ? [row("extra", { en: "+ Extra work", hi: "+ एक्स्ट्रा काम", mr: "+ जादा काम", kn: "+ ಹೆಚ್ಚುವರಿ ಕೆಲಸ", ta: "+ கூடுதல் வேலை", te: "+ అదనపు పని" }, pd.extras, "none")] : []),
      ...(pd.leave_deduction ? [row("leave", { en: "− Leave deduction", hi: "− छुट्टी कटौती", mr: "− सुट्टी कपात", kn: "− ರಜೆ ಕಡಿತ", ta: "− லீவு பிடித்தம்", te: "− సెలవు కోత" }, pd.leave_deduction, "none")] : []),
      row("due", { en: "= Due for the month", hi: "= महीने का बनता", mr: "= महिन्याचे देय", kn: "= ಈ ತಿಂಗಳು ಬರಬೇಕಾದ್ದು", ta: "= இந்த மாதம் வர வேண்டியது", te: "= ఈ నెల రావాల్సింది" }, pd.due, "none"),
      ...(pd.received ? [row("salary", { en: "− Salary received", hi: "− मिली तनख्वाह", mr: "− मिळालेला पगार", kn: "− ಸಿಕ್ಕ ಸಂಬಳ", ta: "− கிடைத்த சம்பளம்", te: "− వచ్చిన జీతం" }, pd.received, "in")] : []),
    ];
    return {
      phrase, ctx: { ...ctx, period: month },
      insight: {
        title: all3((l) => `${b.excess > 0 ? { en: "Received more than due", hi: "बनता से ज़्यादा मिला", mr: "देयपेक्षा जास्त मिळाले", kn: "ಬರಬೇಕಾದ್ದಕ್ಕಿಂತ ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ", ta: "வர வேண்டியதைவிட அதிகம் கிடைத்தது", te: "రావాల్సిన దానికంటే ఎక్కువ వచ్చింది" }[l] : { en: "Still to receive", hi: "मिलना बाकी", mr: "मिळायचे बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" }[l]} · ${name(l)}`),
        amount: b.recorded ? (b.excess > 0 ? b.excess : b.amount) : null, direction: b.excess > 0 ? "in" : "owed", partyName: h.display_name,
        period: all3((l) => periodWords(month, today, l)), rows: b.recorded ? rows : [], excluded: draftNote,
        measure: "balance_due", periodKey: month, who: whoOf(h),
      },
    };
  }

  if (q.measure === "salary_received" && h) {
    const period = q.period || monthKey(today);
    const si = salaryIn(await partyPayments(h.id), h.id, period);
    const phrase = R.salaryIn({ who, period, today, lang }, si);
    return {
      phrase, ctx: { ...ctx, period },
      insight: {
        title: all3((l) => `${{ en: "Salary received", hi: "मिली तनख्वाह", mr: "मिळालेला पगार", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" }[l]} · ${name(l)}`),
        amount: si.recorded ? si.total : null, direction: "in", partyName: h.display_name, period: all3((l) => periodWords(period, today, l)),
        rows: si.items.map((p) => ({ id: p.id, date: p.date, ...tm(p), partyName: h.display_name, who: whoOf(h), amount: p.amount, direction: "in" as const, raw: p.note, hl: "Tankhwah", label: { en: "Salary", hi: "तनख्वाह", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" } })),
        excluded: draftNote, measure: "salary_received", periodKey: period, who: whoOf(h),
      },
    };
  }

  if (q.measure === "to_pay") {
    const rows = await partyLedger(q.partyId);
    const tp = toPay(rows, q.partyId);
    const open = openObligations(rows, q.partyId);
    const per = q.partyId ? [] : [...new Set(open.map((s) => s.o.party_id))].map((id) => ({ id, left: open.filter((s) => s.o.party_id === id).reduce((a, s) => a + s.left, 0) }));
    const phrase = q.partyId
      ? R.toPay({ who, period: "", today, lang }, tp)
      : R.toPayAll(lang, { recorded: tp.recorded, left: tp.left, per: per.map((p) => ({ who: { h: parties.find((x) => x.id === p.id), name: "?" }, left: p.left })) });
    const breakdown = [
      ...tp.items.map((s) => ledgerRow(s.o, parties, s.left)),
      ...tp.payments.map((p) => ledgerRow(p, parties)),
    ].sort((a, b) => a.date.localeCompare(b.date));
    return {
      phrase, ctx,
      insight: {
        title: all3((l) => q.partyId ? `${{ en: "Left to pay", hi: "देना बाकी", mr: "द्यायचे बाकी", kn: "ಕೊಡಲು ಉಳಿದದ್ದು", ta: "கொடுக்க மீதம்", te: "ఇవ్వడానికి మిగిలింది" }[l]} · ${name(l)}` : { en: "Left to pay · everyone", hi: "देना बाकी · सब", mr: "द्यायचे बाकी · सगळे", kn: "ಕೊಡಲು ಉಳಿದದ್ದು · ಎಲ್ಲರಿಗೂ", ta: "கொடுக்க மீதம் · எல்லோருக்கும்", te: "ఇవ్వడానికి మిగిలింది · అందరికీ" }[l]),
        amount: tp.recorded ? tp.left : null, direction: "owed", partyName: h?.display_name ?? null,
        period: all3((l) => ({ en: "as of today", hi: "आज तक", mr: "आजपर्यंत", kn: "ಇವತ್ತಿನವರೆಗೆ", ta: "இன்று வரை", te: "ఈరోజు వరకు" }[l])), rows: breakdown, excluded: draftNote,
        measure: "to_pay", periodKey: "", who: h ? whoOf(h) : null,
      },
    };
  }

  if (q.measure === "paid_out") {
    const rows = await partyLedger(q.partyId);
    const po = paidOut(rows, q.partyId, q.period);
    const phrase = R.paidOut({ who, period: q.period, today, lang, anyone: !q.partyId }, po);
    return {
      phrase, ctx,
      insight: {
        title: all3((l) => `${{ en: "Paid", hi: "दिया", mr: "दिले", kn: "ಕೊಟ್ಟಿದ್ದು", ta: "கொடுத்தது", te: "ఇచ్చింది" }[l]}${q.partyId ? ` · ${name(l)}` : ""}`),
        amount: po.recorded ? po.total : null, direction: "out", partyName: h?.display_name ?? null,
        period: all3((l) => periodWords(q.period, today, l)), rows: po.items.map((p) => ledgerRow(p, parties)), excluded: draftNote,
        measure: "paid_out", periodKey: q.period, who: h ? whoOf(h) : null,
      },
    };
  }

  // advance_in - incoming advances; the default period is this month (as the payday screen counts them)
  const period = q.period || monthKey(today);
  const [a, b] = period.length === 7 ? [`${period}-01`, `${period}-31`] : [period, period];
  const entries = q.partyId ? await partyEntries(q.partyId, a, b) : await entriesBetween(a, b);
  const ai = advancesIn(entries, q.partyId, period);
  const phrase = R.advanceIn({ who, period, today, lang }, ai);
  return {
    phrase, ctx: { ...ctx, period },
    insight: {
      title: all3((l) => `${{ en: "Advance received", hi: "एडवांस मिला", mr: "उचल मिळाली", kn: "ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿತು", ta: "அட்வான்ஸ் கிடைத்தது", te: "అడ్వాన్స్ వచ్చింది" }[l]} · ${name(l)}`),
      amount: ai.recorded ? ai.total : null, direction: "in", partyName: h?.display_name ?? null,
      period: all3((l) => periodWords(period, today, l)), rows: ai.items.map((e) => entryRow(e, parties)), excluded: draftNote,
      measure: "advance_in", periodKey: period, who: h ? whoOf(h) : null,
    },
  };
}

// ---------------------------------------------------------------- read-backs for money going out

export interface LedgerDraft {
  id: string;
  kind: LedgerEntry["kind"];
  party_id: string | null;
  party_name: string | null; // shown; for a new person this is the name that will be created
  amount: number | null;
  date: string;
  label: string;
  settles: string | null;
  raw_text: string;
  language: ScreenLang;
  /** The things bought ("doodh 40, sabzi 60"), if she named them. */
  items?: LineItem[];
  /** The item prices add up to this, not to her total. */
  mismatch?: number;
}

export function ledgerReadBack(d: LedgerDraft, parties: Household[], open: { id: string; left: number; amount: number }[], today = new Date()): PhraseFn {
  const h = parties.find((p) => p.id === d.party_id);
  const target = d.settles ? open.find((o) => o.id === d.settles) : undefined;
  const leftAfter = d.kind === "payment_out" && target ? Math.max(0, target.left - (d.amount ?? 0)) : null;
  return ledgerReadBackReply({ kind: d.kind, amount: d.amount, date: d.date, label: d.label, isNew: !h && !d.party_id?.startsWith("spend-"), items: d.items, mismatch: d.mismatch }, { h, name: d.party_name ?? "?" }, today, d.language, leftAfter);
}

/**
 * A credit-book balance as an answer card (blueprint Screen 11): one big figure (still to get), then what was given
 * on udhaar and what came back. Nothing given and nothing paid is "nothing recorded" (null), never a made-up ₹0.
 */
export function creditInsight(name: string, given: number, paid: number, today = new Date()): Insight {
  const all = (s: string): Record<ScreenLang, string> => ({ en: s, hi: s, mr: s, kn: s, ta: s, te: s });
  const date = today.toISOString().slice(0, 10);
  const rows: BreakdownRow[] = given || paid ? [
    { id: "credit:given", date, partyName: name, amount: given, direction: "owed", hl: "Udhaar diya",
      label: { en: "Given on credit", hi: "उधार दिया", mr: "उधार दिले", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು", ta: "கடன் கொடுத்தது", te: "అప్పు ఇచ్చింది" } },
    { id: "credit:paid", date, partyName: name, amount: paid, direction: "in", hl: "Wapas mila",
      label: { en: "Paid back", hi: "वापस मिला", mr: "परत मिळाले", kn: "ಮರಳಿ ಬಂದಿದ್ದು", ta: "திரும்பக் கிடைத்தது", te: "తిరిగి వచ్చింది" } },
  ] : [];
  return {
    title: { en: "Still to get", hi: "Lena baaki", mr: "घेणे बाकी", kn: "ಬರಬೇಕಾದ್ದು", ta: "வர வேண்டியது", te: "రావాల్సింది" },
    amount: rows.length ? Math.max(0, given - paid) : null, direction: "owed", partyName: name, // "in" on a balance means overpaid
    period: { en: "so far", hi: "Ab tak", mr: "आतापर्यंत", kn: "ಇಲ್ಲಿಯವರೆಗೆ", ta: "இதுவரை", te: "ఇప్పటివరకు" },
    rows, measure: "balance_due", periodKey: "", who: all(name),
  };
}
