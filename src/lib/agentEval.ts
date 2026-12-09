// The evaluation set for the agent: one diary and ~40 sentences in six languages with the action each must give.
// Used by agent.test.ts (offline, with recorded replies) and agent.live.test.ts (against Sarvam).
import type { AgentAction, AgentState } from "./agent";
import type { Household } from "./types";

const H = (id: string, display_name: string, monthly_pay: number, extra: Partial<Household> = {}): Household => ({
  id, display_name, aliases: [display_name.replace(/ ji$/, "").toLowerCase()], monthly_pay, agreed_tasks: [], allowed_leave_days: 2,
  working_days_per_month: 30, deduct_leave: false, employer_language: "hi", created_at: "2026-11-01T00:00:00Z", ...extra,
} as Household);
export const EVAL_STATE: AgentState = {
  today: new Date("2026-12-09T10:00:00"),
  households: [H("h-sharma", "Sharma ji", 3000), H("h-mehta", "Mehta ji", 6000, { collect: true }), H("h-kirana", "Kirana wala", 0, { role: "person" })],
  customers: [{ name: "Ramesh", left: 300 }, { name: "Suresh", left: 0 }],
  owes: [{ partyId: "h-kirana", left: 200 }],
  engines: new Set(["salary", "credit", "jobs", "spend", "fees"]),
  pending: null, history: [], lastParty: null,
};

export type Want = { tool: AgentAction["tool"]; step?: Partial<Record<string, unknown>> };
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
  ["Ramesh ka kitna baaki hai?", [{ tool: "ask_money", step: { kind: "ask", customer: "Ramesh", about: "they_owe_me" } }]],
  ["kisne kitna udhaar liya?", [{ tool: "ask_money", step: { kind: "ask", about: "they_owe_me" } }]],
  ["mujhe kisko kitna dena hai?", [{ tool: "ask_money", step: { kind: "ask", about: "i_owe" } }]],
  ["Sharma ji ka hisaab batao", [{ tool: "ask_money", step: { kind: "ask", partyId: "h-sharma" } }]],
  ["ರಮೇಶ್ ಎಷ್ಟು ಕೊಡಬೇಕು?", [{ tool: "ask_money", step: { kind: "ask", about: "they_owe_me" } }]],
  ["aaj kahan kaam kiya?", [{ tool: "ask_day" }]],
  // other things
  ["Sharma ji ko hisaab WhatsApp pe bhej do", [{ tool: "send_whatsapp", step: { kind: "whatsapp", partyId: "h-sharma" } }]],
  ["settings kholo", [{ tool: "open_page", step: { kind: "open", page: "settings" } }]],
  ["beta khana kha liya kya?", [{ tool: "nothing_to_do" }]],
];

