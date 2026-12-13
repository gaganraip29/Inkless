// "I mostly speak" English: offered at sign-up, saved, kept by a backup restore; records keep the Hindi fallback.
import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { firstRun, getWorker, parseBackup } from "./db";
import { homeLang, MOSTLY_SPOKEN, SPOKEN_LANGS } from "./langs";

describe("English as the speaking language", () => {
  it("is offered after the five, without changing the five", () => {
    expect(SPOKEN_LANGS).toEqual(["hi", "mr", "kn", "ta", "te"]);
    expect(MOSTLY_SPOKEN).toEqual(["hi", "mr", "kn", "ta", "te", "en"]);
  });
  it("is saved for the worker", async () => {
    await firstRun("en", "en");
    expect((await getWorker())?.language).toBe("en");
  });
  it("survives a backup restore", async () => {
    const r = parseBackup(JSON.stringify({ app: "mera-hisaab", version: 3, worker: { id: "w1", name: "", language: "en" }, households: [], entries: [], payments: [], services: [] }));
    expect(r.ok && r.backup.worker?.language).toBe("en");
  });
  it("leaves the other languages as they were", () => {
    for (const l of SPOKEN_LANGS) expect(homeLang(l)).toBe(l);
    expect(homeLang("en")).toBe("hi");
  });
});
