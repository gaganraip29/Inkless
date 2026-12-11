// Her answer to a read-back that is not a plain yes. Only a work entry has fields to correct word by word; a
// salary, money to pay, a new house or a credit-book entry has none (reading them stopped the reply on the phone).
import { describe, expect, it } from "vitest";
import { readBackNext } from "./useConversation";

describe("answering a read-back", () => {
  it.each(["salary", "ledger", "household", "services"] as const)("%s: no drops it, anything else asks again", (kind) => {
    expect(readBackNext({ kind }, "no")).toBe("cancel");
    expect(readBackNext({ kind }, null)).toBe("ask_again");
  });
  it("a work entry can be corrected", () => {
    const draft = { household_id: "h1", household_guess: null, date: "2026-12-11", type: "work", tasks: [], amount: null, raw_text: "", confidence: 1 };
    expect(readBackNext({ kind: "entry", draft } as never, null)).toBe("correct");
    expect(readBackNext({ kind: "entry", draft } as never, "no")).toBe("correct");
  });
});
