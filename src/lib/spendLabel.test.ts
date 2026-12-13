// Step 1: an expense is named with her own words ("college fees"); the seven headings only group the totals.
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { spendHeadFor, spendWhat, spendWhatFrom } from "./categories";
import { db, parseBackup, saveLedgerDraft } from "./db";
import { ledgerReadBack } from "./answers";
import { buildRows, loadAll } from "./records";
import { readAction, planSteps } from "./agent";

const draft = (id: string, label: string, extra: object = {}) => ({
  id, kind: "payment_out" as const, party_id: "spend-school", new_party_name: "School fees", amount: 6000, date: "2026-12-13", label,
  settles: null, raw_text: "x", language: "en" as const, source: "voice" as const, ...extra,
});

describe("what an expense was for", () => {
  it.each([
    ["Paid college fees 6000", "College fees"],
    ["I paid school fees, 6,000.", "School fees"],
    ["I have paid my son's school fees 50,000", "School fees"],
    ["PG rent 6000", "PG rent"],
    ["Paid house rent 6000", "House rent"],
    ["Spent 200 rupees on ration today", "Ration"],
    ["Spent 500 on birthday cake", "Birthday cake"],
    ["college fees ke 6000 diye", "College fees"],
    ["कॉलेज फीस के 6000 दिए", "कॉलेज फीस"],
    ["ಕಾಲೇಜ್ ಫೀಸ್ 6000 ಕಟ್ಟಿದೆ", "ಕಾಲೇಜ್ ಫೀಸ್"],
    ["ಮನೆ ಬಾಡಿಗೆ ಆರು ಸಾವಿರ ಕೊಟ್ಟೆ", "ಮನೆ ಬಾಡಿಗೆ"],
  ])("%s -> %s", (said, want) => {
    expect(spendWhatFrom(said)).toBe(want);
  });
  it("leaves out the person she paid, and gives nothing when nothing says", () => {
    expect(spendWhatFrom("Gave 1000 rent to Ramesh", "Ramesh")).toBe("Rent");
    expect(spendWhatFrom("6000 paid")).toBe("");
  });
  it("still groups it under the same heading for totals", () => {
    expect(spendHeadFor("Paid college fees 6000")).toBe("school");
  });
  it("reads older rows, which only say 'spend', as having no own name", () => {
    expect(spendWhat({ label: "spend" })).toBe("");
    expect(spendWhat({ label: "college fees" })).toBe("college fees");
  });
});

describe("saving and showing it", () => {
  beforeEach(async () => { await db.ledger.clear(); await db.households.clear(); });

  it("keeps her words in the record and shows them in the records list", async () => {
    await saveLedgerDraft(draft("l1", "College fees", { label_en: "College fees" }));
    await saveLedgerDraft(draft("l2", "spend"));
    const names = buildRows(await loadAll()).map((r) => r.partyName).sort();
    expect(names).toEqual(["College fees", "School fees"]);
  });
  it("says her words in the read-back, on every screen", () => {
    const p = ledgerReadBack({ ...draft("l1", "College fees"), party_name: "School fees" }, [], [], new Date("2026-12-13"))("hi");
    expect(p.en).toContain("college fees");
    expect(p.en).not.toContain("school fees");
    expect(p.display).not.toContain("School");
  });
  it("survives a backup restore", async () => {
    const row = await saveLedgerDraft(draft("l1", "ಶಾಲೆ ಫೀಸ್", { label_en: "School fees" }));
    const r = parseBackup(JSON.stringify({ app: "mera-hisaab", version: 4, households: [], entries: [], payments: [], services: [], ledger: [row] }));
    expect(r.ok && r.backup.ledger[0]).toMatchObject({ label: "ಶಾಲೆ ಫೀಸ್", label_en: "School fees" });
  });
});

describe("from the AI", () => {
  it("carries her words and the English for them", () => {
    const a = readAction("i_paid", { party: "college fees", amount: 6000, reason: "college fees", reason_english: "College fees" })!;
    const [step] = planSteps([a], "paid college fees 6000", { today: new Date("2026-12-13"), households: [], customers: [], engines: new Set(["spend"]), lastParty: null });
    expect(step).toMatchObject({ kind: "ledger", label: "college fees", labelEn: "College fees" });
  });
});

describe("hesitation words are not part of the name", () => {
  it("drops them from what she said", () => {
    expect(spendWhatFrom("Today I paid uh 3000 rupees for tuition fees.")).toBe("Tuition fees");
  });
  it("also cleans a row already saved with one", () => {
    expect(spendWhat({ label: "Uh tuition fees" })).toBe("Tuition fees");
  });
});
