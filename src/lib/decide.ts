// One turn of the agent, with the app's own judgement around the model:
//   - a sentence that TELLS new money (an amount, not a question, not money already written today, not the
//     balance the diary already shows) is a record: when the model answered it instead ("No, Suresh owes you
//     nothing"), it is asked again without the answer tool, so her words are written (after her yes), never argued.
import { agentPlan, planSteps, type AgentResult, type AgentState, type Step } from "./agent";
import { findParty, amountOf } from "./assistant";
import { computePayday } from "./payday";
import { creditByCustomer } from "./categories";
import { toPay } from "./ledger";
import { mentions, sameName } from "./services";
import { monthKey } from "./dates";
import { numbersIn, savedToday, type Diary } from "./facts";
import type { Keys } from "./upgrades";

// a question or a tag ("..., na?", "दिया ना", "ಅಲ್ವಾ"): she is asking or checking, not telling
const QUESTION = /\?|(^|[^\p{L}])(kya|kyaa|kitna|kitne|kitni|kab|kaun|kis|kisne|kisko|kiska|kiske|kahan|kaise|kyun|kyon|batao|bataiye|bolo|did|does|how|what|who|whom|when|why|which|is it|was it|right)(?=$|[^\p{L}])|क्या|कितन|कब|कौन|किस|कहाँ|कहां|कैसे|क्यों|बताओ|बताइए|किती|कधी|कोण|कुठे|का\s*$|ಎಷ್ಟು|ಏನು|ಯಾರು|ಯಾವಾಗ|ಎಲ್ಲಿ|ಹೇಗೆ|ಯಾಕೆ|ಆ\s*$|ಅಲ್ವಾ|ಅಲ್ಲವಾ|ಎವ್ವಳವು|எவ்வளவு|என்ன|யார்|எப்போ|ஏன்|ஆ\s*$|இல்லையா|ఎంత|ఏమి|ఎవరు|ఎప్పుడు|ఎందుకు|కదా|ఆ\s*$/iu;
const TAG = /(^|[\s,])(na|naa|ना|ನಾ|ನ)\s*[.?!।]*\s*$/iu;

const REMARK = /(^|[^\p{L}\p{M}])(tha|thi|lekin|magar|but|already|pehle|था|थी|थे|लेकिन|पहले|ही|तो)($|[^\p{L}\p{M}])|ಈಗಾಗಲೇ|ஏற்கனவே|ఇప్పటికే/iu;

/** What this person owes or is owed now, in every form the diary shows (for "she is only confirming it"). */
function balancesOf(text: string, d: Diary, today: Date): number[] {
  const out: number[] = [];
  const h = findParty(text, d.households);
  const house = h ? d.households.find((x) => x.id === h.id) : undefined;
  const book = creditByCustomer(d.jobs);
  const names = house ? [house.display_name, ...house.aliases] : [];
  const cust = book.filter((c) => (house ? names.some((n) => sameName(n, c.name)) : mentions(text, c.name)));
  const month = monthKey(today);
  let rent = 0;
  if (house) {
    const p = computePayday(house, d.entries.filter((e) => e.household_id === house.id && e.date.startsWith(month) && !e.deleted), month, d.payments.filter((x) => x.household_id === house.id && x.pay_month === month && !x.deleted));
    rent = Math.max(0, p.balance);
    if (rent) out.push(rent);
    const mine = toPay(d.ledger.filter((r) => r.party_id === house.id), house.id).left;
    if (mine) out.push(mine);
  }
  const udhaar = cust.reduce((a, c) => a + c.left, 0);
  if (udhaar) out.push(udhaar);
  if (rent && udhaar) out.push(rent + udhaar);
  return out;
}

/** She tells new money: an amount, said as a statement, that is not already in her diary that way. */
export function statesNewMoney(text: string, d: Diary, today: Date): boolean {
  const amounts = [...new Set([...numbersIn(text).filter((n) => n >= 10 && !(n >= 1990 && n <= 2100)), ...(amountOf(text, today) != null ? [amountOf(text, today)!] : [])])];
  if (!amounts.length || QUESTION.test(text) || TAG.test(text)) return false;
  const h = findParty(text, d.households);
  const who = h ? { householdId: h.id } : { name: creditByCustomer(d.jobs).find((c) => mentions(text, c.name))?.name ?? null };
  // The same amount said again is new money, unless she is only remarking on what is written.
  if (amounts.some((a) => savedToday(d, today, who, a, text).length)) return !REMARK.test(text);
  const bal = balancesOf(text, d, today);
  if (amounts.some((a) => bal.includes(a))) return false; // confirming what the diary shows
  return true;
}

export interface Decision extends AgentResult { steps: Step[]; replanned: boolean }

/** The model's plan for her sentence, checked: an answer to a sentence that tells new money is planned again as a record. */
export async function agentDecide(text: string, state: AgentState, keys: Keys, diary: Diary | null, signal?: AbortSignal): Promise<Decision | null> {
  const r = await agentPlan(text, state, keys, signal);
  if (!r) return null;
  const steps = planSteps(r.actions, text, state);
  if (steps[0]?.kind !== "answer" || !diary || !statesNewMoney(text, diary, state.today)) return { ...r, steps, replanned: false };
  // only the tools that write money: she told an amount
  const again = await agentPlan(text, state, keys, signal, { without: ["answer", "nothing_to_do", "add_person", "open_page", "app_task", "send_whatsapp", "yes_save", "no_cancel", "work_day"] });
  if (!again) return null; // the rules read it
  return { actions: again.actions, ms: r.ms + again.ms, steps: planSteps(again.actions, text, state), replanned: true };
}
