import "fake-indexeddb/auto";
import { beforeEach, it, expect } from "vitest";
import { HisaabDB, _useDb, db, saveServiceBatch, exportAll, parseBackup, restoreBackup, resetAll, newHousehold } from "./db";
import { lookup } from "./lookup";
import { parseServices, batchPhrase, isQuestion, type ServiceBatch } from "./services";

const today = new Date(2026, 10, 29);
const raw = "आज तीन गाड़ियाँ ठीक कीं। एक्टिवा के सात सौ, स्प्लेंडर के बारह सौ और रॉयल एनफील्ड के अठारह सौ रुपये मिले।";
const batch = (): ServiceBatch => ({ id: "b", raw, date: "2026-11-29", language: "hi", rows: parseServices(raw)! });
beforeEach(() => _useDb(new HisaabDB(crypto.randomUUID())));
const ask = async (s: string) => (await lookup(s, await db.households.toArray(), today, "hi"))!;
it("keeps all names paired with the common trailing receipt verb", () => {
  const b = batch();
  expect(b.rows.map(r => [r.name, r.received])).toEqual([["एक्टिवा", 700], ["स्प्लेंडर", 1200], ["रॉयल एनफील्ड", 1800]]);
  expect(batchPhrase(b)("hi").speech).toContain("तीन हजार सात सौ");
});
it("asks about ambiguous prices and preserves an unfamiliar name", () => {
  const rows = parseServices("Activa ₹700, Splendor ₹1,200, and Royal Enfield paid ₹1,800")!;
  expect(rows.map(r => r.unspecified)).toEqual([700, 1200, null]);
  expect(rows[2]).toMatchObject({ name: "Royal enfield", received: 1800 });
  expect(parseServices("Wheel alignment charged ₹700 and received ₹500")).toEqual([{ name: "Wheel alignment", charged: 700, received: 500, unspecified: null }]);
});
it("retains unknown payments and explicit zero", async () => {
  const rows = parseServices("Wheel alignment charged ₹700, Tailoring paid ₹0")!;
  await saveServiceBatch({ ...batch(), rows });
  expect((await ask("What did they pay for Wheel alignment?")).phrase("hi").en).toContain("not recorded");
  expect((await ask("What did they pay for Tailoring?")).phrase("hi").en).toContain("₹0");
});
it("keeps compound names distinct and resolves explicit dates", async () => {
  await saveServiceBatch(batch());
  expect((await ask("What did they pay for Activa Deluxe today?")).phrase("hi").en).toContain("No matching");
  expect((await ask("What did they pay for Activa on November 28?")).phrase("hi").en).toContain("No matching");
  expect((await ask("What did they pay for Activa on November 29?")).phrase("hi").en).toContain("₹700");
});
it("keeps all three jobs when recognition omits commas", () => {
  expect(parseServices("एक्टिवा के सात सौ स्प्लेंडर के बारह सौ और रॉयल एनफील्ड के अठारह सौ रुपये मिले")?.map(r => r.received)).toEqual([700, 1200, 1800]);
});
it("asks for a missing job name without losing the money distinction", () => {
  expect(parseServices("I charged ₹700 and received ₹500")).toEqual([{ name: "", charged: 700, received: 500, unspecified: null }]);
});
it("reports the recorded portion of a mixed daily total", async () => {
  const b = batch(); await saveServiceBatch(b);
  await saveServiceBatch({ ...b, id: "price-only", rows: parseServices("Wheel repair charged 600")! });
  const answer = (await ask("What was today's service total?")).phrase("hi").en;
  expect(answer).toContain("₹3,700"); expect(answer).toContain("unrecorded");
});
it("reads receipt, charge and balance independently", async () => {
  await saveServiceBatch({ ...batch(), rows: parseServices("Wheel alignment charged ₹700 and received ₹500")! });
  for (const [word, n] of [["price", 700], ["received", 500], ["outstanding", 200]]) {
    expect((await ask("What is the " + word + " for wheel alignment?")).phrase("hi").en).toContain("₹" + n);
  }
});
it("resolves scripts and reply languages independently; repeats safely and clarifies dates", async () => {
  const b = batch(); await Promise.all([saveServiceBatch(b), saveServiceBatch(b)]);
  expect(await db.services.count()).toBe(3);
  expect((await ask("आज अ‍ॅक्टिव्हाचे किती पैसे मिळाले?")).phrase("hi")).toMatchObject({ speechLang: "mr", speech: expect.stringContaining("सातशे") });
  expect((await ask("What did they pay for the Activa today?")).phrase("hi")).toMatchObject({ speechLang: "en", speech: expect.stringContaining("seven hundred") });
  expect((await ask("What was the service total today?")).phrase("hi").en).toContain("₹3,700");
  await saveServiceBatch({ ...b, id: "earlier", date: "2026-10-20" });
  expect((await ask("What did they pay for Activa?")).choices).toHaveLength(2);
  expect((await ask("What did they pay for Activa in October?")).phrase("hi").en).toContain("₹700");
  expect((await ask("What did they pay for Unknown?")).phrase("hi").en).toContain("No matching");
});
it("specific household lookups are read-only and full payday stays on its original path", async () => {
  const h = newHousehold("Sharma ji", 3000, { aliases: ["sharma", "शर्मा"] }); await db.households.add(h);
  await db.entries.add({ id: "e", household_id: h.id, amount: 300, type: "advance", date: "2026-11-29", tasks: [], confirmed: true, raw_text: "", confidence: 1, created_at: "", language: "hi", source: "typed" });
  for (const q of ["Sharma ji se kitna advance mila?", "शर्मा जींकडून किती उचल मिळाली?"]) expect((await ask(q)).phrase("hi").en).toContain("₹300");
  expect(isQuestion("Sharma ji se ₹300 advance mila")).toBe(false);
  expect(await ask("Sharma ji ka poora hisaab batao")).toBeNull();
  expect(await db.entries.count()).toBe(1);
});
it("rolls back the batch if a later row fails and restores backups idempotently", async () => {
  const b = batch(); await db.services.add({ ...b.rows[0], id: "b/1", raw, date: b.date });
  await expect(saveServiceBatch(b)).rejects.toThrow(); expect(await db.services.count()).toBe(1);
  await resetAll(); await saveServiceBatch(b); const backup = parseBackup(await exportAll());
  expect(backup.ok).toBe(true); if (!backup.ok) throw Error();
  await resetAll(); await restoreBackup(backup.backup); await restoreBackup(backup.backup);
  expect(await db.services.count()).toBe(3); expect(await db.entries.count()).toBe(0);
});
it("answers an English 'still due' question with what is left, as a full sentence in each language", async () => {
  const h = newHousehold("Sharma ji", 3000);
  await db.households.put(h);
  const a = await ask("How much money is still due from Sharma ji?");
  expect(a.phrase("hi").en).toContain("still owes you ₹3,000");
  expect(a.phrase("hi").speechLang).toBe("en"); // asked in English, so spoken in English
  expect(a.phrase("hi").display).toContain("मिलना बाकी है");
  expect(a.phrase("mr").display).toContain("येणे बाकी आहे");
  expect(a.phrase("hi").display).not.toContain(" · ");
});
