import "fake-indexeddb/auto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, expect, it, vi } from "vitest";
import { useConversation } from "../useConversation";
import { agentPlan } from "./agent";
import { db, newHousehold } from "./db";
import type { Household } from "./types";
import { iso } from "./dates";
import { finishTrial, trialReply } from "./lab";

// Exercise the hook's recognized-speech entry point with real routing and IndexedDB.
// Substitute the recognizer transcript, model response and speaker at their boundaries.
vi.mock("./agent", async (original) => ({ ...await original<typeof import("./agent")>(), agentPlan: vi.fn() }));
vi.mock("./upgrades", async (original) => ({
  ...await original<typeof import("./upgrades")>(), getKeys: async () => ({ sarvam: "test" }),
}));
vi.mock("./speech", async (original) => ({
  ...await original<typeof import("./speech")>(), stopSpeaking: vi.fn(), speak: async () => ({ result: "muted", started: false, engine: null }),
}));
vi.mock("./lab", async (original) => ({
  ...await original<typeof import("./lab")>(), beginTrial: () => "test", finishTrial: vi.fn(), trialReply: vi.fn(),
}));

function conversation(households: Household[] = []) {
  const navigate = vi.fn(), setMuted = vi.fn();
  let convo!: ReturnType<typeof useConversation>;
  function Harness() {
    convo = useConversation("en", households, "confirmation-test", { navigate, setMuted });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  async function hear(words: string) {
    vi.mocked(finishTrial).mockClear();
    convo.submitVoice(words);
    await vi.waitFor(() => expect(finishTrial).toHaveBeenCalledOnce());
  }
  return { convo, hear, navigate, setMuted };
}

const openCustomers = { tool: "open_page", page: "people", party: null } as const;

beforeEach(async () => {
  vi.clearAllMocks();
  vi.mocked(agentPlan).mockReset().mockResolvedValue({ actions: [openCustomers], ms: 1 });
  await db.services.clear();
  await db.events.clear();
});

it("saves the pending job once and skips a queued page action on 'save it'", async () => {
  const { hear, navigate } = conversation();
  // A matching job forces a full read-back even when the model's money checks pass.
  await db.services.add({ id: "earlier", date: iso(new Date()), raw: "Suresh repair 500",
    name: "Suresh", charged: 500, received: null, unspecified: null });
  vi.mocked(agentPlan).mockResolvedValueOnce({ actions: [
    { tool: "job_done", party: "Suresh", price: 500, received: null, when: null }, openCustomers,
  ], ms: 1 });
  await hear("Suresh repair 500");
  expect(await db.services.count()).toBe(1);
  expect(trialReply).toHaveBeenCalledWith("test", expect.objectContaining({ kind: "question" }));
  vi.mocked(trialReply).mockClear();
  await hear("Save it.");
  expect(await db.services.count()).toBe(2);
  expect(await db.events.count()).toBe(1);
  expect(navigate).not.toHaveBeenCalled();
  expect(agentPlan).toHaveBeenCalledTimes(1);
  expect(trialReply).not.toHaveBeenCalledWith("test", expect.objectContaining({ kind: "question" }));
});

it.each(["yes", "haan", "likh do", "save it"])("consumes a repeated '%s' after saving", async (words) => {
  const { convo, hear, navigate } = conversation();
  convo.editBatch({ id: "draft", date: "2026-12-13", language: "en", raw: "Suresh received 500",
    rows: [{ name: "Suresh", charged: null, received: 500, unspecified: null }] });
  await hear(words);
  expect(await db.services.count()).toBe(1);
  vi.mocked(trialReply).mockClear();
  await hear(words);
  expect(await db.events.count()).toBe(1);
  expect(await db.services.count()).toBe(1);
  expect(trialReply).not.toHaveBeenCalled();
  expect(navigate).not.toHaveBeenCalled();
  expect(agentPlan).not.toHaveBeenCalled();
});

it("opens customers on request when there is no draft", async () => {
  const { hear, navigate } = conversation();
  await hear("open customers");
  expect(navigate).toHaveBeenCalledOnce();
  expect(navigate).toHaveBeenCalledWith("#/people");
  expect(await db.services.count()).toBe(0);
});

/** A job that must be read back (the same money is already there), with another action queued behind it. */
async function pendingJobWith(next: object, hear: (w: string) => Promise<void>) {
  await db.services.add({ id: "earlier", date: iso(new Date()), raw: "Suresh repair 500",
    name: "Suresh", charged: 500, received: null, unspecified: null });
  vi.mocked(agentPlan).mockResolvedValueOnce({ actions: [
    { tool: "job_done", party: "Suresh", price: 500, received: null, when: null }, next as typeof openCustomers,
  ], ms: 1 });
  await hear("Suresh repair 500");
}

it("does not jump pages when she taps Yes, save", async () => {
  const { convo, hear, navigate } = conversation();
  await pendingJobWith(openCustomers, hear);
  await convo.confirmPending();
  expect(await db.services.count()).toBe(2);
  expect(navigate).not.toHaveBeenCalled();
});

it("still does the other thing she asked for, after her spoken yes", async () => {
  const { hear, setMuted } = conversation();
  await pendingJobWith({ tool: "app_task", task: "mute", name: null, lang: null }, hear);
  await hear("save it");
  expect(await db.services.count()).toBe(2);
  expect(setMuted).toHaveBeenCalledWith(true);
});

it.each(["haan haan", "ok ok", "yes yes"])("also consumes '%s' after saving", async (words) => {
  const { convo, hear } = conversation();
  convo.editBatch({ id: "draft", date: "2026-12-13", language: "en", raw: "Suresh received 500",
    rows: [{ name: "Suresh", charged: null, received: 500, unspecified: null }] });
  await convo.confirmPending();
  expect(await db.services.count()).toBe(1);
  await hear(words);
  expect(await db.services.count()).toBe(1);
  expect(agentPlan).not.toHaveBeenCalled();
});

it("saves 'college fees' as college fees, not school fees, through the whole voice flow", async () => {
  await db.ledger.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["personal_expenses"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear, navigate } = conversation();
  await hear("Paid college fees 6000");
  expect(await db.ledger.count()).toBe(0); // read back first
  await convo.confirmPending();
  const [row] = await db.ledger.toArray();
  expect(row).toMatchObject({ party_id: "spend-school", label: "College fees", amount: 6000, kind: "payment_out" });
  expect(vi.mocked(trialReply).mock.calls.some(([, r]) => /college fees/i.test(r.text))).toBe(true);
  expect((await db.events.toArray()).at(-1)?.party).toBe("College fees"); // the name on the saved card
  expect(navigate).not.toHaveBeenCalled();
  await db.meta.delete("worker");
});

it.each([
  ["Suresh Activa servicing 500", "Suresh plumbing 500", false],
  ["Suresh plumbing 500", "Suresh plumbing 500", false], // the same again is new: read back, not warned
])("after '%s', '%s' is read back; warned as already written = %s", async (first, second, warned) => {
  const { hear } = conversation();
  await db.services.add({ id: "earlier", date: iso(new Date()), raw: first, name: "Suresh", charged: 500, received: null, unspecified: null });
  vi.mocked(agentPlan).mockResolvedValueOnce({ actions: [{ tool: "job_done", party: "Suresh", price: 500, received: null, when: null }], ms: 1 });
  await hear(second);
  expect(await db.services.count()).toBe(1); // never saved without her yes
  const said = vi.mocked(trialReply).mock.calls.map(([, r]) => r.text).join(" | ");
  expect(/already written|pehle hi likhe|पहले ही लिखे/i.test(said)).toBe(warned);
});

it("answers a travel question with travel only", async () => {
  await db.ledger.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["personal_expenses"], created_at: "2026-12-13T00:00:00Z" } });
  const base = { kind: "payment_out" as const, date: iso(new Date()), note: "", settles: null, language: "en" as const, created_at: new Date().toISOString(), source: "voice" as const };
  await db.ledger.bulkAdd([
    { ...base, id: "a", party_id: "spend-travel", label: "Travel", amount: 500, raw_text: "travel 500" },
    { ...base, id: "b", party_id: "spend-school", label: "School fees", amount: 59000, raw_text: "school fees 59000" },
  ]);
  const { hear } = conversation();
  await hear("How much did I spend on travel expenses?");
  const last = vi.mocked(trialReply).mock.calls.at(-1)![1].text;
  expect(last).toContain("500");
  expect(last).not.toMatch(/59,000|59,500|school/i);
  await db.meta.delete("worker");
});

