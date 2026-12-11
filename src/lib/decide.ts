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
import { creditRule } from "./creditRules";
import { normalize, tokenize } from "./normalize";
import type { Keys } from "./upgrades";

// a question or a tag ("..., na?", "दिया ना", "ಅಲ್ವಾ"): she is asking or checking, not telling
const QUESTION = /\?|(^|[^\p{L}])(kya|kyaa|kitna|kitne|kitni|kab|kaun|kis|kisne|kisko|kiska|kiske|kahan|kaise|kyun|kyon|batao|bataiye|bolo|did|does|how|what|who|whom|when|why|which|is it|was it|right)(?=$|[^\p{L}])|क्या|कितन|कब|कौन|किस|कहाँ|कहां|कैसे|क्यों|बताओ|बताइए|किती|कधी|कोण|कुठे|का\s*$|ಎಷ್ಟು|ಏನು|ಯಾರು|ಯಾವಾಗ|ಎಲ್ಲಿ|ಹೇಗೆ|ಯಾಕೆ|ಆ\s*$|ಅಲ್ವಾ|ಅಲ್ಲವಾ|ಎವ್ವಳವು|எவ்வளவு|என்ன|யார்|எப்போ|ஏன்|ஆ\s*$|இல்லையா|ఎంత|ఏమి|ఎవరు|ఎప్పుడు|ఎందుకు|కదా|ఆ\s*$/iu;
const TAG = /(^|[\s,])(na|naa|ना|ನಾ|ನ)\s*[.?!।]*\s*$/iu;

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
  if (amounts.some((a) => savedToday(d, today, who, a).length)) return false; // talking about today's money
  const bal = balancesOf(text, d, today);
  if (amounts.some((a) => bal.includes(a))) return false; // confirming what the diary shows
  return true;
}

export interface Decision extends AgentResult { steps: Step[]; replanned: boolean }

/** The model's plan for her sentence, checked: an answer to a sentence that tells new money is planned again as a record. */
export async function agentDecide(text: string, state: AgentState, keys: Keys, diary: Diary | null, signal?: AbortSignal): Promise<Decision | null> {
  const r = await agentPlan(text, state, keys, signal);
  if (!r) return null;
  const steps = checkSteps(planSteps(r.actions, text, state), text, state);
  if (steps[0]?.kind !== "answer" || !diary || !statesNewMoney(text, diary, state.today)) return { ...r, steps, replanned: false };
  // only the tools that write money: she told an amount
  const again = await agentPlan(text, state, keys, signal, { without: ["answer", "nothing_to_do", "add_person", "open_page", "send_whatsapp", "yes_save", "no_cancel", "work_day"] });
  if (!again) return null; // the rules read it
  return { actions: again.actions, ms: r.ms + again.ms, steps: checkSteps(planSteps(again.actions, text, state), text, state), replanned: true };
}

// Words that are never a thing bought: names of the act, the money, the day. A sentence of only these (and a name
// and an amount) names no items, so items the model added came from elsewhere ("Abhishek ne 70 diye" + Gagan's chai).
const NOT_ITEMS = new Set([
  "ne", "ko", "se", "ka", "ki", "ke", "aur", "or", "bhi", "hi", "to", "toh", "ab", "abhi", "pe", "par", "mein", "me", "wala", "wale", "wali",
  "diye", "diya", "di", "de", "dega", "degi", "denge", "dene", "dena", "diyo", "liye", "liya", "li", "le", "lega", "legi", "lena", "lene", "gaya", "gayi", "gaye", "kar", "kiya", "kiye",
  "mile", "mila", "mili", "milgaye", "lautaye", "lautaya", "lautayi", "lauta", "wapas", "vapas", "chukaya", "chuka", "chukaye", "jama", "bheje", "bheja",
  "hai", "hain", "tha", "the", "thi", "ho", "hua", "hue", "hui", "baaki", "baki", "udhaar", "udhar", "paise", "paisa", "rupaye", "rupay", "rupees", "rupee", "rs", "rs.", "₹",
  "mujhe", "maine", "mera", "meri", "mere", "humne", "usne", "unhone", "uska", "unka", "aaj", "kal", "parso", "subah", "shaam", "raat", "abhi", "sab", "pura", "poora",
  "ji", "bhai", "bhaiya", "didi", "sahab", "aunty", "uncle", "has", "have", "paid", "gave", "me", "i", "got", "from", "back", "returned", "today", "yesterday",
  "ने", "को", "से", "का", "की", "के", "और", "भी", "ही", "तो", "अब", "पे", "पर", "में", "दिए", "दिया", "दी", "दे", "देगा", "देना", "लिए", "लिया", "ली", "ले", "लेना", "गया", "गई", "गए",
  "मिले", "मिला", "मिली", "लौटाए", "लौटाया", "वापस", "चुकाया", "जमा", "है", "हैं", "था", "थे", "थी", "हुआ", "बाकी", "बाक़ी", "उधार", "पैसे", "पैसा", "रुपये", "रुपए", "मुझे", "मैंने", "आज", "कल", "सब", "जी", "भाई",
]);

/** She named things in this sentence: some word that is not her people, a number, or the words of paying and owing. */
function namesThings(text: string, names: string[]): boolean {
  const own = new Set(names.flatMap((n) => tokenize(normalize(n))));
  return tokenize(normalize(text)).some((w) => !/^[\d.,₹]+$/.test(w) && !NOT_ITEMS.has(w) && !own.has(w) && ![...own].some((o) => sameName(o, w)));
}

/**
 * The app's own reading over the model's, where the words are plain:
 * - "Abhishek ne 70 diye" is money she GOT. When the model wrote it as new udhaar and the rules read the same
 *   sentence as a payment from the same person, the payment is kept (one money fact only).
 * - Items only from this sentence: none named here, none kept.
 */
export function checkSteps(steps: Step[], text: string, s: Pick<AgentState, "today" | "households" | "customers" | "engines">): Step[] {
  const money = steps.filter((x) => x.kind === "credit" || x.kind === "ledger" || x.kind === "salary");
  const people = [...s.customers.map((c) => c.name), ...s.households.flatMap((h) => [h.display_name, ...h.aliases])];
  const things = namesThings(text, people);
  return steps.map((st): Step => {
    if (st.kind === "credit" && st.charged != null && st.received == null && money.length === 1) {
      const rule = creditRule(text, s.households, s.customers, s.engines, s.today);
      if (rule && rule.charged == null && rule.received != null && rule.name && st.name && sameName(rule.name, st.name)) {
        return { ...st, charged: null, received: st.charged ?? rule.received, items: [], mismatch: undefined };
      }
    }
    if ((st.kind === "credit" || st.kind === "ledger") && st.items?.length && !things) return { ...st, items: [], mismatch: undefined };
    return st;
  });
}
