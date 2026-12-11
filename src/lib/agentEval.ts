// The evaluation set for the agent: one diary and ~40 sentences in six languages with the action each must give.
// Used by agent.test.ts (offline, with recorded replies) and agent.live.test.ts (against Sarvam).
import type { AgentAction, AgentState } from "./agent";
import type { Diary } from "./facts";
import type { Entry, Household, LedgerEntry, SalaryPayment, ScreenLang } from "./types";
import type { ServiceJob } from "./services";

const H = (id: string, display_name: string, monthly_pay: number, extra: Partial<Household> = {}): Household => ({
  id, display_name, aliases: [display_name.replace(/ ji$/, "").toLowerCase()], monthly_pay, agreed_tasks: [], allowed_leave_days: 2,
  working_days_per_month: 30, deduct_leave: false, employer_language: "hi", created_at: "2026-11-01T00:00:00Z", ...extra,
} as Household);
export const EVAL_STATE: AgentState = {
  today: new Date("2026-12-09T10:00:00"),
  households: [H("h-sharma", "Sharma ji", 3000), H("h-mehta", "Mehta ji", 6000, { collect: true }), H("h-kirana", "Kirana wala", 0, { role: "person" }), H("h-abhishek", "Abhishek", 4000, { collect: true })],
  // "अभिषेक" in the credit book is the same Abhishek (written in Devanagari by the speech recogniser)
  customers: [{ name: "Ramesh", left: 300 }, { name: "Suresh", left: 0 }, { name: "अभिषेक", left: 5000 }],
  owes: [{ partyId: "h-kirana", left: 200 }],
  engines: new Set(["salary", "credit", "jobs", "spend", "fees"]),
  pending: null, history: [], lastParty: null,
};

