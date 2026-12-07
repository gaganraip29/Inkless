import { describe, expect, it } from "vitest";
import { houseName } from "./HouseSetup";

describe("house names typed at setup", () => {
  it("one word gets ' ji' and a capital", () => {
    expect(houseName("sharma")).toBe("Sharma ji");
    expect(houseName("  mehta  ")).toBe("Mehta ji");
  });
  it("a full name or one with ji is kept", () => {
    expect(houseName("Mehta madam")).toBe("Mehta madam");
    expect(houseName("Sharma ji")).toBe("Sharma ji");
    expect(houseName("शर्मा जी")).toBe("शर्मा जी");
    expect(houseName("Flat 4B Gupta")).toBe("Flat B Gupta");
  });
  it("nothing typed is nothing", () => {
    expect(houseName("  ")).toBe("");
    expect(houseName("123")).toBe("");
  });
});
