// The thinking agent (2026-12-11 field failure: "did Abhishek give extra?" got "nothing written today", and her
// explanation was written as a new ₹3,000 udhaar).
import { describe, expect, it } from "vitest";
import { agentPrompt, AGENT_TOOLS, describeStep, planSteps, readAction, readReply } from "./agent";
import { EVAL_STATE, FIELD_DIARY, FIELD_TODAY } from "./agentEval";
import { diaryFacts } from "./facts";
import { alreadyWritten, paymentReadBack, spokenAnswer } from "./replies";

const abhishek = FIELD_DIARY.households[0];

describe("the answer action", () => {
  it("is offered instead of the fixed question tools", () => {
    const names = AGENT_TOOLS.map((t) => t.function.name);
    expect(names).toContain("answer");
    expect(names).not.toContain("ask_money");
    expect(names).not.toContain("ask_day");
  });
  it("reads the model's answer in her language, Hinglish and English", () => {
    const a = readAction("answer", JSON.stringify({ party: "Abhishek", reply: "हाँ, अभिषेक ने ₹200 ज़्यादा दिए।", reply_hinglish: "Haan, Abhishek ne ₹200 zyada diye.", reply_english: "Yes, Abhishek paid ₹200 extra." }));
    expect(a).toEqual({ tool: "answer", party: "Abhishek", reply: "हाँ, अभिषेक ने ₹200 ज़्यादा दिए।", hinglish: "Haan, Abhishek ne ₹200 zyada diye.", english: "Yes, Abhishek paid ₹200 extra." });
    expect(readAction("answer", "{}")).toBeNull();
  });
  it("becomes a step about the person, in any script", () => {
    const acts = readReply({ choices: [{ message: { tool_calls: [{ function: { name: "answer", arguments: { reply: "हाँ, ₹200 ज़्यादा।", reply_english: "Yes, ₹200 extra." } } }] } }] })!;
    const st = planSteps(acts, "अभिषेक ने मुझे एक्स्ट्रा कुछ दिया क्या?", { ...EVAL_STATE, households: FIELD_DIARY.households, customers: [] });
    expect(st[0]).toMatchObject({ kind: "answer", partyId: "h-abhishek", partyName: "Abhishek" });
    expect(describeStep(st[0])).toBe("answer: Yes, ₹200 extra.");
  });
});

describe("the prompt", () => {
  const facts = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "अभिषेक" }).text;
  const p = agentPrompt({ ...EVAL_STATE, households: FIELD_DIARY.households, customers: [], facts, lang: "hi" });
  it("carries her diary's facts and the language to answer in", () => {
    expect(p).toContain("paid ₹200 MORE than due");
    expect(p).toContain("She is speaking Hindi");
    expect(p).not.toContain("People in her diary:"); // the facts replace the short list
  });
  it("says the same amount stated again is new, and a remark about written money is an answer", () => {
    expect(p).toMatch(/The same amount stated again is NEW money/);
    expect(p).toMatch(/2800 hi baaki tha/);
  });
});

describe("a payment set against what was due", () => {
  const who = { h: abhishek, name: "Abhishek" };
  it("more than due: says how much extra", () => {
    const ph = paymentReadBack(who, 3000, 2800, true, "hi")("hi");
    expect(ph.display).toBe("Abhishek se ₹3,000 mile. Baaki sirf ₹2,800 tha, to ₹200 zyada mile — likh doon?");
    expect(ph.speech).toContain("दो सौ रुपये ज़्यादा");
    expect(ph.en).toBe("Abhishek paid ₹3,000. Only ₹2,800 was due, so ₹200 is extra — shall I save it?");
  });
  it("less than due: says what stays due", () => {
    expect(paymentReadBack(who, 2000, 2800, true, "hi")("hi").display).toBe("Abhishek se ₹2,000 mile; is mahine ka ₹800 abhi baaki rahega — likh doon?");
    expect(paymentReadBack(who, 2000, 2800, true, "kn")("kn").display).toContain("₹800");
  });
  it("exactly what was due, and nothing due", () => {
    expect(paymentReadBack(who, 2800, 2800, true, "hi")("hi").display).toBe("Abhishek se ₹2,800 mile — is mahine ka hisaab poora ho gaya. Likh doon?");
    expect(paymentReadBack(who, 500, 0, true, "hi")("hi").en).toBe("Abhishek paid ₹500. This month's rent was already fully paid, so all ₹500 is extra — shall I save it?");
  });
  it("warns when the same money is already written today", () => {
    expect(alreadyWritten("Abhishek", 3000, "hi")("hi").display).toBe("Dhyaan dein: Abhishek ke ₹3,000 aaj pehle hi likhe hue hain.");
  });
});

describe("speaking the model's answer", () => {
  const a = { reply: "हाँ, अभिषेक ने ₹3,000 दिए, बाकी ₹2,800 था, तो ₹200 ज़्यादा मिले।", hinglish: "Haan, Abhishek ne ₹3,000 diye, baaki ₹2,800 tha, to ₹200 zyada mile.", english: "Yes: Abhishek paid ₹3,000 when ₹2,800 was due, so ₹200 extra." };
  it("shows Hinglish on a Hindi screen, English otherwise, and says the amounts as words", () => {
    const f = spokenAnswer(a, "hi");
    expect(f("hi").display).toBe(a.hinglish);
    expect(f("hi").en).toBe(a.english);
    expect(f("kn").display).toBe(a.english); // a screen in another language: the English answer
    expect(f("hi").speech).toContain("तीन हजार रुपये");
    expect(f("hi").speech).not.toContain("₹");
  });
  it("Kannada: shown and spoken in Kannada", () => {
    const k = spokenAnswer({ reply: "ಹೌದು, ಅಭಿಷೇಕ್ ₹೨೦೦ ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದಾರೆ.", hinglish: null, english: "Yes, Abhishek paid ₹200 extra." }, "kn");
    expect(k("kn").display).toBe("ಹೌದು, ಅಭಿಷೇಕ್ ₹೨೦೦ ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದಾರೆ.");
    expect(k("kn").speech).not.toMatch(/₹|೨/);
  });
});