/** step: fields the app's step must have; says: amounts / words the spoken answer must contain. */
export type Want = { tool: AgentAction["tool"]; step?: Partial<Record<string, unknown>>; says?: (number | string)[] };
/** [what she says, what must happen] — several wants = several actions in that order. */
export const EVAL: [string, Want[]][] = [
  // the teammates' case: someone took money / goods and will pay later
  ["Ramesh ne 500 rupaye liye, baad mein dega", [{ tool: "credit_given", step: { kind: "credit", name: "Ramesh", charged: 500 } }]],
  ["Ramesh ko 500 udhaar diya", [{ tool: "credit_given", step: { kind: "credit", name: "Ramesh", charged: 500 } }]],
  ["Ramesh 500 ka saaman udhaar le gaya", [{ tool: "credit_given", step: { kind: "credit", name: "Ramesh", charged: 500 } }]],
  ["Vijay ne 1200 ka maal liya, paise next week dega", [{ tool: "credit_given", step: { kind: "credit", name: "Vijay", charged: 1200 } }]],
  ["Suresh owes me 500", [{ tool: "credit_given", step: { kind: "credit", name: "Suresh", charged: 500 } }]],
  ["Suresh took 800 rupees, he will pay later", [{ tool: "credit_given", step: { kind: "credit", name: "Suresh", charged: 800 } }]],
  ["रमेश ने 500 रुपये उधार लिए", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  ["रमेश पे 700 बाकी है", [{ tool: "credit_given", step: { kind: "credit", charged: 700 } }]],
  ["रमेशने 500 रुपये उधार घेतले, नंतर देणार", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  ["ರಮೇಶ್ 500 ರೂಪಾಯಿ ಸಾಲ ತೆಗೆದುಕೊಂಡರು", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  ["ರಮೇಶ್‌ಗೆ 500 ಸಾಲ ಕೊಟ್ಟೆ, ಆಮೇಲೆ ಕೊಡ್ತಾರೆ", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  ["ரமேஷ் 500 ரூபாய் கடன் வாங்கினார்", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  ["రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు", [{ tool: "credit_given", step: { kind: "credit", charged: 500 } }]],
  // money coming in
  ["Ramesh ne 200 lauta diye", [{ tool: "money_received", step: { kind: "credit", name: "Ramesh", received: 200 } }]],
  ["Sharma ji se 3000 tankhwah mili", [{ tool: "money_received", step: { kind: "salary", householdId: "h-sharma", amount: 3000 } }]],
  ["Sharma ji ne 500 advance diya", [{ tool: "money_received", step: { kind: "entry", householdId: "h-sharma", type: "advance", amount: 500 } }]],
  ["Mehta ji ne kiraya diya 6000", [{ tool: "money_received", step: { kind: "salary", householdId: "h-mehta", amount: 6000 } }]],
  ["ರಮೇಶ್ 200 ವಾಪಸ್ ಕೊಟ್ಟರು", [{ tool: "money_received", step: { kind: "credit", received: 200 } }]],
  // she pays / owes
  ["Kirane wale ko 300 dene hai", [{ tool: "i_owe", step: { kind: "ledger", money: "obligation", partyId: "h-kirana", amount: 300 } }]],
  ["Maine kirane wale ko 200 de diye", [{ tool: "i_paid", step: { kind: "ledger", money: "payment_out", partyId: "h-kirana", amount: 200 } }]],
  ["dawai pe 250 kharch hua", [{ tool: "i_paid", step: { kind: "ledger", money: "payment_out", amount: 250 } }]],
  ["ಶರ್ಮಾ ಅವರಿಗೆ 800 ಕೊಡಬೇಕು", [{ tool: "i_owe", step: { kind: "ledger", money: "obligation", amount: 800 } }]],
  // work at houses
  ["Sharma ji ke yahan aaj jhaadu bartan kiya", [{ tool: "work_day", step: { kind: "entry", householdId: "h-sharma", type: "work" } }]],
  ["kal Sharma ji ke ghar chutti thi", [{ tool: "work_day", step: { kind: "entry", householdId: "h-sharma", type: "leave", date: "2026-12-08" } }]],
  ["ಇವತ್ತು ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡಿದೆ", [{ tool: "work_day", step: { kind: "entry", type: "work" } }]],
  // jobs
  ["Splendor ki servicing 800, 500 mile", [{ tool: "job_done", step: { kind: "credit", charged: 800, received: 500 } }]],
  // several at once
  ["Ramesh ne 500 liye aur Suresh ne 200 lautaye", [{ tool: "credit_given", step: { charged: 500 } }, { tool: "money_received", step: { received: 200 } }]],
  // new people
  ["naya customer jodo Anil", [{ tool: "add_person", step: { kind: "add", name: "Anil", role: "person" } }]],
  ["naya ghar Gupta ji, 4000 mahina", [{ tool: "add_person", step: { kind: "add", name: "Gupta ji", role: "employer", monthly: 4000 } }]],
  // questions
  // questions: answered from the facts (EVAL_DIARY)
  ["Ramesh ka kitna baaki hai?", [{ tool: "answer", step: { kind: "answer", customer: "Ramesh" }, says: [300] }]],
  ["kisne kitna udhaar liya?", [{ tool: "answer", says: [5000] }]],
  ["mujhe kisko kitna dena hai?", [{ tool: "answer", says: [200] }]],
  ["Sharma ji ka hisaab batao", [{ tool: "answer", step: { kind: "answer", partyId: "h-sharma" }, says: [2500] }]],
  ["ರಮೇಶ್ ಎಷ್ಟು ಕೊಡಬೇಕು?", [{ tool: "answer", says: [300] }]],
  ["kal kahan kaam kiya?", [{ tool: "answer", says: ["Sharma"] }]],
  // other things
  ["Sharma ji ko hisaab WhatsApp pe bhej do", [{ tool: "send_whatsapp", step: { kind: "whatsapp", partyId: "h-sharma" } }]],
  ["settings kholo", [{ tool: "open_page", step: { kind: "open", page: "settings" } }]],
  ["beta khana kha liya kya?", [{ tool: "nothing_to_do" }]],
  // field failures, 2026-12-11 (Kannada and Hindi on the vivo): the same person in three scripts, details for
  // someone already in the diary, "how much" about a person
  ["ಅಭಿಷೇಕ್ದು ಎಷ್ಟಾಯ್ತು?", [{ tool: "answer", step: { kind: "answer", partyId: "h-abhishek" }, says: [2500, 5000] }]],
  ["ಅಭಿಷೇಕ್, ನನಗೆ ಎಷ್ಟು ಕೊಡಬೇಕು?", [{ tool: "answer", step: { kind: "answer", partyId: "h-abhishek" }, says: [5000] }]],
  ["अभिषेक का कितना हुआ?", [{ tool: "answer", step: { kind: "answer", partyId: "h-abhishek" }, says: [2500, 5000] }]],
  ["ಅಭಿಷೇಕ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು", [{ tool: "add_person", step: { kind: "add", monthly: 10000 } }]],
  ["Abhishek tenant hai, har mahine 10000 kiraya dega", [{ tool: "add_person", step: { kind: "add", monthly: 10000, collect: true } }]],
  ["अभिषेक को मुझे 3000 देना है", [{ tool: "credit_given", step: { kind: "credit", charged: 3000 } }]],
];


// ---------------------------------------------------------------- whole diaries, for the facts sheet

const E = (id: string, household_id: string, date: string, type: Entry["type"], amount = 0, tasks: string[] = []): Entry => ({
  id, household_id, date, type, tasks, amount, raw_text: "", language: "hi", confidence: 1, confirmed: true, created_at: `${date}T09:00:00Z`, source: "voice",
});
const PAY = (id: string, household_id: string, date: string, amount: number, at = `${date}T10:00:00Z`): SalaryPayment => ({
  id, household_id, pay_month: date.slice(0, 7), date, amount, note: "", created_at: at,
});
const JOB = (id: string, name: string, date: string, charged: number | null, received: number | null): ServiceJob => ({ id, name, date, charged, received, unspecified: null, raw: "" });
const LED = (id: string, party_id: string, kind: LedgerEntry["kind"], date: string, amount: number, label = ""): LedgerEntry => ({
  id, party_id, kind, amount, date, label, note: "", settles: null, raw_text: "", language: "hi", created_at: `${date}T11:00:00Z`, source: "voice",
});

/**
 * Her real diary on 2026-12-11 (the vivo): Abhishek pays ₹4,000 rent; ₹200 (noted as an advance) on 9 Dec,
 * ₹500 + ₹500 + then ₹3,000 on 11 Dec, when only ₹2,800 was left: ₹200 extra. Rushikesh pays ₹5,000.
 */
export const FIELD_TODAY = new Date("2026-12-11T17:10:00");
export const FIELD_DIARY: Diary = {
  households: [
    H("h-abhishek", "Abhishek", 4000, { collect: true, aliases: ["abhishek", "अभिषेक"], created_at: "2026-12-09T10:26:15Z" }),
    H("h-rushikesh", "Rushikesh", 5000, { collect: true, aliases: ["rushikesh", "ऋषिकेश"], created_at: "2026-12-09T10:30:00Z" }),
  ],
  entries: [E("e1", "h-abhishek", "2026-12-09", "advance", 200)],
  payments: [
    PAY("p1", "h-abhishek", "2026-12-11", 500, "2026-12-11T00:33:39Z"),
    PAY("p2", "h-abhishek", "2026-12-11", 500, "2026-12-11T00:38:44Z"),
    PAY("p3", "h-abhishek", "2026-12-11", 3000, "2026-12-11T11:37:51Z"),
  ],
  jobs: [],
  ledger: [LED("l1", "h-rushikesh", "obligation", "2026-12-11", 2000)],
};

/** EVAL_STATE's people with their records, for questions the facts must answer. */
export const EVAL_DIARY: Diary = {
  households: EVAL_STATE.households,
  entries: [
    E("w1", "h-sharma", "2026-12-01", "work", 0, ["jhaadu", "bartan"]), E("w2", "h-sharma", "2026-12-02", "work", 0, ["jhaadu"]),
    E("w3", "h-sharma", "2026-12-03", "leave"), E("w4", "h-sharma", "2026-12-04", "work"), E("w5", "h-sharma", "2026-12-08", "work", 0, ["pocha"]),
    E("a1", "h-sharma", "2026-12-05", "advance", 500),
    E("w6", "h-sharma", "2026-11-10", "work"),
  ],
  payments: [
    PAY("s1", "h-sharma", "2026-11-30", 3000),
    PAY("m1", "h-mehta", "2026-12-02", 6000),
    PAY("ab1", "h-abhishek", "2026-12-05", 1500),
    PAY("ab0", "h-abhishek", "2026-11-04", 4000),
  ],
  jobs: [
    JOB("j1/0", "Ramesh", "2026-12-03", 500, null), JOB("j2/0", "Ramesh", "2026-12-07", null, 200),
    JOB("j3/0", "Suresh", "2026-12-01", 200, null), JOB("j4/0", "Suresh", "2026-12-06", null, 200),
    JOB("j5/0", "अभिषेक", "2026-12-08", 5000, null),
  ],
  ledger: [LED("k1", "h-kirana", "obligation", "2026-12-04", 200), LED("x1", "spend-medicine", "payment_out", "2026-12-07", 250)],
};

// ---------------------------------------------------------------- thinking: surprise questions and remarks

export interface ThinkCase {
  diary: "field" | "eval";
  say: string;
  lang: ScreenLang;
  /** The conversation before her sentence, oldest first. */
  history?: { who: "her" | "app"; text: string }[];
  /** The entry on screen waiting for her yes. */
  pending?: string;
  lastParty?: string;
  /** Any of these tools is right for the first action. */
  want: AgentAction["tool"][];
  says?: (number | string)[];
  /** Amounts the answer must not give. */
  not?: number[];
}

const AFTER_3000: ThinkCase["history"] = [
  { who: "her", text: "अभिषेक ने मुझे 3000 दिया।" },
  { who: "app", text: "Abhishek paid ₹3,000. Only ₹2,800 was due, so ₹200 is extra — shall I save it?" },
  { who: "her", text: "लिख दो, लिख दो।" },
  { who: "app", text: "Saved." },
];

/** What a judge might ask, in any words: every answer must come from her records, and nothing is written twice. */
export const THINK: ThinkCase[] = [
  // the field conversation of 2026-12-11, exactly as she said it
  { diary: "field", lang: "hi", say: "अभिषेक ने मुझे एक्स्ट्रा कुछ दिया क्या?", history: AFTER_3000, want: ["answer"], says: [200] },
  { diary: "field", lang: "hi", say: "पर अभिषेक का तो 2800 ही बाकी था, पर उसने मुझे 3000 दिया ना।", history: [...AFTER_3000!, { who: "her", text: "अभिषेक ने मुझे एक्स्ट्रा कुछ दिया क्या?" }], lastParty: "Abhishek", want: ["answer"], says: [200] },
  { diary: "field", lang: "hi", say: "अभिषेक का कितना हुआ?", want: ["answer"], says: [200] },
  { diary: "field", lang: "hi", say: "Abhishek ne is mahine kitna diya total?", want: ["answer"], says: [4200] },
  { diary: "field", lang: "hi", say: "Abhishek ne aakhri baar kab paise diye aur kitne?", want: ["answer"], says: [3000] },
  { diary: "field", lang: "hi", say: "Rushikesh ne kiraya diya kya?", want: ["answer"], says: [5000] },
  { diary: "field", lang: "hi", say: "kis kis ka kiraya abhi baaki hai?", want: ["answer"], says: ["Rushikesh", 5000], not: [2800] },
  { diary: "field", lang: "hi", say: "aaj maine kya kya likha?", want: ["answer"], says: [3000] },
  { diary: "field", lang: "hi", say: "is mahine kiraya kitna aaya?", want: ["answer"], says: [4200] },
  { diary: "field", lang: "hi", say: "mujhe kisi ko paise dene hain kya?", want: ["answer"], says: ["Rushikesh", 2000] },
  { diary: "field", lang: "kn", say: "ಅಭಿಷೇಕ್ ಹೆಚ್ಚು ಹಣ ಕೊಟ್ಟಿದ್ದಾರಾ?", want: ["answer"], says: [200] },
  { diary: "field", lang: "en", say: "Did Abhishek pay more than he owed this month?", want: ["answer"], says: [200] },
  { diary: "field", lang: "hi", say: "lekin uska to 2800 hi baaki tha na?", pending: "money_received Abhishek ₹3,000", lastParty: "Abhishek", want: ["answer"], says: [2800] },
  { diary: "field", lang: "hi", say: "Abhishek ne aaj phir 500 diye", want: ["money_received"] },
  // the fuller diary (EVAL_DIARY, today 9 Dec)
  { diary: "eval", lang: "hi", say: "Sharma ji ke yahan is mahine kitne din kaam kiya?", want: ["answer"], says: [4] },
  { diary: "eval", lang: "hi", say: "Sharma ji se abhi kitna lena baaki hai?", want: ["answer"], says: [2500] },
  { diary: "eval", lang: "hi", say: "Sharma ji ne pichhle mahine poori tankhwah di thi?", want: ["answer"], says: [3000] },
  { diary: "eval", lang: "hi", say: "Mehta ji ka kiraya aa gaya?", want: ["answer"], says: [6000] },
  { diary: "eval", lang: "hi", say: "sabse zyada udhaar kiske upar hai?", want: ["answer"], says: [5000] },
  { diary: "eval", lang: "hi", say: "Suresh pe kuch baaki hai?", want: ["answer"], says: ["no"] },
  // she states a balance: the same as the diary = confirming it; a different one = new money (never an argument)
  { diary: "eval", lang: "hi", say: "Ramesh pe 300 baaki hai na", want: ["answer"], says: [300] },
  { diary: "eval", lang: "hi", say: "अभिषेक को मुझे 5000 देना है", want: ["answer"], says: [5000] },
  { diary: "eval", lang: "en", say: "Suresh owes me 500", want: ["credit_given"] },
  { diary: "eval", lang: "hi", say: "dawai pe kitna kharch hua is mahine?", want: ["answer"], says: [250] },
  { diary: "eval", lang: "hi", say: "kal kya likha tha?", want: ["answer"], says: [5000] },
  { diary: "eval", lang: "hi", say: "Abhishek ka kiraya aur udhaar milake kitna lena hai?", want: ["answer"], says: [7500] },
  { diary: "eval", lang: "mr", say: "रमेशकडे किती बाकी आहे?", want: ["answer"], says: [300] },
  { diary: "eval", lang: "ta", say: "ரமேஷ் எவ்வளவு கொடுக்கணும்?", want: ["answer"], says: [300] },
  { diary: "eval", lang: "te", say: "శర్మ గారి దగ్గర ఎంత రావాలి?", want: ["answer"], says: [2500] },
  { diary: "eval", lang: "en", say: "How much did I get from customers this month?", want: ["answer"], says: [400] },
  { diary: "eval", lang: "hi", say: "Ramesh ne 200 lauta diye", want: ["money_received"] },
  { diary: "eval", lang: "hi", say: "Mera beta school gaya hai", want: ["nothing_to_do"] },
  { diary: "eval", lang: "hi", say: "Gupta ji ka kitna baaki hai?", want: ["answer"], not: [2500, 300, 5000] },
];
