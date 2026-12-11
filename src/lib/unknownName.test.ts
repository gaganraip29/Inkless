import { describe, expect, it } from "vitest";
import { parseUtterance } from "./parser";
import { guessName } from "./assistant";
import { answers as R } from "./replies";
import type { Household } from "./types";

const today = new Date(2026, 11, 11);
const ration = { id: "r", display_name: "Ration", role: "person", aliases: [], monthly_pay: 0 } as unknown as Household;
const hi = (fn: ReturnType<typeof R.noEmployers>) => fn("hi").display;
const en = (fn: ReturnType<typeof R.noEmployers>) => fn("hi").en;

describe("salary for someone not in the diary", () => {
  it("is read as a salary total with no house, so the app must ask about the name", () => {
    for (const t of ["Sharma ji ne 5000 tankhwah di", "Mehta ji se salary mili"]) {
      const r = parseUtterance(t, { households: [ration], today });
      expect(r.intent).toBe("total");
      expect(r.household_id ?? null).toBeNull();
    }
  });
  it("picks out the name she said", () => {
    expect(guessName("Sharma ji ne 5000 tankhwah di")).toBe("Sharma ji");
    expect(guessName("Mehta ji se salary mili")).toBe("Mehta ji");
    expect(guessName("tankhwah kitni hui")).toBeNull();
  });
  it("asks about that person, never '. Kul: ₹0.'", () => {
    expect(hi(R.notSavedWork("Sharma ji", "hi"))).toBe("Sharma ji abhi aapki diary mein nahi hain. Kya aap unke ghar kaam karti hain? Jod doon?");
    expect(en(R.notSavedWork("Sharma ji", "en"))).toBe("Sharma ji is not in your diary yet. Do you work at their house? Shall I add them?");
  });
  it("with no house saved at all, says how to add one", () => {
    expect(hi(R.noEmployers("hi"))).toBe("Abhi aapki diary mein koi ghar nahi hai jahan aap kaam karti hain. Jodne ke liye boliye: 'Naya ghar, Sharma ji, 3000 mahina'.");
    for (const l of ["hi", "mr", "kn", "ta", "te"] as const) {
      const p = R.noEmployers(l)(l);
      expect(p.display).not.toMatch(/Kul|₹0/);
      expect(R.notSavedWork("Sharma ji", l)(l).display.length).toBeGreaterThan(10);
    }
  });
});
