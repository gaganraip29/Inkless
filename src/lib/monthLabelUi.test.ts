import { describe, expect, it } from "vitest";
import { monthLabel, monthLabelUi } from "./dates";

describe("month names on screen (blueprint §16 risk 6)", () => {
  it("the Hinglish screen shows Latin month names", () => {
    expect(monthLabelUi("2026-12", "hi")).toBe("December 2026");
  });
  it("spoken Hindi and Hindi messages keep Devanagari", () => {
    expect(monthLabel("2026-12", "hi")).toBe("दिसंबर 2026");
  });
  it("Marathi and English screens are unchanged", () => {
    expect(monthLabelUi("2026-12", "mr")).toBe(monthLabel("2026-12", "mr"));
    expect(monthLabelUi("2026-12", "en")).toBe("December 2026");
  });
});