it("saves a salary as money in, and answers what came in with that only", async () => {
  await db.ledger.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["personal_expenses"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation();
  await hear("I got a salary of 40000 this month");
  expect(await db.ledger.count()).toBe(0); // read back first
  expect(vi.mocked(trialReply).mock.calls.at(-1)![1].text).toMatch(/40,000/);
  await convo.confirmPending();
  expect((await db.ledger.toArray())[0]).toMatchObject({ kind: "payment_in", party_id: "income", label: "Salary", amount: 40000 });
  expect((await db.events.toArray()).at(-1)?.party).toBe("Salary");
  await hear("How much did I get this month?");
  expect(vi.mocked(trialReply).mock.calls.at(-1)![1].text).toMatch(/40,000/);
  expect(await db.ledger.count()).toBe(1);
  await db.meta.delete("worker");
});

it("in Fees & rent, files 'my son's school fees' under her words, not under the person 'PG'", async () => {
  await db.ledger.clear();
  await db.households.clear();
  const pg = newHousehold("ಪಿಜಿ", 6000, { id: "pg", collect: true });
  await db.households.add(pg);
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "kn", categories: ["fees"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation([pg]);
  await hear("ನನ್ನ ಮಗಂದು ಸ್ಕೂಲ್ ಫೀಸ್ ಪೇ ಮಾಡಿದೆ 50,000 ರೂಪಾಯಿ.");
  expect(agentPlan).not.toHaveBeenCalled(); // read on the phone, like Personal expenses
  expect(vi.mocked(trialReply).mock.calls.at(-1)![1].text).toContain("ಸ್ಕೂಲ್ ಫೀಸ್");
  await convo.confirmPending();
  expect((await db.ledger.toArray())[0]).toMatchObject({ party_id: "spend-school", label: "ಸ್ಕೂಲ್ ಫೀಸ್", amount: 50000, kind: "payment_out" });
  expect(await db.households.count()).toBe(1); // no new "person" for the school fees
  await db.meta.delete("worker");
});

it("in a shop, saves the items with the total, and answers what is owed with them", async () => {
  await db.services.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["shop"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation();
  await hear("Ramesh took 2 cookies and 2 teas, 70 rupees");
  expect(agentPlan).not.toHaveBeenCalled();
  expect(await db.services.count()).toBe(0); // read back first
  expect(vi.mocked(trialReply).mock.calls.at(-1)![1].text).toContain("2 cookies, 2 teas");
  await convo.confirmPending();
  const [job] = await db.services.toArray();
  expect(job).toMatchObject({ name: "Ramesh", charged: 70 });
  expect(job.items?.map((i) => i.name)).toEqual(["cookies", "teas"]);
  await hear("How much does Ramesh owe?"); // the amount only
  const owed = vi.mocked(trialReply).mock.calls.at(-1)![1].text;
  expect(owed).toMatch(/70/);
  expect(owed).not.toContain("cookies");
  await hear("When did Ramesh take?"); // everything, with the time
  const said = vi.mocked(trialReply).mock.calls.at(-1)![1].text;
  expect(said).toContain("2 cookies, 2 teas");
  expect(said).toMatch(/\d{1,2}:\d{2}/); // the time
  await db.meta.delete("worker");
});

it("in a shop, answers items, total and one item's price separately", async () => {
  await db.services.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["shop"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation();
  await hear("Abhishek took cold drinks for 50 rupees and vegpuff for 20 rupees");
  expect(await db.services.count()).toBe(0);
  await convo.confirmPending();
  expect((await db.services.toArray())[0]).toMatchObject({ charged: 70, items: [{ name: "cold drinks", amount: 50 }, { name: "vegpuff", amount: 20 }] });
  const last = async (q: string) => { await hear(q); return vi.mocked(trialReply).mock.calls.at(-1)![1].text; };
  const items = await last("What did Abhishek take?");
  expect(items).toContain("cold drinks, vegpuff");
  expect(items).not.toContain("₹");
  const total = await last("How much did Abhishek take?");
  expect(total).toContain("70");
  expect(total).not.toMatch(/cold|puff/);
  expect(await last("How much did Abhishek take for cold drinks?")).toMatch(/₹50/);
  const puff = await last("How much did Abhishek take for the vegpuff?");
  expect(puff).toMatch(/₹20/);
  expect(puff).not.toMatch(/₹(50|70)/);
  await db.meta.delete("worker");
});

it("in a shop, keeps 'save it' out of the items, says nothing about credit, and answers one item's price", async () => {
  await db.services.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "en", categories: ["shop"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation();
  await hear("Aditya took 3 cold drink bottle for 90 rupees and 2 chips packet for 50 rupees. Save it.");
  const asked = vi.mocked(trialReply).mock.calls.at(-1)![1].text;
  expect(asked).not.toMatch(/udhaar|credit|Save,/i);
  await convo.confirmPending();
  const [job] = await db.services.toArray();
  expect(job).toMatchObject({ charged: 140 }); // still kept as money he owes
  expect(job.items?.map((i) => i.name)).toEqual(["cold drink bottle", "chips packet"]);
  await hear("What is the price of cold drinks that I sell to Aditya?");
  const answer = vi.mocked(trialReply).mock.calls.at(-1)![1].text;
  expect(answer).toContain("90");
  expect(answer).not.toContain("140");
  await db.meta.delete("worker");
});

it("in a shop, takes Suresh's udhaar each time it is said, with no 'already written' and no AI", async () => {
  await db.services.clear();
  await db.households.clear();
  await db.meta.put({ key: "worker", value: { id: "w", name: "", language: "hi", categories: ["shop"], created_at: "2026-12-13T00:00:00Z" } });
  const { convo, hear } = conversation();
  for (const said of ["सुरेश का 200 रुपये हो गया। जी।", "सुरेश ने 200 रुपये का उधार लिया है।", "सुरेश ने 200 रुपये उधार लिया।"]) {
    await hear(said);
    await convo.confirmPending();
  }
  expect(agentPlan).not.toHaveBeenCalled();
  expect((await db.services.toArray()).map((j) => [j.charged, j.received])).toEqual([[200, null], [200, null], [200, null]]);
  const all = vi.mocked(trialReply).mock.calls.map(([, r]) => r.text).join(" | ");
  expect(all).not.toMatch(/already written|pehle hi likhe|पहले ही लिखे|kuch lena baaki nahi|कुछ लेना बाकी नहीं/i);
  expect(all).toContain("600"); // what he owes after the third
  await db.meta.delete("worker");
});
