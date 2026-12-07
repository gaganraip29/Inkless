import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import {
  _useLabDb, beginTrial, describeParse, finishTrial, getLab, getScript, labDb, labControls, markDraft, outcomeOf, pendingSummary,
  scriptLine, setLab, setScript, stats, toCsv, trialReply, understanding, wer, words, type Trial,
} from "./lab";
import { encodeWav, wavMs, b64ToBytes, bytesToB64, audioExt, typeFromName } from "./audio";
import { expectedFromName } from "./labio";
import { demoHouseholds } from "./seed";

// The tests run in Node: a tiny localStorage for the lab settings.
const store = new Map<string, string>();
(globalThis as unknown as { localStorage: Storage }).localStorage = {
  getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => { store.set(k, v); },
  removeItem: (k: string) => { store.delete(k); }, clear: () => store.clear(), key: () => null, length: 0,
} as Storage;

const H = demoHouseholds();
let dbn = 0;
beforeEach(() => { store.clear(); _useLabDb(`lab-test-${++dbn}`); });

describe("word error rate", () => {
  it("is 0 for the same words, ignoring case and punctuation", () => {
    expect(wer("Sharma ji, jhaadu-bartan ho gaya.", "sharma ji jhaadu bartan ho gaya")).toBe(0);
    expect(wer("शर्मा जी, झाड़ू हो गया।", "शर्मा जी झाड़ू हो गया")).toBe(0);
  });
  it("counts substitutions, deletions and insertions", () => {
    expect(wer("paanch sau advance mila", "panch sau advance mila")).toBeCloseTo(0.25);
    expect(wer("paanch sau advance mila", "paanch sau mila")).toBeCloseTo(0.25);
    expect(wer("a b", "a x b y")).toBe(1);
    expect(wer("", "")).toBe(0);
    expect(wer("", "kuch")).toBe(1);
  });
  it("splits words on spaces and punctuation", () => {
    expect(words("₹500 advance, mila!")).toEqual(["500", "advance", "mila"]);
  });
});

describe("what the parser made of it", () => {
  it("describes a log entry in one line", () => {
    const u = understanding("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila", H, new Date(2026, 11, 7));
    expect(u.line).toMatch(/^log · Sharma ji · /);
    expect(u.line).toContain("₹500");
  });
  it("two transcripts with the same meaning give the same line", () => {
    const today = new Date(2026, 11, 7);
    expect(understanding("Sharma ji paanch sau advance mila", H, today).line).toBe(understanding("sharma ji 500 advance mila", H, today).line);
  });
  it("describes a total question", () => {
    expect(describeParse({ intent: "total", household_id: H[0].id, month: "2026-12", missing: [], confidence: 1, via: "rules" }, H)).toBe(`total · ${H[0].display_name} · 2026-12`);
  });
});

describe("turn log", () => {
  it("logs nothing while test mode is off", () => {
    expect(getLab().enabled).toBe(false);
    expect(beginTrial({ text: "haan", source: "mic", engine: "browser", lang: "hi" })).toBeNull();
  });

  it("logs a turn with its replies, draft and outcome; the later save marks it", async () => {
    setLab({ enabled: true });
    const audio = new Blob([new Uint8Array(100)], { type: "audio/wav" });
    const id = beginTrial({ text: "Sharma ji 500 advance mila", source: "mic", engine: "android", lang: "hi", audio, listenMs: 2100 })!;
    trialReply(id, { text: "Sharma ji se ₹500 advance. Sahi hai?", kind: "question" });
    await finishTrial(id, { result: { kind: "entry", summary: "Sharma ji · advance · ₹500", draftId: "d1" } });
    let t = (await labDb.trials.get(id))!;
    expect(t.outcome).toBe("pending");
    expect(t.audio?.size).toBe(100);
    expect(t.replies).toHaveLength(1);
    expect(t.listenMs).toBe(2100);

    const id2 = beginTrial({ text: "nahi teen sau", source: "mic", engine: "android", lang: "hi", awaiting: "confirm" })!;
    await finishTrial(id2, { result: { kind: "entry", summary: "Sharma ji · advance · ₹300", draftId: "d1" } });
    await markDraft("d1", "saved");
    t = (await labDb.trials.get(id))!;
    expect(t.outcome).toBe("corrected");
    expect((await labDb.trials.get(id2))!.outcome).toBe("saved");
  });

  it("drops the recording when recordings are switched off", async () => {
    setLab({ enabled: true, keepAudio: false });
    const id = beginTrial({ text: "haan", source: "mic", engine: "browser", lang: "hi", audio: new Blob([new Uint8Array(10)]) })!;
    await finishTrial(id, {});
    expect((await labDb.trials.get(id))!.audio).toBeNull();
  });

  it("test controls apply only while test mode is on", () => {
    setLab({ stt: "phone", llm: "off", silenceMs: 3000 });
    expect(labControls()).toEqual({ stt: "auto", llm: "auto", silenceMs: 2000 });
    setLab({ enabled: true });
    expect(labControls()).toEqual({ stt: "phone", llm: "off", silenceMs: 3000 });
  });

  it("names the outcome of a turn", () => {
    expect(outcomeOf({ heard: "", replies: [] })).toBe("no-speech");
    expect(outcomeOf({ heard: "x", error: "network", replies: [] })).toBe("error");
    expect(outcomeOf({ heard: "haan", replies: [{ text: "Likh liya", kind: "saved" }] })).toBe("saved");
    expect(outcomeOf({ heard: "kya", replies: [{ text: "Samajh nahi aaya", kind: "error" }] })).toBe("not-understood");
    expect(outcomeOf({ heard: "kitna hua", replies: [{ text: "₹2,700", kind: "answer" }] })).toBe("answered");
  });
});

