// One sample of every reply template, with realistic demo-ledger data. Used by replies.test.ts (exact amounts,
// word limits, direction verbs) and to print the listening-test kit for native speakers (plan.md Phase 2).
import { newHousehold } from "../db";
import { iso, addDays, monthKey } from "../dates";
import type { ScreenLang } from "../types";
import type { PhraseFn } from "../phrases";
import { answers as R, detail, entryReadBack, householdReadBack, ledgerReadBackReply, salaryReadBack, saved as S, voice as V, type Who } from "./index";

export const TODAY = new Date(2026, 10, 29);
const thisMonth = monthKey(TODAY);
const lastMonth = monthKey(new Date(2026, 9, 1));
export const SHARMA: Who = { h: newHousehold("Sharma ji", 3000, { id: "h-sharma", aliases: ["sharma", "शर्मा"] }), name: "Sharma ji" };
export const RAMESH: Who = { h: newHousehold("Ramesh bhai", 0, { id: "p-ramesh", aliases: ["ramesh", "रमेश"], role: "person" }), name: "Ramesh bhai" };

export interface Sample {
  id: string;
  kind: "answer" | "read-back" | "saved" | "detail";
  phrase: (l: ScreenLang) => PhraseFn;
  amounts: number[]; // every amount the reply must state exactly
  zero?: boolean; // a recorded ₹0
  none?: boolean; // nothing recorded (must not say ₹0 / zero)
  direction?: "in" | "out" | "owed"; // read-backs must say it with a verb
  day?: boolean; // read-backs must say the day
}

const c = (period: string, who = SHARMA) => (l: ScreenLang) => ({ who, period, today: TODAY, lang: l });

