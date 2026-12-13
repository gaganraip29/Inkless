// Fees & rent: money SHE paid out ("my son's school fees") is filed under her words, never under the last person.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { ownExpense, paidByHer } from "./paidOwn";
import { db, deletePerson, newHousehold, saveLedgerDraft } from "./db";

const SON = "ನನ್ನ ಮಗಂದು ಸ್ಕೂಲ್ ಫೀಸ್ ಪೇ ಮಾಡಿದೆ 50,000 ರೂಪಾಯಿ.";
const PG = newHousehold("ಪಿಜಿ", 6000, { id: "pg", collect: true });
const ROHIT = newHousehold("Rohit", 6000, { id: "rohit", collect: true });

describe("did she pay it herself?", () => {
  it.each([SON, "I paid my son's school fees 50000", "Paid college fees 6000", "ನಾನು ನನ್ನ ಪಿಜಿ ರೆಂಟ್ ಪೇ ಮಾಡಿದೆ", "मैंने बेटे की स्कूल फीस भरी 5000"])
  ("yes: %s", (s) => expect(paidByHer(s)).toBe(true));
  it.each(["Rohit paid 6000 PG rent", "Rohit paid me 6000", "ರೋಹಿತ್ 6000 ಫೀಸ್ ಕೊಟ್ಟರು", "I got paid 6000", "Priya 2000 fees"])
  ("no: %s", (s) => expect(paidByHer(s)).toBe(false));

  it("names it in her words, even when a person is called 'PG'", () => {
    expect(ownExpense(SON, [PG, ROHIT])).toBe("ಸ್ಕೂಲ್ ಫೀಸ್");
    expect(ownExpense("ನಾನು ನನ್ನ ಪಿಜಿ ರೆಂಟ್ ಪೇ ಮಾಡಿದೆ 6000", [PG])).toBe("ಪಿಜಿ ರೆಂಟ್");
    expect(ownExpense("I paid 500 for a birthday cake", [PG])).toBe("Birthday cake");
  });
  it("leaves money paid to a real person as before", () => {
    expect(ownExpense("I paid Rohit 500", [PG, ROHIT])).toBe("");
    expect(ownExpense("ಅವರಿಗೆ 500 ಕೊಟ್ಟೆ", [PG])).toBe("");
  });
});

describe("delete a person", () => {
  beforeEach(async () => { for (const t of [db.households, db.entries, db.payments, db.ledger]) await t.clear(); });
  it("removes the person and their records, and nobody else's", async () => {
    await db.households.bulkAdd([PG, ROHIT]);
    for (const id of ["pg", "rohit"]) {
      await db.payments.add({ id: `p-${id}`, household_id: id, pay_month: "2026-12", date: "2026-12-13", amount: 6000, note: "", created_at: "2026-12-13T00:00:00Z" });
      await saveLedgerDraft({ id: `l-${id}`, kind: "payment_out", party_id: id, new_party_name: null, amount: 100, date: "2026-12-13", label: "", settles: null, raw_text: "x", language: "en", source: "voice" });
    }
    await deletePerson("pg");
    expect((await db.households.toArray()).map((h) => h.id)).toEqual(["rohit"]);
    expect((await db.payments.toArray()).map((p) => p.id)).toEqual(["p-rohit"]);
    expect((await db.ledger.toArray()).map((l) => l.id)).toEqual(["l-rohit"]);
  });
});
