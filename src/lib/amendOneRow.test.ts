import { describe, expect, it } from "vitest";
import { amendOneRow, moneyKind, type ServiceBatch } from "./services";
import { parseAmountAnswer } from "./parser";

const credit = (row: Partial<ServiceBatch["rows"][0]>): ServiceBatch => ({
  id: "b1", date: "2026-12-11", raw: "", language: "hi", credit: true,
  rows: [{ name: "Suresh", charged: 40, received: null, unspecified: null, items: [{ name: "Chai", qty: 2, price: null }], ...row }],
});
const say = (b: ServiceBatch, text: string) => amendOneRow(b, parseAmountAnswer(text), moneyKind(text), text.trim().split(/\s+/).length);

describe("one entry on screen, corrected by amount (Screen 09)", () => {
  it("'nahi, 50' changes the udhaar from 40 to 50 and keeps the items", () => {
    const r = say(credit({}), "nahi, 50");
    expect(r?.rows[0]).toMatchObject({ name: "Suresh", charged: 50, received: null, unspecified: null });
    expect(r?.rows[0].items?.[0].name).toBe("Chai");
  });
  it("a payment stays a payment", () => {
    expect(say(credit({ charged: null, received: 70 }), "nahi 100")?.rows[0]).toMatchObject({ charged: null, received: 100 });
  });
  it("'50 mile' moves the amount to what came in", () => {
    expect(say(credit({}), "nahi 50 mile")?.rows[0]).toMatchObject({ received: 50 });
  });
  it("the same amount, a long sentence, or two rows: not this correction", () => {
    expect(say(credit({}), "nahi, 40")).toBeNull();
    expect(say(credit({}), "nahi yaar kal Suresh ne bola tha ki 50 dega")).toBeNull();
    const two = credit({});
    two.rows.push({ name: "Ramesh", charged: 30, received: null, unspecified: null });
    expect(say(two, "nahi, 50")).toBeNull();
  });
  it("item prices that no longer add up are flagged", () => {
    const b = credit({ items: [{ name: "Chai", qty: 2, price: 20 }] });
    expect(say(b, "nahi, 50")?.mismatch).toBe(20); // price is for the whole line
    expect(say(credit({ charged: 30, items: [{ name: "Chai", qty: 2, price: 20 }] }), "nahi, 20")?.mismatch).toBeUndefined();
  });
});
