import { describe, expect, it } from "vitest";
import { addRequest, addStep, describeStep, monthlyRequest, oweDirection, personIn, agentPrompt, planSteps, readAction, readReply, stepDate, AGENT_TOOLS, TOOL_NAMES } from "./agent";
import { sameName } from "./services";
import { resolve } from "./assistant";
import { creditRule } from "./creditRules";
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
    expect(p).toContain("Mehta ji: tenant/student, pays her rent/fee ₹6000/month");
    expect(p).toContain("Kirana wala: person (customer / someone she deals with); she owes them ₹200");
    expect(p).toContain("Ramesh: customer, owes her ₹300");
    expect(p).toContain("Today is 2026-12-09");
    expect(p).toContain("credit_given Ramesh ₹500");
    expect(p).toContain("Her: Ramesh ne 500 liye");
    expect(p).toContain("credit book");
  });
});

describe("agent: 'make a record for X' and small talk", () => {
  it("reads plain requests to add someone, in Hinglish, Hindi and English", () => {
    const cases: [string, string][] = [
      ["Sharma ji ka record banao", "Sharma ji"],
      ["sharmaji ka record banao", "Sharmaji"],
      ["Ramesh ka khata kholo", "Ramesh"],
      ["Gupta ji ka naya account bana do", "Gupta ji"],
      ["Sunita ko add karo", "Sunita"],
      ["Sunita ko diary mein jodo", "Sunita"],
      ["शर्मा जी का रिकॉर्ड बनाओ", "Sharma ji"],
      ["रमेश का खाता खोलो", "Ramesh"],
      ["make a record for Sharma ji", "Sharma ji"],
      ["add customer Ravi", "Ravi"],
      ["Add Ravi Kumar to my diary.", "Ravi Kumar"],
      ["naya grahak Mohan", "Mohan"],
    ];
    for (const [text, name] of cases) expect(addRequest(text)?.name, text).toBe(name);
    expect(addRequest("शर्मा जी का रिकॉर्ड बनाओ")?.aliases).toContain("शर्मा जी");
  });
  it("words before the request are not part of the name", () => {
    expect(addRequest("haan Sunita ko add karo")?.name).toBe("Sunita");
    expect(addRequest("achha, aur Gupta ji ka khata kholo")?.name).toBe("Gupta ji");
    expect(addRequest("please add Ravi")?.name).toBe("Ravi");
  });
  it("never reads money, questions or other talk as 'add someone'", () => {
    for (const text of ["Ramesh ne 500 udhaar liya", "add 500 to Ramesh", "Sharma ji ka hisaab batao", "Sharma ji ka kitna baaki hai?", "records dikhao", "mera record banao", "uska khata kholo", "add karo", "Ramesh ka record dikhao",
      "add expense", "add a payment", "add kharcha", "udhaar ka record banao", "ji ka record banao", "add new entry"]) {
      expect(addRequest(text), text).toBeNull();
    }
  });
  it("adds the person when the model read 'record banao' as a lookup or a page, unless they are already in the diary", () => {
    const asLookup = planSteps([{ tool: "ask_money", party: "Sharma ji", about: "summary", period: null }], "Naresh ji ka record banao", S);
    expect(asLookup).toHaveLength(1);
    expect(asLookup[0]).toMatchObject({ kind: "add", name: "Naresh ji" });
    const asNothing = planSteps([{ tool: "nothing_to_do", why: "unclear" }], "Naresh ji ka record banao", S);
    expect(asNothing[0]).toMatchObject({ kind: "add", name: "Naresh ji" });
    const known = S.households.find((h) => !h.demo)!.display_name;
    expect(planSteps([{ tool: "open_page", page: "person", party: known }], `${known} ka record banao`, S)[0].kind).toBe("open");
  });
  it("a new person's kind follows what she does, unless she said it", () => {
    expect(addStep("Ravi", null, null, new Set(["credit"]))).toMatchObject({ role: "person", collect: false });
    expect(addStep("Rohit", null, null, new Set(["fees"]))).toMatchObject({ role: "employer", collect: true });
    expect(addStep("Mehta ji", "workplace", 4000, new Set(["credit"]))).toMatchObject({ role: "employer", collect: false, monthly: 4000 });
  });
  it("greetings and 'what can you do' are actions the app answers", () => {
    expect(readAction("nothing_to_do", { why: "greeting" })).toEqual({ tool: "nothing_to_do", why: "greeting" });
    expect(readAction("nothing_to_do", { why: "help" })).toEqual({ tool: "nothing_to_do", why: "help" });
    expect(planSteps([{ tool: "nothing_to_do", why: "greeting" }], "hi how are you", S)).toEqual([{ kind: "none", why: "greeting" }]);
    expect(agentPrompt(S)).toMatch(/record \/ khata \/ account banao/);
  });
});

