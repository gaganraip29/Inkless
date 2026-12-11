import { describe, expect, it } from "vitest";
import { statesNewMoney } from "./decide";
import { EVAL_DIARY, EVAL_STATE, FIELD_DIARY, FIELD_TODAY } from "./agentEval";

describe("does she tell new money? (then it is written, never argued with)", () => {
  const t = EVAL_STATE.today;
  it("a statement with a new amount: yes", () => {
    expect(statesNewMoney("Suresh owes me 500", EVAL_DIARY, t)).toBe(true);
    expect(statesNewMoney("रमेश पे 700 बाकी है", EVAL_DIARY, t)).toBe(true);
    expect(statesNewMoney("अभिषेक को मुझे 3000 देना है", EVAL_DIARY, t)).toBe(true);
    expect(statesNewMoney("Ramesh ne 200 lauta diye", EVAL_DIARY, t)).toBe(true);
    expect(statesNewMoney("Ramesh ne 500 liye, likh do", EVAL_DIARY, t)).toBe(true);
    expect(statesNewMoney("dawai pe 250 kharch hua", EVAL_DIARY, t)).toBe(true);
  });
  it("a question, a tag question or no amount: no", () => {
    expect(statesNewMoney("Ramesh ka kitna baaki hai?", EVAL_DIARY, t)).toBe(false);
    expect(statesNewMoney("lekin uska to 2800 hi baaki tha na", FIELD_DIARY, FIELD_TODAY)).toBe(false);
    expect(statesNewMoney("ಅಭಿಷೇಕ್ ಎಷ್ಟು ಕೊಡಬೇಕು", EVAL_DIARY, t)).toBe(false);
    expect(statesNewMoney("Abhishek ne extra diya kya", FIELD_DIARY, FIELD_TODAY)).toBe(false);
  });
  it("the balance the diary already shows (confirming it): no", () => {
    expect(statesNewMoney("Ramesh pe 300 baaki hai", EVAL_DIARY, t)).toBe(false);
    expect(statesNewMoney("अभिषेक को मुझे 5000 देना है", EVAL_DIARY, t)).toBe(false);
    expect(statesNewMoney("Abhishek ka kul 7500 baaki hai", EVAL_DIARY, t)).toBe(false);
  });
  it("money already written today (she is talking about it): no", () => {
    expect(statesNewMoney("पर अभिषेक का तो 2800 ही बाकी था, पर उसने मुझे 3000 दिया।", FIELD_DIARY, FIELD_TODAY)).toBe(false);
  });
});
