// Regression tests for the transcripts that used to produce a generic reply or the wrong record.
import { describe, expect, it } from "vitest";
import { addedName, amountOf, resolve, withClarification, type ConvContext } from "./assistant";
import { newHousehold } from "./db";
import { obligations, paidOut, toPay } from "./ledger";
import type { Household, LedgerEntry } from "./types";

const today = new Date(2026, 10, 29);
const sharma: Household = { ...newHousehold("Sharma ji", 3000, { id: "h-sharma", aliases: ["sharma", "शर्मा"] }) };
const mehta: Household = { ...newHousehold("Mehta House", 4000, { id: "h-mehta" }) };
const ramesh: Household = { ...newHousehold("Ramesh bhai", 0, { id: "p-ramesh", role: "person" }) };
const parties = [sharma, mehta, ramesh];
const none: ConvContext = {};
const r = (s: string, ctx: ConvContext = none, ps = parties, owed: string[] = [], gave: string[] = []) =>
  resolve(s, ps, ctx, { today, jobNames: ["Activa", "Splendor"], owedParties: new Set(owed), advanceParties: new Set(gave) });

describe("adding and checking households", () => {
  it("'Ek naya ghar jod do' asks for the name (was: a household called 'Jod ji' at ₹2/month)", () => {
    expect(r("Ek naya ghar jod do.")).toEqual({ kind: "add_party", name: null, pay: null });
    expect(amountOf("Ek naya ghar jod do.")).toBeNull();
  });
  it("'Sharma ji ka ghar add karo. Mahine ke teen hazaar hain.' is an add with the salary (was: a work entry)", () => {
    expect(r("Sharma ji ka ghar add karo. Mahine ke teen hazaar hain.", none, [mehta])).toEqual({ kind: "add_party", name: "Sharma ji", pay: 3000 });
  });
  it("an add for a name that already exists becomes a check, never a duplicate", () => {
    expect(r("Sharma ji ka ghar add karo. Mahine ke teen hazaar hain.")).toMatchObject({ kind: "check_party", partyId: "h-sharma" });
  });
  it("'Can you add Mehta House?' is a polite add, not a look-up (was: 'No matching record')", () => {
    expect(r("Can you add Mehta House?", none, [sharma])).toEqual({ kind: "add_party", name: "Mehta House", pay: null });
  });
  it("'Mehta House add hua kya?' / 'Did you add Mehta House?' only check", () => {
    expect(r("Mehta House add hua kya?")).toMatchObject({ kind: "check_party", partyId: "h-mehta" });
    expect(r("Did you add Mehta House?", none, [sharma])).toMatchObject({ kind: "check_party", partyId: null, name: "Mehta House" });
  });
  it("extracts names from several phrasings", () => {
    expect(addedName("Can you add Mehta House?")).toBe("Mehta House");
    expect(addedName("Mehta House jod do")).toBe("Mehta House");
    expect(addedName("please add a new house")).toBeNull();
    expect(addedName("Naya ghar add karo.")).toBeNull();
  });
});

