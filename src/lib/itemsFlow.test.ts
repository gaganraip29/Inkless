// Phase 1 end to end below the screen: read-back wording, saving, backup and the tables (and so WhatsApp).
import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { _useDb, db, exportAll, HisaabDB, parseBackup, saveLedgerDraft, saveServiceBatch } from "./db";
import { batchPhrase, type ServiceBatch } from "./services";
import { ledgerReadBack } from "./answers";
import { jobsTable, whatsappText } from "./present";
import { creditByCustomer } from "./categories";
import type { LineItem } from "./items";

const ITEMS: LineItem[] = [{ name: "Bun maska", qty: 2, price: null }, { name: "Chai", qty: 1, price: null }];
const batch = (over: Partial<ServiceBatch> = {}, row: Partial<ServiceBatch["rows"][0]> = {}): ServiceBatch => ({
  id: "job-1", date: "2026-12-11", raw: "Rushikesh ne do bun maska aur ek chai li, total sattar rupaye", language: "hi", credit: true,
  rows: [{ name: "Rushikesh", charged: 70, received: null, unspecified: null, items: ITEMS, ...row }], ...over,
});
let n = 0;
beforeEach(() => { _useDb(new HisaabDB(`items-flow-${n++}`)); });

describe("read-back says what was taken", () => {
  it("credit with items, screen and speech, in each language", () => {
    const p = batchPhrase(batch());
    expect(p("hi").display).toBe("Rushikesh ne 2 Bun maska aur 1 Chai liye, ₹70 udhaar — likh doon?");
    expect(p("hi").speech).toMatch(/^Rushikesh ने दो Bun maska और एक Chai लिए, सत्तर रुपये उधार, लिख दूँ\?$/);
    expect(p("hi").en).toBe("Rushikesh took 2 Bun maska and 1 Chai on credit, ₹70 — shall I save it?");
    expect(batchPhrase(batch({ language: "kn" }))("kn").display).toContain("2 Bun maska ಮತ್ತು 1 Chai ಸಾಲ");
  });
  it("items without a total: asks for the total", () => {
    expect(batchPhrase(batch({ ask: "charged" }, { charged: null }))("hi").display).toBe("Total kitna hua?");
    expect(batchPhrase(batch({ ask: "charged", language: "mr" }, { charged: null }))("mr").display).toBe("एकूण किती झाले?");
  });
  it("a job with priced parts and no word for price or paid: the sum is shown and it asks which, not the total", () => {
    const parts: LineItem[] = [{ name: "Oil change", qty: null, price: 300 }, { name: "Brake shoe", qty: null, price: 450 }];
    const s = batchPhrase(batch({ credit: undefined }, { name: "Activa", charged: null, unspecified: 750, items: parts }))("hi").display;
    expect(s).not.toBe("Total kitna hua?");
    expect(s).toContain("750");
    expect(s).toContain("Oil change");
  });
  it("a cash sale, paid in full or in part", () => {
    expect(batchPhrase(batch({ credit: undefined }, { received: 70 }))("hi").en).toBe("Rushikesh bought 2 Bun maska and 1 Chai and paid ₹70 — shall I save it?");
    expect(batchPhrase(batch({ credit: undefined }, { received: 50 }))("hi").en).toBe("Rushikesh bought 2 Bun maska and 1 Chai for ₹70, paid ₹50, ₹20 still to come — shall I save it?");
  });
  it("prices that do not add up to her total are mentioned (her total is kept)", () => {
    const items: LineItem[] = [{ name: "Chawal", qty: 2, unit: "kilo", price: 80 }, { name: "Tel", qty: 1, unit: "litre", price: 150 }];
    expect(batchPhrase(batch({ mismatch: 230 }, { charged: 200, items }))("hi").en).toContain("₹200 (the items add up to ₹230)");
  });
  it("her own spending lists the things bought", () => {
    const fn = ledgerReadBack({ id: "l1", kind: "payment_out", party_id: "spend-ration", party_name: "Ration", amount: 300, date: "2026-12-11", label: "spend", settles: null, raw_text: "", language: "en",
      items: [{ name: "Doodh", qty: null, price: 40 }, { name: "Sabzi", qty: null, price: 60 }, { name: "Aata", qty: null, price: 200 }] }, [], [], new Date("2026-12-11T10:00:00"));
    const s = fn("hi").en;
    expect(s).toContain("₹300 for Doodh ₹40, Sabzi ₹60 and Aata ₹200");
    expect(s).not.toContain("new name"); // a spending head is never "a new name"
  });
});

describe("items are saved, backed up and shown", () => {
  it("a credit entry keeps its items; the balance is the total as before", async () => {
    await saveServiceBatch(batch());
    const [row] = await db.services.toArray();
    expect(row.items).toEqual(ITEMS);
    expect(creditByCustomer([row])[0]).toMatchObject({ name: "Rushikesh", given: 70, left: 70 });
  });
  it("spending: the head is made on first use and the items are saved", async () => {
    const row = await saveLedgerDraft({ id: "l1", kind: "payment_out", party_id: "spend-ration", new_party_name: "Ration", amount: 100, date: "2026-12-11", label: "spend", settles: null, raw_text: "doodh 40 sabzi 60 kharcha", language: "hi", source: "voice",
      items: [{ name: "Doodh", qty: null, price: 40 }, { name: "Sabzi", qty: null, price: 60 }] });
    expect(row.items).toHaveLength(2);
    expect((await db.households.get("spend-ration"))?.display_name).toBe("Ration");
  });
  it("a backup carries the items and a restore keeps them; a broken item list cannot get in", async () => {
    await saveServiceBatch(batch());
    const text = await exportAll();
    const check = parseBackup(text);
    expect(check.ok && check.backup.services[0].items).toEqual(ITEMS);
    const tampered = JSON.parse(text);
    tampered.services[0].items = [{ name: "", qty: -1 }, { name: "Chai", qty: 1e9, price: "lots" }];
    const c2 = parseBackup(JSON.stringify(tampered));
    expect(c2.ok && c2.backup.services[0].items).toEqual([{ name: "Chai", qty: null, price: null }]);
  });
  it("the customer's table (and so the WhatsApp text) says what was taken", async () => {
    await saveServiceBatch(batch());
    const t = jobsTable(await db.services.toArray(), "en", "Rushikesh", { showJob: false });
    expect(t.columns.map((c) => c.key)).toContain("items");
    expect(whatsappText(null, t)).toContain("2 × Bun maska · 1 × Chai");
  });
});
