import { describe, expect, it } from "vitest";
import { jobItems, spendItems } from "./itemRules";

const today = new Date("2026-12-11T10:00:00");
const names = (items: { name: string }[] | undefined) => items?.map((x) => x.name.toLowerCase());

describe("spendItems: her own spending, item by item", () => {
  it("a shopping list with a price each: ration, total added up", () => {
    const r = spendItems("doodh 40, sabzi 60 aur aata 200 ka kharcha", today);
    expect(r).toMatchObject({ head: "ration", total: 300 });
    expect(names(r?.items)).toEqual(["doodh", "sabzi", "aata"]);
  });
  it("Devanagari, and a total she said", () => {
    expect(spendItems("दूध 40 और सब्जी 60 खरीदा, कुल 100", today)).toMatchObject({ head: "ration", total: 100, mismatch: null });
  });
  it("medicine and travel heads", () => {
    expect(spendItems("dawai 200 aur doctor 300 ka kharcha", today)?.head).toBe("medicine");
    expect(spendItems("auto 50 aur bus 20 kharch kiye", today)?.head).toBe("travel");
  });
  it("needs a spending word and items", () => {
    expect(spendItems("doodh 40, sabzi 60", today)).toBeNull(); // no spending word: not this rule's
    expect(spendItems("aaj 500 kharch hua", today)).toBeNull(); // no items
    expect(spendItems("kitna kharcha hua?", today)).toBeNull(); // a question
  });
});

describe("jobItems: a job with its parts", () => {
  it("plain parts and one amount", () => {
    const r = jobItems("Splendor mein puncture aur oil change, 400", today);
    expect(r).toMatchObject({ name: "Splendor", amount: 400, kind: "unspecified" });
    expect(names(r?.items)).toEqual(["puncture", "oil change"]);
  });
  it("money received", () => {
    expect(jobItems("Activa ki servicing aur brake shoe, 900 mile", today)).toMatchObject({ name: "Activa", amount: 900, kind: "received" });
  });
  it("parts with prices: the sum", () => {
    expect(jobItems("Splendor mein puncture 100 aur oil change 300", today)).toMatchObject({ name: "Splendor", amount: 400 });
  });
  it("one thing and an amount stays an ordinary job", () => {
    expect(jobItems("Splendor ki servicing 800", today)).toBeNull();
  });
});
