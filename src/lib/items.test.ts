import { describe, expect, it } from "vitest";
import { cleanItems, itemsLine, itemsSum, itemsText, readItems } from "./items";

const today = new Date("2026-12-11T10:00:00");
const read = (s: string, names: string[] = []) => readItems(s, names, today);
const brief = (s: string, names: string[] = []) => {
  const r = read(s, names);
  return r && { items: r.items.map((x) => [x.qty, x.unit ?? null, x.name.toLowerCase(), x.price]), total: r.total, mismatch: r.mismatch };
};

describe("readItems: quantity first (a shop counter)", () => {
  it("the user's own sentence, Hinglish with number words", () => {
    expect(brief("Rushikesh ne do bun maska aur ek chai li, aur uska total hua sattar rupaye", ["Rushikesh"])).toEqual({
      items: [[2, null, "bun maska", null], [1, null, "chai", null]], total: 70, mismatch: null,
    });
  });
  it("digits, with the amount at the end and no total word", () => {
    expect(brief("Rushikesh ne 2 bun maska aur 1 chai li, 70 rupaye udhaar", ["Rushikesh"])).toEqual({
      items: [[2, null, "bun maska", null], [1, null, "chai", null]], total: 70, mismatch: null,
    });
  });
  it("a misheard item name is kept as she said it (no price list yet)", () => {
    expect(brief("Rushikesh ne do banmasks aur ek chai li, total sattar rupaye", ["Rushikesh"])?.items.map((x) => x[2])).toEqual(["banmasks", "chai"]);
  });
  it("Devanagari Hindi", () => {
    expect(brief("रुशिकेश ने दो बन मस्का और एक चाय ली, कुल सत्तर रुपये", ["रुशिकेश"])).toEqual({
      items: [[2, null, "बन मस्का", null], [1, null, "चाय", null]], total: 70, mismatch: null,
    });
  });
  it("Marathi, name with a case ending", () => {
    expect(brief("रुशिकेशने दोन बन मस्का आणि एक चहा घेतला, एकूण सत्तर रुपये", ["रुशिकेश"])).toEqual({
      items: [[2, null, "बन मस्का", null], [1, null, "चहा", null]], total: 70, mismatch: null,
    });
  });
  it("Kannada", () => {
    expect(brief("ರುಶಿಕೇಶ್ ಎರಡು ಬನ್ ಮಸ್ಕಾ ಮತ್ತು ಒಂದು ಚಹಾ ತೆಗೆದುಕೊಂಡರು, ಒಟ್ಟು ಎಪ್ಪತ್ತು ರೂಪಾಯಿ", ["ರುಶಿಕೇಶ್"])).toEqual({
      items: [[2, null, "ಬನ್ ಮಸ್ಕಾ", null], [1, null, "ಚಹಾ", null]], total: 70, mismatch: null,
    });
  });
  it("Tamil", () => {
    expect(brief("ருஷிகேஷ் இரண்டு பன் மஸ்கா மற்றும் ஒரு டீ வாங்கினார், மொத்தம் எழுபது ரூபாய்", ["ருஷிகேஷ்"])).toEqual({
      items: [[2, null, "பன் மஸ்கா", null], [1, null, "டீ", null]], total: 70, mismatch: null,
    });
  });
  it("Telugu", () => {
    expect(brief("రుషికేష్ రెండు బన్ మస్కా మరియు ఒక టీ తీసుకున్నాడు, మొత్తం 70 రూపాయలు", ["రుషికేష్"])).toEqual({
      items: [[2, null, "బన్ మస్కా", null], [1, null, "టీ", null]], total: 70, mismatch: null,
    });
  });
  it("English", () => {
    expect(brief("Rushikesh took 2 bun maska and 1 chai, total 70 rupees", ["Rushikesh"])).toEqual({
      items: [[2, null, "bun maska", null], [1, null, "chai", null]], total: 70, mismatch: null,
    });
  });
  it("items but no total: the total stays unknown (the app asks)", () => {
    expect(brief("Rushikesh ne do bun maska aur ek chai li", ["Rushikesh"])).toEqual({
      items: [[2, null, "bun maska", null], [1, null, "chai", null]], total: null, mismatch: null,
    });
  });
  it("units and a price for each line; the sum is the total", () => {
    expect(brief("Ramesh ne 2 kilo chawal 80 rupaye aur 1 litre tel 150 rupaye liya", ["Ramesh"])).toEqual({
      items: [[2, "kilo", "chawal", 80], [1, "litre", "tel", 150]], total: 230, mismatch: null,
    });
  });
  it("half a kilo", () => {
    expect(brief("Ramesh aadha kilo cheeni le gaya, 25 rupaye", ["Ramesh"])?.items).toEqual([[0.5, "kilo", "cheeni", null]]);
  });
  it("a total that differs from the item prices is kept, and the difference is noted", () => {
    expect(brief("Ramesh ne 2 kilo chawal 80 rupaye aur 1 litre tel 150 rupaye liya, total 200", ["Ramesh"])).toMatchObject({ total: 200, mismatch: 230 });
  });
});

