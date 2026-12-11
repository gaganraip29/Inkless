import { describe, expect, it } from "vitest";
import { checkAnswer, diaryFacts, dueNow, numbersIn, savedToday } from "./facts";
import { dueNowAnswer } from "./replies";
import { computePayday } from "./payday";
import { feeReminder } from "../v4/HousePage";
import { FIELD_DIARY, FIELD_TODAY } from "./agentEval";

describe("the facts sheet (field case 2026-12-11: Abhishek paid ₹3,000 when ₹2,800 was due)", () => {
  const f = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "अभिषेक ने मुझे एक्स्ट्रा कुछ दिया क्या?" });
  it("finds the person in any script and gives every payment with its date", () => {
    expect(f.focus).toContain("Abhishek");
    expect(f.text).toContain("₹200 on 9 Dec (noted as advance)");
    expect(f.text).toContain("₹3,000 on 11 Dec");
    expect(f.text).toContain("paid ₹4,200 in all");
  });
  it("says he paid ₹200 more, and lists what is due now (no old balances)", () => {
    expect(f.text).toMatch(/paid ₹200 MORE than due/);
    expect(f.text).not.toContain("Before the latest payment"); // an old balance is history, never "due now"
    expect(f.text).toContain("DUE NOW");
    expect(f.text).toContain("Abhishek: nothing due this month (₹200 extra paid)");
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
    expect(big.text).toContain("₹500 on 11 Dec, ₹500 on 11 Dec, ₹3,000 on 11 Dec");
  });
});

describe("checking the model's answer", () => {
  const f = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "Abhishek" });
  it("accepts amounts from the facts and simple differences", () => {
    expect(checkAnswer("हाँ, अभिषेक ने ₹3,000 दिए, बाकी ₹2,800 था, तो ₹200 ज़्यादा।", f, "पर अभिषेक का तो 2800 ही बाकी था").ok).toBe(true);
    expect(checkAnswer("हाँ, अभिषेक ने ₹3,000 दिए, बाकी ₹2,800 था, तो ₹200 ज़्यादा।", f).ok).toBe(false); // 2,800 only if she said it
    expect(checkAnswer("ಹೌದು, ₹೨೦೦ ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದಾರೆ.", f).ok).toBe(true);
  });
  it("rejects an amount that is in no record", () => {
    const r = checkAnswer("Abhishek ne ₹7,350 diye.", f);
    expect(r.ok).toBe(false);
    expect(r.unknown).toEqual([7350]);
  });
  it("rejects an old balance said as a person's due (field case 2026-12-11, 8:15 pm)", () => {
    const r = checkAnswer("Abhi aapko lene baaki hain: Abhishek se ₹2,800, Rushikesh se ₹5,000.", f);
    expect(r.ok).toBe(false);
    expect(r.unknown).toEqual([2800]);
    expect(checkAnswer("अभिषेक से ₹2,800 बाकी है।", f).ok).toBe(false);
    expect(checkAnswer("அபிஷேக் ₹2,800 தர வேண்டும்.", f).ok).toBe(false); // Tamil spelling, fuzzy match
    expect(checkAnswer("Abhishek ne ₹200 zyada diye; ab kuch baaki nahi. Rushikesh se ₹5,000 baaki.", f).ok).toBe(true);
    // recorded live answer, 2026-12-11: right until the last sentence, a due the model worked out itself
    const live = checkAnswer("Abhishek's rent for December is ₹4,000. He paid a total of ₹4,200 — ₹200 on 9 Dec as advance, and ₹500, ₹500, and ₹3,000 on 11 Dec. That's ₹200 extra. He still owes ₹2,800.", f);
    expect(live.unknown).toEqual([2800]);
  });
  it("lets her own number through, and a total of two named people", () => {
    expect(checkAnswer("Haan, Abhishek ka ₹2,800 baaki tha, unhone ₹3,000 diye, to ₹200 zyada.", f, "par Abhishek ka to 2800 hi baaki tha").ok).toBe(true);
    expect(checkAnswer("Abhishek aur Rushikesh se kul ₹9,200.", f).ok).toBe(true); // 4,200 got + 5,000 due
  });
  it("does not let a due be worked out silently", () => {
    expect(checkAnswer("Kul ₹2,800 baaki hai.", { numbers: [3000, 200] }).ok).toBe(false); // 3000 - 200, parts not shown
    expect(checkAnswer("₹3,000 mile, ₹200 zyada, to ₹2,800 banta tha.", { numbers: [3000, 200] }).ok).toBe(true);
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

describe("one due-now list behind every answer (field diary, 11 Dec)", () => {
  const due = dueNow(FIELD_DIARY, FIELD_TODAY);
  const ab = due.items.find((x) => x.name === "Abhishek")!;
  it("Abhishek: ₹4,000 rent, ₹4,200 came in (₹200 advance + ₹500 + ₹500 + ₹3,000): nothing due, ₹200 extra", () => {
    expect(ab).toMatchObject({ agreed: 4000, got: 4200, left: 0, extra: 200, together: 0 });
  });
  it("the facts sheet, the app's own answer and the WhatsApp message say the same numbers", () => {
    const f = diaryFacts(FIELD_DIARY, FIELD_TODAY, { text: "kisko kitna dena baaki hai?" });
    expect(f.text).toContain(`Total still to come to her: ₹${due.total.toLocaleString("en-IN")}`);
    const said = dueNowAnswer(due.items, due.total, "hi")("hi").display;
    expect(said).toContain("Abhishek ne ₹200 zyada diye");
    expect(said).not.toContain("2,800");
    const h = FIELD_DIARY.households.find((x) => x.display_name === "Abhishek")!;
    const p = computePayday(h, FIELD_DIARY.entries.filter((e) => e.household_id === h.id), "2026-12", FIELD_DIARY.payments.filter((x) => x.household_id === h.id));
    expect([p.agreed, p.got, p.balance]).toEqual([ab.agreed, ab.got, -ab.extra]);
    const wa = feeReminder("Abhishek", "", "December 2026", p.agreed, p.got, p.balance, "hi");
    expect(wa).toContain("₹4,000 dena tha, ₹4,200 mila");
    expect(wa).toContain("₹200 zyada");
    expect(wa).not.toContain("Kripya jaldi");
  });
});