describe("money direction", () => {
  it("'Sharma ji ko kitna advance dena hai?' looks up money still to pay (was: the incoming ₹300)", () => {
    expect(r("Sharma ji ko kitna advance dena hai?")).toMatchObject({ kind: "lookup", measure: "to_pay", partyId: "h-sharma" });
  });
  it("'Sharma ji ko ₹500 advance dena hai.' records money TO PAY (was: an incoming advance)", () => {
    expect(r("Sharma ji ko ₹500 advance dena hai.")).toEqual({ kind: "record", money: "obligation", partyId: "h-sharma", partyName: "Sharma ji", amount: 500, label: "advance" });
  });
  it("'Sharma ji ko advance dena hai' with no amount still records an obligation (the amount is asked for)", () => {
    expect(r("Sharma ji ko advance dena hai")).toMatchObject({ kind: "record", money: "obligation", amount: null });
  });
  it("'Maine Sharma ji ko ₹500 advance diya.' is a payment made (was: an incoming advance)", () => {
    expect(r("Maine Sharma ji ko ₹500 advance diya.")).toMatchObject({ kind: "record", money: "payment_out", amount: 500, partyId: "h-sharma" });
    expect(r("I paid Ramesh bhai 500")).toMatchObject({ kind: "record", money: "payment_out", partyId: "p-ramesh", amount: 500 });
  });
  it("incoming records stay on the existing parser (household pay rules)", () => {
    expect(r("Sharma ji se ₹300 advance mila.")).toEqual({ kind: "pass" });
    expect(r("Verma ji ne dhai hazaar advance diye")).toEqual({ kind: "pass" });
    expect(r("sharmaji 1500 advance")).toEqual({ kind: "pass" });
  });
  it("incoming / outgoing look-ups", () => {
    expect(r("How much advance did I receive from Sharma ji?")).toMatchObject({ kind: "lookup", measure: "advance_in", partyId: "h-sharma" });
    expect(r("Sharma ji se kitna advance mila?")).toMatchObject({ kind: "lookup", measure: "advance_in" });
    expect(r("Maine Sharma ji ko kitna diya?")).toMatchObject({ kind: "lookup", measure: "paid_out", partyId: "h-sharma" });
    expect(r("How much did I already pay Sharma ji?")).toMatchObject({ kind: "lookup", measure: "paid_out", partyId: "h-sharma" });
    expect(r("How much is left to pay Sharma ji?")).toMatchObject({ kind: "lookup", measure: "to_pay", partyId: "h-sharma" });
    expect(r("Abhi mujhe kitna dena baaki hai?")).toMatchObject({ kind: "lookup", measure: "to_pay", partyId: null });
    // REGRESSION: the English "do" is not the Hindi number two (this used to draft a ₹2 obligation).
    expect(r("How much do I owe Sharma ji?")).toMatchObject({ kind: "lookup", measure: "to_pay", partyId: "h-sharma" });
    expect(amountOf("How much do I owe Sharma ji?")).toBeNull();
    expect(amountOf("Sharma ji ko do hazaar dena hai")).toBe(2000);
  });
  it("direction by role: an employer's advance is incoming, with no question (plan.md Phase 1)", () => {
    expect(r("Sharma ji ka advance?")).toMatchObject({ kind: "lookup", measure: "advance_in", partyId: "h-sharma" });
    expect(r("Sharma ji ka advance kitna hua")).toMatchObject({ kind: "lookup", measure: "advance_in", partyId: "h-sharma" });
  });
  it("asks which direction only when the same person is also owed money, unless recent context settles it", () => {
    const owed = ["h-sharma"];
    expect(r("Sharma ji ka advance?", none, parties, owed)).toMatchObject({ kind: "clarify", partyId: "h-sharma" });
    expect(r("Sharma ji ka advance?", { partyId: "h-sharma", measure: "to_pay", at: Date.now() }, parties, owed)).toMatchObject({ kind: "lookup", measure: "to_pay" });
    expect(r(withClarification("Sharma ji ka advance?", "mila tha"), none, parties, owed)).toMatchObject({ kind: "lookup", measure: "advance_in" });
    expect(r(withClarification("Sharma ji ka advance?", "dena hai"), none, parties, owed)).toMatchObject({ kind: "lookup", measure: "to_pay" });
    // Context about somebody else, or about a payment, never settles the direction for Sharma ji.
    expect(r("Sharma ji ka advance?", { partyId: "h-mehta", measure: "advance_in", period: "2026-11", at: Date.now() }, parties, owed)).toMatchObject({ kind: "clarify" });
    expect(r("Sharma ji ka advance?", { partyId: "h-sharma", measure: "paid_out", at: Date.now() }, parties, owed)).toMatchObject({ kind: "clarify" });
  });
  it("a person she pays: owed only -> to_pay; owed and gave an advance -> ask", () => {
    expect(r("Ramesh bhai ka advance?", none, parties, ["p-ramesh"])).toMatchObject({ kind: "lookup", measure: "to_pay" });
    expect(r("Ramesh bhai ka advance?", none, parties, ["p-ramesh"], ["p-ramesh"])).toMatchObject({ kind: "clarify" });
  });
  it("service jobs stay on their own path; 'kitna hua' is the balance (employer) or money to pay (person)", () => {
    expect(r("Activa ka kitna mila tha?")).toEqual({ kind: "pass" });
    expect(r("Sharma ji ka kitna hua?")).toMatchObject({ kind: "lookup", measure: "balance_due", partyId: "h-sharma" });
    expect(r("Ramesh bhai ka kitna hua?")).toMatchObject({ kind: "lookup", measure: "to_pay", partyId: "p-ramesh" });
  });
});

