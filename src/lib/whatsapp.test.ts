import { describe, expect, it } from "vitest";
import { showNumber, waLink, waNumber } from "./whatsapp";

describe("waNumber: a number the way people type it, as WhatsApp wants it", () => {
  it.each([
    ["9876543210", "919876543210"],
    ["98765 43210", "919876543210"],
    ["098765-43210", "919876543210"],
    ["+91 98765 43210", "919876543210"],
    ["+91-98765-43210", "919876543210"],
    ["919876543210", "919876543210"],
    ["0091 98765 43210", "919876543210"],
    ["(+91) 6123 456 789", "916123456789"],
    ["+1 415 555 0123", "14155550123"],
    ["+971 50 123 4567", "971501234567"],
  ])("%s -> %s", (typed, wa) => expect(waNumber(typed)).toBe(wa));

  it.each([["", null], ["12345", null], ["5876543210", null], ["abc", null], ["911234567890", null], [null, null]])(
    "refuses %s", (typed, wa) => expect(waNumber(typed as string | null)).toBe(wa));
});

describe("showing and linking", () => {
  it("shows an Indian number the everyday way", () => {
    expect(showNumber("919876543210")).toBe("+91 98765 43210");
    expect(showNumber("14155550123")).toBe("+14155550123");
  });
  it("builds WhatsApp's click-to-chat link with the message encoded", () => {
    expect(waLink("919876543210", "Namaste Sharma ji. ₹2,000 & more\nbaaki"))
      .toBe("https://wa.me/919876543210?text=Namaste%20Sharma%20ji.%20%E2%82%B92%2C000%20%26%20more%0Abaaki");
  });
});