describe("agent: who has to pay whom", () => {
  it("the first one named with 'ko' pays", () => {
    expect(oweDirection("Rushikesh ko mujhe 2000 aur dena hai")).toBe("they_owe");
    expect(oweDirection("rushikesh ko muje 2000 aur dena hai")).toBe("they_owe");
    expect(oweDirection("रुशिकेश को मुझे 2000 और देने हैं")).toBe("they_owe");
    expect(oweDirection("Mujhe Rushikesh ko 2000 dena hai")).toBe("i_owe");
    expect(oweDirection("मुझे रमेश को 500 देना है")).toBe("i_owe");
    expect(oweDirection("Ramesh mujhe kal 500 dega")).toBe("they_owe");
    expect(oweDirection("Ramesh se 500 lena hai")).toBe("they_owe");
    expect(oweDirection("Ramesh ko 500 dena hai")).toBeNull(); // no "mujhe": the model decides
    expect(oweDirection("Ramesh ne mujhe 500 diye")).toBeNull();
  });
  it("leaves unclear or already-paid sentences to the model", () => {
    expect(oweDirection("Rushikesh ko 2000 dena hai mujhe")).toBeNull(); // "mujhe" added at the end = she pays
    expect(oweDirection("Rushikesh ko mujhe 2000 dena tha, de diya")).toBeNull(); // already paid
    expect(oweDirection("Ramesh ko mujhe 500 dena hai.")).toBe("they_owe"); // punctuation
  });
  it("never flips a sentence with two money facts", () => {
    const two = planSteps([
      { tool: "i_owe", party: "Ramesh", amount: 500, reason: "", when: null },
      { tool: "credit_given", party: "Suresh", amount: 300, items: [], when: null },
    ], "Mujhe Ramesh ko 500 dena hai aur Suresh ne 300 udhaar liya", S);
    expect(two.map((x) => x.kind)).toEqual(["ledger", "credit"]);
  });
  it("corrects the model when it flips the direction", () => {
    const flipped = planSteps([{ tool: "i_owe", party: "Rushikesh", amount: 2000, reason: "", when: null }], "Rushikesh ko mujhe 2000 aur dena hai", S);
    expect(flipped[0]).toMatchObject({ kind: "credit", name: "Rushikesh", charged: 2000, received: null, credit: true });
    const kept = planSteps([{ tool: "i_owe", party: "Kirana wala", amount: 300, reason: "", when: null }], "Mujhe Kirana wala ko 300 dena hai", S);
    expect(kept[0]).toMatchObject({ kind: "ledger", money: "obligation", amount: 300 });
  });
});