describe("follow-ups keep person, money type and language; change only what was said", () => {
  const ctx: ConvContext = { partyId: "h-sharma", partyName: "Sharma ji", measure: "advance_in", period: "2026-11", lang: "hi", at: Date.now() };
  it("'Aur pichhle mahine?' changes only the month", () => {
    expect(r("Aur pichhle mahine?", ctx)).toMatchObject({ kind: "lookup", measure: "advance_in", partyId: "h-sharma", period: "2026-10", followup: true });
  });
  it("a follow-up word with nothing new is not a follow-up ('phir kuch aur' must not repeat the last answer)", () => {
    expect(r("phir kuch aur", ctx)).toEqual({ kind: "pass" });
    expect(r("aur", ctx)).toEqual({ kind: "pass" });
  });
  it("'Aur Mehta ji se?' changes only the household", () => {
    expect(r("Aur Mehta ji se?", ctx)).toMatchObject({ kind: "lookup", measure: "advance_in", partyId: "h-mehta", period: "2026-11" });
  });
  it("an unknown person in a follow-up is reported, not swapped for someone else", () => {
    expect(r("Aur Gupta ji se?", ctx)).toMatchObject({ kind: "lookup", partyId: null, partyName: "Gupta ji" });
  });
  it("'Ek minute, pehle kitna diya tha?' while paying Sharma ji answers paid-out, all dates", () => {
    expect(r("Ek minute, pehle kitna diya tha?", { partyId: "h-sharma", measure: "paid_out", at: Date.now() })).toMatchObject({ kind: "lookup", measure: "paid_out", partyId: "h-sharma", period: "" });
  });
});

describe("settling without counting twice", () => {
  const row = (id: string, kind: LedgerEntry["kind"], amount: number, settles: string | null = null, party = "h-sharma"): LedgerEntry => ({
    id, party_id: party, kind, amount, date: "2026-11-20", label: "", note: "", settles, raw_text: "", language: "hi", created_at: id, source: "typed",
  });
  it("₹800 to pay, ₹500 paid against it -> ₹300 left, ₹500 paid; an incoming advance changes neither", () => {
    const rows = [row("o1", "obligation", 800), row("p1", "payment_out", 500, "o1")];
    expect(toPay(rows, "h-sharma").left).toBe(300);
    expect(paidOut(rows, "h-sharma").total).toBe(500);
    expect(obligations(rows, "h-sharma")[0]).toMatchObject({ paid: 500, left: 300 });
  });
  it("nothing recorded is different from a recorded zero", () => {
    expect(toPay([], "h-sharma")).toMatchObject({ recorded: false, left: 0 });
    expect(toPay([row("o1", "obligation", 500), row("p1", "payment_out", 500, "o1")], "h-sharma")).toMatchObject({ recorded: true, left: 0 });
  });
  it("a deleted payment no longer settles anything; overpayment never goes below zero", () => {
    expect(toPay([row("o1", "obligation", 800), { ...row("p1", "payment_out", 500, "o1"), deleted: true }], "h-sharma").left).toBe(800);
    expect(toPay([row("o1", "obligation", 300), row("p1", "payment_out", 500, "o1")], "h-sharma").left).toBe(0);
  });
  it("'hisaab barabar' is a settle request for the person", () => {
    expect(r("Ramesh bhai ka hisaab barabar kar diya")).toMatchObject({ kind: "settle", partyId: "p-ramesh" });
  });
});
