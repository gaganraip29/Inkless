import { describe, expect, it } from "vitest";
import { checkAnswer, diaryFacts, numbersIn, savedToday } from "./facts";
import { FIELD_DIARY, FIELD_TODAY } from "./agentEval";

describe("the facts sheet (field case 2026-12-11: Abhishek paid ₹3,000 when ₹2,800 was due)", () => {
  const f = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "अभिषेक ने मुझे एक्स्ट्रा कुछ दिया क्या?" });
  it("finds the person in any script and gives every payment with its date", () => {
    expect(f.focus).toContain("Abhishek");
    expect(f.text).toContain("₹200 on 9 Dec (noted as advance)");
    expect(f.text).toContain("₹3,000 on 11 Dec");
    expect(f.text).toContain("paid ₹4,200 in all");
  });
  it("says he paid ₹200 more, and that ₹2,800 was due before the last payment", () => {
    expect(f.text).toMatch(/paid ₹200 MORE than due/);
    expect(f.text).toContain("Before the latest payment (₹3,000 on 11 Dec), ₹2,800 was still due");
  });
  it("finds the person from Kannada and Tamil too", () => {
    expect(diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "ಅಭಿಷೇಕ್ ಹೆಚ್ಚು ಹಣ ಕೊಟ್ಟಿದ್ದಾರಾ?" }).focus).toEqual(["Abhishek"]);
    expect(diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "அபிஷேக் எவ்வளவு கொடுத்தார்?" }).focus).toEqual(["Abhishek"]);
  });
  it("does not count months before she added someone", () => {
    expect(f.text).toContain("November 2026: nothing written.");
  });
  it("lists what was written today across every book", () => {
    expect(f.text).toMatch(/Today \(11 Dec\): [^\n]*received ₹3,000 rent\/fee from Abhishek/);
    expect(f.text).toMatch(/SHE OWES Rushikesh ₹2,000/);
  });
  it("keeps a one-liner for people the sentence is not about", () => {
    const big = diaryFacts({ ...FIELD_DIARY, households: [...FIELD_DIARY.households, ...["Ravi", "Sunil", "Anil", "Mohan", "Gopal", "Kiran", "Raju"].map((n, i) => ({ ...FIELD_DIARY.households[1], id: `h-x${i}`, display_name: n, aliases: [n.toLowerCase()] }))] }, FIELD_TODAY, { text: "Abhishek ne extra diya kya?" });
    expect(big.text).toMatch(/- Ravi: tenant\/student; pays her rent\/fee ₹5,000 a month\.\n {2}This month \(December 2026\): rent\/fee ₹5,000; nothing paid yet; ₹5,000 still to pay\.\n- Sunil/);
    expect(big.text).toContain("Before the latest payment (₹3,000 on 11 Dec)");
  });
});

describe("checking the model's answer", () => {
  const f = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "Abhishek" });
  it("accepts amounts from the facts and simple differences", () => {
    expect(checkAnswer("हाँ, अभिषेक ने ₹3,000 दिए, बाकी ₹2,800 था, तो ₹200 ज़्यादा।", f).ok).toBe(true);
    expect(checkAnswer("ಹೌದು, ₹೨೦೦ ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದಾರೆ.", f).ok).toBe(true);
  });
  it("rejects an amount that is in no record", () => {
    const r = checkAnswer("Abhishek ne ₹7,350 diye.", f);
    expect(r.ok).toBe(false);
    expect(r.unknown).toEqual([7350]);
  });
  it("reads numbers in every script", () => {
    expect(numbersIn("₹1,20,000 और ३००० और ೨೦೦")).toEqual([120000, 3000, 200]);
  });
});

describe("the same money said again", () => {
  it("finds today's ₹3,000 from Abhishek whichever book she means", () => {
    expect(savedToday(FIELD_DIARY, FIELD_TODAY, { name: "अभिषेक" }, 3000)).toHaveLength(1);
    expect(savedToday(FIELD_DIARY, FIELD_TODAY, { name: "Abhishek" }, 2500)).toHaveLength(0);
  });
});
