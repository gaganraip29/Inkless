// A shop sells the same amount again and again: each statement is its own entry, and a bill is not a payment.
import { describe, expect, it } from "vitest";
import { billRule, creditRule } from "./creditRules";
import { statesNewMoney } from "./decide";
import type { Diary } from "./facts";

const today = new Date("2026-12-13T10:00:00");
const read = (s: string) => {
  const st = creditRule(s, [], [{ name: "सुरेश" }], new Set(["credit"]), today) ?? billRule(s, [], [{ name: "सुरेश" }], today);
  return st && [st.name, st.charged, st.received];
};

describe("what was said about Suresh", () => {
  it.each(["सुरेश ने 200 रुपये उधार लिया।", "सुरेश ने 200 रुपये का उधार लिया है।", "सुरेश का 200 रुपये हो गया। जी।", "Suresh ka 200 rupaye ho gaya", "Suresh ne 200 udhaar liya"])
  ("he owes it: %s", (s) => expect(read(s)).toEqual(["सुरेश", 200, null]));
  it.each(["सुरेश ने 200 रुपये दिए", "Suresh paid 200"])("he paid: %s", (s) => expect(read(s)).toEqual(["सुरेश", null, 200]));
  it.each(["सुरेश का कितना हो गया?", "सुरेश का 200 रुपये जमा हो गया"])("not a new bill: %s", (s) => expect(billRule(s, [], [{ name: "सुरेश" }], today)).toBeNull());
});

describe("the same amount again", () => {
  const diary: Diary = { households: [], entries: [], payments: [], ledger: [],
    jobs: [{ id: "j", date: "2026-12-13", raw: "Suresh took 200", name: "Suresh", charged: 200, received: null, unspecified: null }] };
  it("is new money when she states it again", () => expect(statesNewMoney("Suresh took 200", diary, today)).toBe(true));
  it("is not, when she is only remarking on it", () => expect(statesNewMoney("Suresh ne to 200 hi liya tha", diary, today)).toBe(false));
});
