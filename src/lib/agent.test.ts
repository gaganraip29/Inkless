import { describe, expect, it } from "vitest";
import { agentPrompt, planSteps, readAction, readReply, stepDate, AGENT_TOOLS, TOOL_NAMES } from "./agent";
import { EVAL_STATE as S } from "./agentEval";

const call = (name: string, args: object) => ({ type: "function", function: { name, arguments: JSON.stringify(args) } });
const reply = (...calls: object[]) => ({ choices: [{ message: { role: "assistant", content: null, tool_calls: calls } }] });

describe("agent: reading the model's reply", () => {
  it("reads tool calls into checked actions", () => {
    const a = readReply(reply(call("credit_given", { party: "Ramesh", amount: 500, item: "rice" })));
    expect(a).toEqual([{ tool: "credit_given", party: "Ramesh", amount: 500, items: [{ name: "Rice", qty: null, price: null }], when: null }]);
  });
  it("drops what it cannot trust: bad amounts, bad dates, unknown tools, broken JSON", () => {
    expect(readAction("credit_given", { party: "Ramesh", amount: -5, when: "kal" })).toEqual({ tool: "credit_given", party: "Ramesh", amount: null, items: [], when: null });
    expect(readAction("credit_given", { party: "null", amount: "₹1,200" })).toMatchObject({ party: null, amount: 1200 });
    expect(readAction("delete_everything", {})).toBeNull();
    expect(readAction("credit_given", "{not json")).toBeNull();
    expect(readAction("ask_money", { party: "Ramesh" })).toBeNull(); // "about" is required
    expect(readReply({ choices: [{ message: { content: "Sure!" } }] })).toBeNull();
    expect(readReply({})).toBeNull();
  });
  it("keeps several actions in order, at most four, and drops 'nothing' next to a real one", () => {
    const a = readReply(reply(call("credit_given", { party: "Ramesh", amount: 500 }), call("nothing_to_do", { why: "unclear" }), call("money_received", { party: "Suresh", amount: 200 })));
    expect(a?.map((x) => x.tool)).toEqual(["credit_given", "money_received"]);
    const many = readReply(reply(...Array.from({ length: 6 }, () => call("i_paid", { party: "x", amount: 1 }))));
    expect(many).toHaveLength(4);
  });
  it("accepts a tool call written as JSON text", () => {
    const a = readReply({ choices: [{ message: { content: '```json\n{"name":"i_owe","arguments":{"party":"Kirana wala","amount":300}}\n```' } }] });
    expect(a).toEqual([{ tool: "i_owe", party: "Kirana wala", amount: 300, reason: "", when: null }]);
  });
  it("every tool has a name, a description and an object schema", () => {
    expect(new Set(TOOL_NAMES).size).toBe(AGENT_TOOLS.length);
    for (const t of AGENT_TOOLS) {
      expect(t.function.description.length).toBeGreaterThan(20);
      expect(t.function.parameters.type).toBe("object");
      for (const r of t.function.parameters.required) expect(Object.keys(t.function.parameters.properties)).toContain(r);
    }
  });
});