export const SAMPLES: Sample[] = [
  { id: "balance-due", kind: "answer", amounts: [2700], phrase: (l) => R.balance(c(thisMonth)(l), { recorded: true, amount: 2700, excess: 0 }) },
  { id: "balance-last-month", kind: "answer", amounts: [1800], phrase: (l) => R.balance(c(lastMonth)(l), { recorded: true, amount: 1800, excess: 0 }) },
  { id: "balance-paid-in-full", kind: "answer", amounts: [0], zero: true, phrase: (l) => R.balance(c(thisMonth)(l), { recorded: true, amount: 0, excess: 0 }) },
  { id: "balance-excess", kind: "answer", amounts: [300], phrase: (l) => R.balance(c(thisMonth)(l), { recorded: true, amount: 0, excess: 300 }) },
  { id: "balance-nothing", kind: "answer", amounts: [], none: true, phrase: (l) => R.balance(c(thisMonth)(l), { recorded: false, amount: 0, excess: 0 }) },
  { id: "advance-in", kind: "answer", amounts: [300], phrase: (l) => R.advanceIn(c(thisMonth)(l), { recorded: true, total: 300 }) },
  { id: "advance-in-last-month", kind: "answer", amounts: [200], phrase: (l) => R.advanceIn(c(lastMonth)(l), { recorded: true, total: 200 }) },
  { id: "advance-nothing", kind: "answer", amounts: [], none: true, phrase: (l) => R.advanceIn(c(thisMonth)(l), { recorded: false, total: 0 }) },
  { id: "salary-in", kind: "answer", amounts: [1000], phrase: (l) => R.salaryIn(c(lastMonth)(l), { recorded: true, total: 1000 }) },
  { id: "salary-nothing", kind: "answer", amounts: [], none: true, phrase: (l) => R.salaryIn(c(thisMonth)(l), { recorded: false, total: 0 }) },
  { id: "to-pay", kind: "answer", amounts: [300], phrase: (l) => R.toPay(c("", RAMESH)(l), { recorded: true, left: 300 }) },
  { id: "to-pay-zero", kind: "answer", amounts: [0], zero: true, phrase: (l) => R.toPay(c("", RAMESH)(l), { recorded: true, left: 0 }) },
  { id: "to-pay-nothing", kind: "answer", amounts: [], none: true, phrase: (l) => R.toPay(c("", SHARMA)(l), { recorded: false, left: 0 }) },
  { id: "to-pay-all", kind: "answer", amounts: [1100, 300, 800], phrase: (l) => R.toPayAll(l, { recorded: true, left: 1100, per: [{ who: RAMESH, left: 300 }, { who: SHARMA, left: 800 }] }) },
  { id: "paid-out", kind: "answer", amounts: [500], phrase: (l) => R.paidOut(c("", RAMESH)(l), { recorded: true, total: 500 }) },
  { id: "paid-out-nothing", kind: "answer", amounts: [], none: true, phrase: (l) => R.paidOut(c(lastMonth, RAMESH)(l), { recorded: false, total: 0 }) },
  { id: "not-saved", kind: "answer", amounts: [], phrase: (l) => R.notSaved("Gupta ji", l) },
  { id: "whose", kind: "answer", amounts: [], phrase: (l) => R.whose(l) },
  { id: "advance-read-back", kind: "read-back", amounts: [500], direction: "in", day: true, phrase: (l) => entryReadBack({ type: "advance", tasks: [], amount: 500, date: iso(TODAY) }, SHARMA, TODAY, l) },
  { id: "work-and-advance-read-back", kind: "read-back", amounts: [500], direction: "in", day: true, phrase: (l) => entryReadBack({ type: "advance", tasks: ["jhaadu", "bartan"], amount: 500, date: iso(TODAY) }, SHARMA, TODAY, l) },
  { id: "advance-yesterday-read-back", kind: "read-back", amounts: [300], direction: "in", day: true, phrase: (l) => entryReadBack({ type: "advance", tasks: [], amount: 300, date: iso(addDays(TODAY, -1)) }, SHARMA, TODAY, l) },
  { id: "work-read-back", kind: "read-back", amounts: [], day: true, phrase: (l) => entryReadBack({ type: "work", tasks: ["jhaadu", "bartan"], amount: null, date: iso(TODAY) }, SHARMA, TODAY, l) },
  { id: "leave-read-back", kind: "read-back", amounts: [], day: true, phrase: (l) => entryReadBack({ type: "leave", tasks: [], amount: null, date: iso(TODAY) }, SHARMA, TODAY, l) },
  { id: "extra-read-back", kind: "read-back", amounts: [200], day: true, phrase: (l) => entryReadBack({ type: "extra", tasks: ["party"], amount: 200, date: iso(TODAY) }, SHARMA, TODAY, l) },
  { id: "owe-read-back", kind: "read-back", amounts: [800], direction: "owed", phrase: (l) => ledgerReadBackReply({ kind: "obligation", amount: 800, date: iso(TODAY), label: "", isNew: false }, RAMESH, TODAY, l, null) },
  { id: "paid-read-back", kind: "read-back", amounts: [500, 300], direction: "out", day: true, phrase: (l) => ledgerReadBackReply({ kind: "payment_out", amount: 500, date: iso(TODAY), label: "", isNew: false }, RAMESH, TODAY, l, 300) },
  { id: "paid-settles-read-back", kind: "read-back", amounts: [300], direction: "out", day: true, phrase: (l) => ledgerReadBackReply({ kind: "payment_out", amount: 300, date: iso(TODAY), label: "", isNew: false }, RAMESH, TODAY, l, 0) },
  { id: "household-read-back", kind: "read-back", amounts: [4000], phrase: (l) => householdReadBack("Mehta House", 4000, l) },
  { id: "salary-read-back", kind: "read-back", amounts: [2700], direction: "in", phrase: (l) => salaryReadBack(SHARMA, 2700, l) },
  { id: "saved", kind: "saved", amounts: [], phrase: (l) => S.plain(l) },
  { id: "saved-advance-total", kind: "saved", amounts: [800], phrase: (l) => S.advance(800, l) },
  { id: "saved-ledger-left", kind: "saved", amounts: [300], phrase: (l) => S.ledger(RAMESH, 300, l) },
  { id: "saved-household", kind: "saved", amounts: [], phrase: (l) => S.household("Mehta House", l) },
  {
    id: "detail", kind: "detail", amounts: [3000, 300, 2700], phrase: (l) => detail([
      { label: { en: "Monthly salary", hi: "महीने की तनख्वाह", mr: "मासिक पगार", kn: "ತಿಂಗಳ ಸಂಬಳ", ta: "மாதச் சம்பளம்", te: "నెల జీతం" }, hl: "Mahine ki tankhwah", amount: 3000 },
      { label: { en: "− Advances received", hi: "− मिला एडवांस", mr: "− मिळालेली उचल", kn: "− ಸಿಕ್ಕ ಅಡ್ವಾನ್ಸ್", ta: "− கிடைத்த அட்வான்ஸ்", te: "− వచ్చిన అడ్వాన్స్" }, hl: "− Mila advance", amount: 300 },
      { label: { en: "= Due for the month", hi: "= महीने का बनता", mr: "= महिन्याचे देय", kn: "= ಈ ತಿಂಗಳು ಬರಬೇಕಾದ್ದು", ta: "= இந்த மாதம் வர வேண்டியது", te: "= ఈ నెల రావాల్సింది" }, hl: "= Mahine ka banta", amount: 2700 },
    ], l),
  },
  // Phase 3: voice control
  { id: "opened-records", kind: "answer", amounts: [], phrase: (l) => V.opened("records", l) },
  { id: "opened-person", kind: "answer", amounts: [], phrase: (l) => V.opened("people", l, "Sharma ji") },
  { id: "help", kind: "answer", amounts: [], phrase: (l) => V.help(l, { draft: false, name: "Sharma ji" }) },
  { id: "help-draft", kind: "answer", amounts: [], phrase: (l) => V.help(l, { draft: true, name: "Sharma ji" }) },
  { id: "not-understood-money", kind: "answer", amounts: [], phrase: (l) => V.notUnderstood(l, "money", "Sharma ji") },
  { id: "not-understood-twice", kind: "answer", amounts: [], phrase: (l) => V.stillNotUnderstood(l) },
  { id: "offline", kind: "answer", amounts: [], phrase: (l) => V.offline(l) },
  { id: "session-ended", kind: "answer", amounts: [], phrase: (l) => V.ended(l) },
  { id: "language-switched", kind: "answer", amounts: [], phrase: (l) => V.language(l) },
  { id: "muted", kind: "answer", amounts: [], phrase: (l) => V.muted(l) },
];