describe("reading script", () => {
  it("gives each new spoken sentence the next line as its real words, not answers or typing", async () => {
    setLab({ enabled: true });
    setScript({ on: true, lines: ["Sharma ji jhaadu ho gaya", "Verma ji chutti"], i: 0 });
    expect(scriptLine()).toEqual({ text: "Sharma ji jhaadu ho gaya", n: 1, of: 2 });
    const a = beginTrial({ text: "sharma ji jhadu ho gaya", source: "mic", engine: "browser", lang: "hi" })!;
    const typed = beginTrial({ text: "typed", source: "typed", engine: "typed", lang: "hi" })!;
    const answer = beginTrial({ text: "haan", source: "mic", engine: "browser", lang: "hi", awaiting: "confirm" })!;
    const silent = beginTrial({ text: "", source: "mic", engine: "browser", lang: "hi" })!;
    const b = beginTrial({ text: "verma ji chhutti", source: "pod", engine: "pod-android", lang: "hi" })!;
    for (const id of [a, typed, answer, silent, b]) await finishTrial(id, {});
    expect((await labDb.trials.get(a))!.expected).toBe("Sharma ji jhaadu ho gaya");
    expect((await labDb.trials.get(typed))!.expected).toBeUndefined();
    expect((await labDb.trials.get(answer))!.expected).toBeUndefined();
    expect((await labDb.trials.get(silent))!.expected).toBeUndefined();
    expect((await labDb.trials.get(b))!.expected).toBe("Verma ji chutti");
    expect(getScript().on).toBe(false); // finished
    expect(scriptLine()).toBeNull();
  });
});

describe("summaries, stats and CSV", () => {
  it("summarises the draft on screen", () => {
    const s = pendingSummary({ kind: "entry", draft: { id: "d9", household_id: H[0].id, household_guess: null, type: "advance", tasks: [], amount: 500, date: "2026-12-07" } }, H);
    expect(s).toEqual({ kind: "entry", draftId: "d9", summary: `${H[0].display_name} · advance · ₹500 · 2026-12-07` });
    expect(pendingSummary(null, H)).toBeNull();
    expect(pendingSummary({ kind: "ledger", ledger: { id: "l1", kind: "obligation", party_name: "Ramesh", amount: null, date: "2026-12-07" } }, H)!.summary).toBe("obligation · Ramesh · ? amount · 2026-12-07");
  });

  const trial = (p: Partial<Trial>): Trial => ({ id: "x", at: "2026-12-07T10:00:00Z", source: "mic", engine: "android", lang: "hi", awaiting: "command", heard: "", replies: [], ...p });

  it("measures accuracy per engine, re-runs included", () => {
    const { all, byEngine } = stats([
      trial({ id: "1", heard: "sharma ji jhaadu", expected: "sharma ji jhaadu", heardOk: true, understoodOk: true, listenMs: 2000,
        reruns: [{ engine: "sarvam", text: "sharma ji", ms: 900, at: "" }] }),
      trial({ id: "2", heard: "verma", expected: "verma ji", heardOk: false, listenMs: 4000 }),
      trial({ id: "3", engine: "sarvam", heard: "haan", sttMs: 800 }),
    ]);
    expect(all.trials).toBe(3);
    expect(all.heardRated).toBe(2);
    expect(all.heardRight).toBe(1);
    const android = byEngine.find((e) => e.engine === "android")!;
    expect(android.werAvg).toBeCloseTo(0.25);
    expect(android.msAvg).toBe(3000);
    expect(byEngine.find((e) => e.engine === "rerun: sarvam")!.werAvg).toBeCloseTo(1 / 3);
  });

  it("writes a CSV that Excel opens with Devanagari and commas intact", () => {
    const csv = toCsv([trial({ heard: "शर्मा जी, \"500\"", replies: [{ text: "Sahi hai?" }] })]);
    expect(csv.startsWith("\uFEFFid,at,source")).toBe(true);
    expect(csv).toContain('"शर्मा जी, ""500"""');
  });
});

describe("audio helpers", () => {
  it("writes a 16 kHz WAV and reads its length back", () => {
    const wav = encodeWav(new Int16Array(16_000));
    expect(wav.length).toBe(44 + 32_000);
    expect(wavMs(wav)).toBe(1000);
    expect(wavMs(new Uint8Array(10))).toBeNull();
  });
  it("base64 round trip", () => {
    const b = new Uint8Array(70_000).map((_, i) => i & 0xff);
    expect([...b64ToBytes(bytesToB64(b))]).toEqual([...b]);
  });
  it("file types and names", () => {
    expect(audioExt("audio/webm;codecs=opus")).toBe("webm");
    expect(audioExt("audio/wav")).toBe("wav");
    expect(typeFromName("PTT-20261207-WA0003.opus")).toBe("audio/ogg");
    expect(expectedFromName("Sharma_ji jhaadu ho gaya.m4a")).toBe("Sharma ji jhaadu ho gaya");
    expect(expectedFromName("PTT-20261207-WA0003.opus")).toBe("");
    expect(expectedFromName("Recording_0012.m4a")).toBe("");
  });
});