describe("agent: where each action goes", () => {
  const steps = (name: string, args: object, text = "") => planSteps(readReply(reply(call(name, args)))!, text, S);

  it("someone took money on credit -> the credit book, owed to her", () => {
    expect(steps("credit_given", { party: "ramesh", amount: 500 })).toEqual([{ kind: "credit", name: "Ramesh", charged: 500, received: null, date: "2026-12-09", items: [], credit: true }]);
    expect(steps("credit_given", { party: "vijay bhai", amount: 1200 })[0]).toMatchObject({ kind: "credit", name: "Vijay bhai", charged: 1200 });
  });
  it("items: what was taken goes with the credit, the total is hers; prices are summed only when every item has one", () => {
    const st = steps("credit_given", { party: "Rushikesh", amount: 70, items: [{ name: "bun maska", qty: 2 }, { name: "chai", qty: 1 }] }, "Rushikesh ne do bun maska aur ek chai li, total sattar")[0];
    expect(st).toMatchObject({ kind: "credit", name: "Rushikesh", charged: 70, credit: true, items: [{ name: "Bun maska", qty: 2, price: null }, { name: "Chai", qty: 1, price: null }] });
    expect(st).not.toHaveProperty("mismatch");
    // no total said, a price on every line: the app adds them up (the model never does sums)
    expect(steps("credit_given", { party: "Ramesh", items: [{ name: "chawal", qty: 2, unit: "kilo", price: 80 }, { name: "tel", price: 150 }] })[0]).toMatchObject({ charged: 230 });
    // her total differs from the prices: hers is kept, the difference is noted for the read-back
    expect(steps("credit_given", { party: "Ramesh", amount: 200, items: [{ name: "chawal", price: 80 }, { name: "tel", price: 150 }] })[0]).toMatchObject({ charged: 200, mismatch: 230 });
    // items with no total and not every price: the amount stays unknown, so the app asks for the total
    expect(steps("credit_given", { party: "Ramesh", items: [{ name: "chai", qty: 1 }] })[0]).toMatchObject({ charged: null });
  });
  it("items on a job or a cash sale, and on her own spending", () => {
    expect(steps("job_done", { party: "Rushikesh", price: 70, received: 70, items: [{ name: "bun maska", qty: 2 }, { name: "chai", qty: 1 }] })[0]).toMatchObject({ kind: "credit", charged: 70, received: 70, credit: false, items: [{ name: "Bun maska" }, { name: "Chai" }] });
    expect(steps("i_paid", { party: "ration", items: [{ name: "doodh", price: 40 }, { name: "sabzi", price: 60 }] })[0]).toMatchObject({ kind: "ledger", money: "payment_out", amount: 100, items: [{ name: "Doodh", price: 40 }, { name: "Sabzi", price: 60 }] });
  });
  it("money received: an advance or salary from a workplace, rent from a tenant, a payment from a customer", () => {
    expect(steps("money_received", { party: "Sharma ji", amount: 500, what: "advance" })[0]).toMatchObject({ kind: "entry", householdId: "h-sharma", type: "advance", amount: 500 });
    expect(steps("money_received", { party: "Sharma", amount: 3000, what: "salary" })[0]).toMatchObject({ kind: "salary", householdId: "h-sharma", amount: 3000 });
    expect(steps("money_received", { party: "Mehta ji", amount: 6000, what: "rent_or_fee" })[0]).toMatchObject({ kind: "salary", householdId: "h-mehta" });
    expect(steps("money_received", { party: "Ramesh", amount: 200, what: "payment" })[0]).toMatchObject({ kind: "credit", name: "Ramesh", charged: null, received: 200 });
  });
  it("she owes / she paid -> the ledger, with the saved person when there is one", () => {
    expect(steps("i_owe", { party: "Kirana wala", amount: 300 })[0]).toMatchObject({ kind: "ledger", money: "obligation", partyId: "h-kirana", amount: 300 });
    expect(steps("i_paid", { party: "doctor", amount: 250, reason: "medicine" })[0]).toMatchObject({ kind: "ledger", money: "payment_out", partyId: null, partyName: "Doctor", label: "medicine" });
  });
  it("a job at a house she works for is extra work; for a customer it is a job", () => {
    expect(steps("job_done", { party: "Sharma ji", price: 300 })[0]).toMatchObject({ kind: "entry", type: "extra", amount: 300 });
    expect(steps("job_done", { party: "Splendor", price: 800, received: 500 })[0]).toMatchObject({ kind: "credit", name: "Splendor", charged: 800, received: 500, credit: false });
  });
  it("work and leave use her own date words before the model's", () => {
    expect(steps("work_day", { party: "Sharma ji", leave: true, when: "2026-12-01" }, "kal Sharma ji ke ghar chutti thi")[0]).toMatchObject({ type: "leave", date: "2026-12-08" });
    expect(steps("work_day", { party: "Sharma ji", when: "2026-12-05" }, "Sharma ji ke ghar kaam kiya")[0]).toMatchObject({ type: "work", date: "2026-12-05" });
  });
  it("never a future date or one more than a year back", () => {
    expect(stepDate("2027-01-01", "", S.today)).toBe("2026-12-09");
    expect(stepDate("2024-01-01", "", S.today)).toBe("2026-12-09");
  });
  it("'his / uska' means the person the conversation is about", () => {
    const st = planSteps([{ tool: "ask_money", party: null, about: "they_owe_me", period: null }], "uska kitna baaki?", { ...S, lastParty: "Ramesh" });
    expect(st[0]).toMatchObject({ kind: "ask", customer: "Ramesh" });
  });
  it("a name the model left out is taken from her sentence; 'who owes me' stays about everyone", () => {
    const ask = { tool: "ask_money", party: null, about: "they_owe_me", period: "all_time" } as const;
    expect(planSteps([ask], "Ramesh ka kitna baaki hai?", S)[0]).toMatchObject({ kind: "ask", customer: "Ramesh" });
    expect(planSteps([{ ...ask, about: "summary" }], "Sharma ji ka hisaab batao", S)[0]).toMatchObject({ kind: "ask", partyId: "h-sharma" });
    expect(planSteps([ask], "kisne kitna udhaar liya?", { ...S, lastParty: "Ramesh" })[0]).toMatchObject({ kind: "ask", partyId: null, customer: null });
    expect(planSteps([{ tool: "send_whatsapp", party: null }], "Sharma ji ko WhatsApp bhejo", { ...S, lastParty: null })[0]).toMatchObject({ kind: "whatsapp", partyId: "h-sharma" });
  });
  it("her yes / no to the entry on screen, in any words", () => {
    expect(readAction("yes_save", {})).toEqual({ tool: "yes_save" });
    expect(steps("yes_save", {})).toEqual([{ kind: "confirm" }]);
    expect(steps("no_cancel", {})).toEqual([{ kind: "cancel" }]);
    expect(agentPrompt({ ...S, pending: "credit_given Ramesh ₹500" })).toContain("call yes_save");
  });
  it("adding: a tenant collects, a customer is a person, a house is a workplace", () => {
    expect(steps("add_person", { name: "rohit", kind: "tenant_or_student", monthly: 6000 })[0]).toEqual({ kind: "add", name: "Rohit", role: "employer", collect: true, monthly: 6000 });
    expect(steps("add_person", { name: "Anil", kind: "customer" })[0]).toMatchObject({ role: "person", collect: false });
  });
});

describe("agent: the prompt", () => {
  it("lists her people with what they owe, the day, the screen entry and the conversation", () => {
    const p = agentPrompt({ ...S, pending: "credit_given Ramesh ₹500", history: [{ who: "her", text: "Ramesh ne 500 liye" }], lastParty: "Ramesh" });
    expect(p).toContain("Sharma ji: workplace, pays her ₹3000/month");
    expect(p).toContain("Mehta ji: pays her rent/fee ₹6000/month");
    expect(p).toContain("Kirana wala: person she pays/owes; she owes them ₹200");
    expect(p).toContain("Ramesh: customer, owes her ₹300");
    expect(p).toContain("Today is 2026-12-09");
    expect(p).toContain("credit_given Ramesh ₹500");
    expect(p).toContain("Her: Ramesh ne 500 liye");
    expect(p).toContain("credit book");
  });
});
