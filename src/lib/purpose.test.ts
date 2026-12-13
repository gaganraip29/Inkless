// Step 6: "already written" means the same person, day, amount AND the same thing it was for.
import { describe, expect, it } from "vitest";
import { savedToday, type Diary } from "./facts";
import { statesNewMoney } from "./decide";
import { purposesOf, samePurpose } from "./purpose";
import { newHousehold, parseBackup } from "./db";

const today = new Date("2026-12-13T10:00:00");
const rohit = newHousehold("Rohit", 6000, { id: "h1", collect: true });
const diary = (said: string): Diary => ({
  households: [rohit], entries: [], jobs: [], ledger: [],
  payments: [{ id: "p1", household_id: "h1", pay_month: "2026-12", date: "2026-12-13", amount: 6000, note: "hisaab barabar", raw_text: said, created_at: today.toISOString() }],
});
const written = (first: string, then: string) => savedToday(diary(first), today, { householdId: "h1" }, 6000, then).length;

describe("what the money was for", () => {
  it.each([
    ["PG rent 6000", "school fees 6000", false],
    ["school fees 6000", "college fees 6000", false],
    ["school fees 6000", "I paid the fees 6000", true],
    ["PG rent 6000", "rent 6000", true],
    ["PG rent 6000", "house rent 6000", false],
    ["ಶಾಲೆ ಫೀಸ್ 6000", "school fees 6000", true],
    ["ಮನೆ ಬಾಡಿಗೆ 6000", "ಶಾಲೆ ಫೀಸ್ 6000", false],
    ["स्कूल फीस 6000", "पीजी किराया 6000", false],
    ["6000 diye", "school fees 6000", true], // nothing said before: as before, treated as the same
  ])("%s then %s: same = %s", (a, b, same) => {
    expect(samePurpose(a, b)).toBe(same);
  });
  it("finds the kinds in a sentence", () => {
    expect(purposesOf("Rohit paid 6000 PG rent").sort()).toEqual(["pg", "rent"]);
  });
});

describe("the already-written check", () => {
  it("lets a different purpose through as new money", () => {
    expect(written("Rohit PG rent 6000", "Rohit school fees 6000")).toBe(0);
    expect(statesNewMoney("Rohit school fees 6000", diary("Rohit PG rent 6000"), today)).toBe(true);
  });
  it("finds the same money said again, but only a remark about it is not new", () => {
    expect(written("Rohit PG rent 6000", "Rohit PG rent 6000")).toBe(1);
    expect(statesNewMoney("Rohit PG rent 6000", diary("Rohit PG rent 6000"), today)).toBe(true); // stated again: new
    expect(statesNewMoney("Rohit ne to 6000 hi diya tha", diary("Rohit PG rent 6000"), today)).toBe(false);
  });
  it("keeps the old answer when no sentence is given", () => {
    expect(savedToday(diary("PG rent"), today, { householdId: "h1" }, 6000)).toHaveLength(1);
  });
});

describe("a payment's sentence", () => {
  it("survives a backup restore", () => {
    const d = diary("Rohit PG rent 6000");
    const r = parseBackup(JSON.stringify({ app: "mera-hisaab", version: 4, households: [], entries: [], services: [], ledger: [], payments: d.payments }));
    expect(r.ok && r.backup.payments[0].raw_text).toBe("Rohit PG rent 6000");
  });
});
