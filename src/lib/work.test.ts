// Kinds of work: categories, which screens each one gets, the credit book, and the fee reminder.
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { CATEGORIES, categoriesOf, categoryOf, creditByCustomer, enginesOf, partyWords, primaryOf } from "./categories";
import type { Household } from "./types";
import type { ServiceJob } from "./services";
import { enginesInOrder, isSpendParty, partyFor, splitParties } from "../v4/Work";
import { feeReminder } from "../v4/HousePage";

const house = (id: string, extra: Partial<Household> = {}): Household => ({
  id, display_name: id, aliases: [], monthly_pay: 3000, agreed_tasks: [], allowed_leave_days: 2, working_days_per_month: 30,
  deduct_leave: false, employer_language: "en", created_at: "2026-12-01T00:00:00Z", ...extra,
});
const job = (name: string, date: string, charged: number | null, received: number | null): ServiceJob =>
  ({ id: `${name}-${date}-${charged}-${received}`, date, raw: "", name, charged, received, unspecified: null });

describe("categories", () => {
  it("has five kinds of work, each once (the team's 16 merged by how the money works)", () => {
    expect(CATEGORIES.map((c) => c.id)).toEqual(["fees", "house_help", "repairs", "shop", "personal_expenses"]);
    // Older profiles keep working: their kind is read through the merge.
    for (const [old, now] of [["pg_rent", "fees"], ["gym", "fees"], ["tuition", "fees"], ["hobby_class", "fees"], ["school_van", "fees"],
      ["household_worker", "house_help"], ["garage", "repairs"], ["electrician_plumber", "repairs"], ["mechanic_worker", "house_help"],
      ["kirana", "shop"], ["small_business", "shop"]] as const) {
      expect(categoryOf(old as never).id).toBe(now);
    }
  });
  it("maps every kind to one of the five layouts", () => {
    for (const c of CATEGORIES) expect(["salary", "fees", "jobs", "credit", "spend"]).toContain(c.engine);
  });
  it("reads an older install (no categories) as house help", () => {
    expect(categoriesOf(null)).toEqual(["house_help"]);
    expect(categoriesOf({ categories: ["nonsense" as never] })).toEqual(["house_help"]);
    expect(primaryOf({ categories: [] }).id).toBe("house_help");
  });
  it("names people after the first kind picked", () => {
    expect(partyWords({ categories: ["pg_rent", "house_help"] }).many.en).toBe("People");
    expect(partyWords({ categories: ["kirana"] }).many.en).toBe("Customers");
  });
  it("lists each layout once, in the order picked", () => {
    const w = { categories: ["tuition", "kirana", "gym", "personal_expenses"] as never };
    expect(enginesInOrder(w)).toEqual(["fees", "credit", "spend"]);
    expect([...enginesOf(w)].sort()).toEqual(["credit", "fees", "spend"]);
    expect(partyFor(w, "fees")).toBe("payer");
    expect(partyFor(w, "credit")).toBe("customer");
    expect(partyFor(w, "salary")).toBe("house"); // not picked: a sensible default
  });
});

describe("splitParties: houses vs. people who pay a fee", () => {
  const a = house("a"), b = house("b", { collect: true }), shop = house("shop", { role: "person" });

  it("with only salary work, every household is a house", () => {
    expect(splitParties([a, b, shop], ["salary"])).toEqual({ salary: [a, b], fees: [] });
  });
  it("with only fee work, every household is a fee payer (older records have no mark)", () => {
    expect(splitParties([a, b, shop], ["fees"])).toEqual({ salary: [], fees: [a, b] });
  });
  it("with both, the collect mark decides", () => {
    expect(splitParties([a, b], ["salary", "fees"])).toEqual({ salary: [a], fees: [b] });
  });
  it("never hides a household when neither layout is picked", () => {
    expect(splitParties([a, b], ["jobs"])).toEqual({ salary: [a, b], fees: [] });
  });
  it("tells spending heads apart", () => {
    expect(isSpendParty(house("spend-ration", { role: "person" }))).toBe(true);
    expect(isSpendParty(a)).toBe(false);
  });
});

describe("credit book", () => {
  it("nets credit and payments per customer, biggest balance first", () => {
    const book = creditByCustomer([
      job("Ramesh", "2026-12-01", 500, null),
      job("Suresh", "2026-12-02", 200, 200),
      job("Ramesh", "2026-12-05", 300, 100),
      job("Ramesh", "2026-12-07", null, 200),
    ]);
    expect(book.map((c) => [c.name, c.given, c.paid, c.left, c.last])).toEqual([
      ["Ramesh", 800, 300, 500, "2026-12-07"],
      ["Suresh", 200, 200, 0, "2026-12-02"],
    ]);
  });
  it("never shows a negative balance when someone overpays", () => {
    expect(creditByCustomer([job("Asha", "2026-12-01", 100, 150)])[0].left).toBe(0);
  });
});

describe("fee reminder", () => {
  it("states due, received and balance, signed by the sender", () => {
    expect(feeReminder("Rahul", "Meena", "December 2026", 6000, 4000, 2000, "en"))
      .toBe("Namaste Rahul. December 2026: ₹6,000 due, ₹4,000 received. Balance ₹2,000. Please pay when you can.\n— Meena");
  });
  it("has no signature line when her name is empty, and works in every summary language", () => {
    expect(feeReminder("Rahul", " ", "Dec", 100, 0, 100, "en").endsWith("Please pay when you can.")).toBe(true);
    for (const l of ["en", "hi", "mr", "kn", "ta", "te"] as const) {
      const m = feeReminder("Rahul", "", "Dec", 6000, 4000, 2000, l);
      expect(m, l).toContain("Rahul");
      expect(m, l).toContain("₹2,000");
    }
  });
});