describe("readItems: price after the item (a shopping list)", () => {
  it("expenses with a price each", () => {
    expect(brief("doodh 40, sabzi 60 aur aata 200 ka kharcha")).toEqual({
      items: [[null, null, "doodh", 40], [null, null, "sabzi", 60], [null, null, "aata", 200]], total: 300, mismatch: null,
    });
  });
  it("Devanagari list", () => {
    expect(brief("दूध 40 और सब्जी 60")?.total).toBe(100);
  });
  it("a job with its parts", () => {
    expect(brief("Splendor mein puncture 100 aur oil change 300", ["Splendor"])).toEqual({
      items: [[null, null, "puncture", 100], [null, null, "oil change", 300]], total: 400, mismatch: null,
    });
  });
});

describe("readItems: sentences without items stay as they were", () => {
  for (const s of ["Ramesh ne 500 udhaar liya", "Ramesh pe 500 baaki", "Suresh owes me 500", "Sharma ji se 2000 mile", "Ramesh ne 200 lauta diye", "Ramesh ko likh do 500"]) {
    it(s, () => expect(read(s, ["Ramesh", "Suresh", "Sharma"])).toBeNull());
  }
});

describe("cleanItems (what the model sends)", () => {
  it("keeps good rows, drops bad ones, caps numbers", () => {
    expect(cleanItems([{ name: "bun maska", qty: 2 }, { name: "", qty: 1 }, { name: "chai", qty: "1", price: "₹20" }, { name: "x", qty: -3, price: 1e12 }, "junk"])).toEqual([
      { name: "Bun maska", qty: 2, price: null }, { name: "Chai", qty: 1, price: 20 }, { name: "X", qty: null, price: null },
    ]);
    expect(cleanItems(null)).toEqual([]);
  });
});

describe("saying items", () => {
  const items = [{ name: "Bun maska", qty: 2, price: null }, { name: "Chai", qty: 1, price: null }];
  it("screen text in each language", () => {
    expect(itemsText(items, "en")).toBe("2 Bun maska and 1 Chai");
    expect(itemsText(items, "hi")).toBe("2 Bun maska aur 1 Chai");
    expect(itemsText(items, "kn")).toBe("2 Bun maska ಮತ್ತು 1 Chai");
  });
  it("speech says numbers as words", () => {
    expect(itemsText(items, "hi", true)).toMatch(/^दो Bun maska और एक Chai$/);
  });
  it("list line and sum", () => {
    expect(itemsLine([{ name: "Chawal", qty: 2, unit: "kilo", price: 80 }, { name: "Chai", qty: 1, price: null }]).replace(/\u00a0/g, " ")).toBe("2 kilo × Chawal ₹80 · 1 × Chai");
    expect(itemsSum([{ name: "a", qty: null, price: 40 }, { name: "b", qty: null, price: 60 }])).toBe(100);
    expect(itemsSum([{ name: "a", qty: 1, price: null }])).toBeNull();
  });
});