// Field failures on the vivo, 2026-12-11. One test per root cause (see docs/AGENT-DESIGN.md).
describe("field failures 2026-12-11", () => {
  it("one person, whatever the script: Abhishek = अभिषेक = ಅಭಿಷೇಕ್ (no duplicates, one balance)", () => {
    for (const [a, b] of [["Abhishek", "अभिषेक"], ["Abhishek", "ಅಭಿಷೇಕ್"], ["अभिषेक", "ಅಭಿಷೇಕ್"], ["Sharma ji", "शर्मा जी"], ["Rushikesh", "ऋषिकेश"], ["Abhishek", "abhishek ji"]]) {
      expect(sameName(a, b), `${a} = ${b}`).toBe(true);
    }
    for (const [a, b] of [["Sharma", "Sharma aunty"], ["Ramesh", "Rajesh"], ["Ramesh", "Suresh"], ["Abhishek", "Abhinav"]]) {
      expect(sameName(a, b), `${a} != ${b}`).toBe(false);
    }
  });
  it("the model sees one line per person, with their udhaar written in another script", () => {
    const p = agentPrompt(S);
    expect(p).toMatch(/- Abhishek: tenant\/student, pays her rent\/fee ₹4000\/month; owes her ₹5000 udhaar/);
    expect(p).not.toContain("- अभिषेक: customer");
  });
  it("a question about a person finds them in any script", () => {
    for (const party of ["ಅಭಿಷೇಕ್", "अभिषेक", "Abhishek"]) {
      const st = planSteps([{ tool: "ask_money", party, about: "summary", period: null }], `${party} ka kitna hua`, S);
      expect(st[0], party).toMatchObject({ kind: "ask", partyId: "h-abhishek" });
    }
  });
  it("new details for someone already there are kept (tenant, ₹10,000 a month), and shown to the model", () => {
    const st = planSteps([{ tool: "add_person", name: "ಅಭಿಷೇಕ್", kind: "tenant_or_student", monthly: 10000 }], "ಅಭಿಷೇಕ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು", S);
    expect(st[0]).toMatchObject({ kind: "add", monthly: 10000, collect: true, role: "employer" });
    // the entry on screen carries its amount, so "10,000 a month" is new information, not a repeat
    expect(describeStep(st[0])).toBe("add_person ಅಭಿಷೇಕ್ tenant_or_student ₹10000/month");
    expect(describeStep({ kind: "add", name: "ಅಭಿಷೇಕ್", role: "employer", collect: true, monthly: null })).not.toBe(describeStep(st[0]));
  });
  it("'make a record for X' in Marathi, Kannada, Tamil and Telugu, without the model", () => {
    const cases: [string, string][] = [
      ["ನವೀನ್ ಅವರ ಖಾತೆ ಮಾಡಿ", "ನವೀನ್"], ["ನವೀನ್ ಅವರದು ಹೊಸ ರೆಕಾರ್ಡ್ ಮಾಡಿ", "ನವೀನ್"], ["ನವೀನ್ ಅವರನ್ನು ಸೇರಿಸಿ", "ನವೀನ್"],
      ["सुनीता यांचे खाते उघडा", "सुनीता"], ["सुनीताला जोडा", "सुनीता"],
      ["நவீன் கணக்கு தொடங்கு", "நவீன்"], ["నవీన్ గారి ఖాతా తెరువు", "నవీన్"],
      ["नवीन का एक रिकॉर्ड बनाओ", "नवीन"],
    ];
    for (const [text, native] of cases) {
      const r = addRequest(text);
      expect(r, text).not.toBeNull();
      expect(r!.aliases, text).toContain(native); // the spoken spelling is kept, the name is in Latin letters
      expect(r!.name, text).toMatch(/^[A-Z][a-z]/);
    }
    expect(addRequest("ಹೊಸ ಖಾತೆ ಮಾಡಿ")).toBeNull();
  });
  it("'X pays 10,000 rent a month' about someone in the diary, in any language, without the model", () => {
    const hh = S.households;
    expect(monthlyRequest("ಅಭಿಷೇಕ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು", hh)).toEqual({ partyName: "Abhishek", monthly: 10000, rent: true });
    expect(monthlyRequest("Abhishek tenant hai, har mahine 10000 kiraya dega", hh)).toEqual({ partyName: "Abhishek", monthly: 10000, rent: true });
    expect(monthlyRequest("Sharma ji ab 3500 mahina denge", hh)).toEqual({ partyName: "Sharma ji", monthly: 3500, rent: false });
    expect(monthlyRequest("Abhishek ne is mahine ka 10000 kiraya diya", hh)).toBeNull(); // a payment, not the amount
    expect(monthlyRequest("Abhishek ne 500 udhaar liya", hh)).toBeNull();
    expect(monthlyRequest("Gopal har mahine 2000 dega", hh)).toBeNull(); // not in the diary: the model's job
    // "this month ... still due" is a balance, not the monthly amount (found by scanning the test sentences)
    expect(monthlyRequest("ಈ ತಿಂಗಳು ಶರ್ಮಾ ಅವರಿಂದ ಇನ್ನೂ 2700 ರೂಪಾಯಿ ಬರಬೇಕು.", hh)).toBeNull();
    expect(monthlyRequest("இந்த மாதம் ஷர்மா அவர்களிடமிருந்து இன்னும் 2700 ரூபாய் வர வேண்டும்.", hh)).toBeNull();
    expect(monthlyRequest("Is mahine Sharma ji se ₹2,700 milna baaki hai.", hh)).toBeNull();
    // someone only in the credit book gets their own record, with the amount (and the spoken spelling)
    expect(monthlyRequest("ನವೀನ್ ಅವರು ತಿಂಗಳಿಗೆ 10,000 ಬಾಡಿಗೆ ಕೊಡಬೇಕು", hh, [{ name: "नवीन" }])).toMatchObject({ partyName: "Navin", monthly: 10000, rent: true, aliases: expect.arrayContaining(["नवीन"]) });
  });
  it("finds the person in a question, with endings stuck on and in any script", () => {
    const cust = [{ name: "नवीन" }];
    expect(personIn("ನವೀನ್ದು ಎಷ್ಟಾಯ್ತು?", [], cust)).toEqual({ customer: "नवीन" });
    expect(personIn("Naveen ka kitna hua?", [], cust)).toEqual({ customer: "नवीन" });
    expect(personIn("ಅಭಿಷೇಕ್ ಅವರಿಗೆ ಎಷ್ಟು ಕೊಡೋಕ್ಕೆ ಬಾಕಿ ಇದೆ?", S.households, [])).toMatchObject({ partyId: "h-abhishek" });
    expect(personIn("aaj kitna kaam hua?", S.households, cust)).toBeNull();
  });
  it("offline, 'X ko mujhe 5000 dena hai' is never her debt, even when X is a house she works for", () => {
    const ctx = { today: S.today, jobNames: [], owedParties: new Set<string>(), advanceParties: new Set<string>() };
    expect(resolve("शर्मा जी को मुझे 5000 देना है", S.households, {}, ctx).kind).not.toBe("record");
    expect(resolve("Mujhe Sharma ji ko 5000 dena hai", S.households, {}, ctx)).toMatchObject({ kind: "record", money: "obligation", amount: 5000 });
    expect(creditRule("शर्मा जी को मुझे 5000 देना है", S.households, [], S.engines, S.today)).toMatchObject({ kind: "credit", name: "Sharma ji", charged: 5000 });
  });
  it("the correction 'nahi, usko mujhe 5000 dena hai' is read as Abhishek owing her", () => {
    expect(oweDirection("नहीं, उसको मुझे 5000 देना है")).toBe("they_owe");
  });
});
