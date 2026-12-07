// Someone else talks while she uses the app; small counting words are not money; Best / Low cost modes.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { answerYesNo, parseUtterance } from "./parser";
import { parseServices } from "./services";
import { parseCommand } from "./commands";
import { getQuality, needsCheck, onQualityChange, plan, setQuality } from "./quality";
import { joinTurn, realtimeUrl } from "./realtime";
import { parseInstructions, SARVAM_STT_MODEL, type Keys } from "./upgrades";
import type { Household } from "./types";

const hs = [
  { id: "h1", display_name: "Mehta madam", aliases: ["mehta"] },
  { id: "h2", display_name: "Sharma ji", aliases: ["sharma"] },
] as unknown as Household[];
const today = new Date(2026, 11, 7);
const parse = (s: string) => parseUtterance(s, { households: hs, today });

describe("a counting word is not money (the ₹1 bug)", () => {
  it('"ek hafta" (one week) is never ₹1, with or without a household', () => {
    expect(parseServices("madam ne bola kal se mat aana ek hafta")).toBeNull();
    expect(parse("madam ne bola kal se mat aana ek hafta").draft?.amount ?? null).toBeNull();
    expect(parse("mehta madam ne bola kal se mat aana ek hafta").draft?.amount ?? null).toBeNull();
  });

  it("days, hours and other counts are not amounts", () => {
    expect(parse("sharma ji ke yahan do din chutti").draft).toMatchObject({ type: "leave", amount: null });
    expect(parse("sharma ji 15 din ki chutti").draft).toMatchObject({ type: "leave", amount: null });
    expect(parse("ek bartan toota sharma ji ke yahan").draft?.amount ?? null).toBeNull();
    expect(parse("mehta madam se 300 advance ek din pehle").draft).toMatchObject({ type: "advance", amount: 300 });
  });

  it("real money still counts: rupee words, hundreds, digits", () => {
    expect(parse("sharma ji se paanch rupaye mile").draft?.amount).toBe(5);
    expect(parse("sharma ji se do sau advance").draft?.amount).toBe(200);
    expect(parse("sharma ji ne pachaas diye extra").draft?.amount).toBe(50);
    expect(parseServices("Activa ke 700 mile")).toEqual([{ name: "Activa", charged: null, received: 700, unspecified: null }]);
  });
});

describe("answers to 'likh doon?' when someone else is talking", () => {
  it("a short answer counts as before", () => {
    expect(answerYesNo("haan")).toBe("yes");
    expect(answerYesNo("haan ji sahi hai")).toBe("yes");
    expect(answerYesNo("nahi")).toBe("no");
    expect(answerYesNo("chhodo")).toBe("cancel");
    expect(answerYesNo("haan sahi hai likh do")).toBe("yes");
    expect(answerYesNo("nahi, teen sau tha")).toBe("no");
  });

  it("yes / cancel buried in talk to someone else is not an answer", () => {
    expect(answerYesNo("arre sun beta haan wo doodh le aana")).toBeNull();
    expect(answerYesNo("didi aap baitho main chai banati hoon chhodo yeh sab")).toBeNull();
    expect(answerYesNo("haan haan aati hoon, ek minute, gas band karke aati hoon aur phir baat karte hain theek hai")).toBeNull();
  });

  it("a start that contradicts itself is not an answer", () => {
    expect(answerYesNo("haan haan nahi nahi galat hai")).toBeNull();
  });
});

describe("'ruko' / 'ek minute' pauses instead of cancelling", () => {
  it.each(["ruko", "ek minute", "wait", "baad mein", "रुको", "एक मिनट", "थांबा"])("%s", (w) => {
    expect(parseCommand(w)).toEqual({ kind: "pause" });
  });
  it("still not a command inside a longer sentence", () => {
    expect(parseCommand("sharma ji ke yahan ek minute mein jhaadu ho gaya")).toBeNull();
  });
});

describe("Best and Low cost modes", () => {
  const store = new Map<string, string>();
  beforeEach(() => {
    store.clear();
    (globalThis as { localStorage?: unknown }).localStorage = {
      getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k),
    };
  });
  afterEach(() => { delete (globalThis as { localStorage?: unknown }).localStorage; });

  it("Best by default: realtime speech, Sarvam voice, checks unclear sentences", () => {
    expect(getQuality()).toBe("best");
    expect(plan()).toEqual({ stt: "realtime", cloudVoice: true, llm: "check", endMs: 700 });
  });

  it("Low cost: one upload, the phone's voice, the model only when the rules are unsure; remembered and announced", () => {
    let heard = "";
    const off = onQualityChange((q) => { heard = q; });
    setQuality("lowcost");
    off();
    expect(heard).toBe("lowcost");
    expect(getQuality()).toBe("lowcost");
    expect(plan()).toEqual({ stt: "upload", cloudVoice: false, llm: "unsure", endMs: 2000 });
  });

  it("what Best mode double-checks", () => {
    expect(needsCheck("sharma ji jhaadu ho gaya", 1, 1, 0)).toBe(false);
    expect(needsCheck("sharma ji jhaadu ho gaya", 0.7, 1, 0)).toBe(true);
    expect(needsCheck("sharma ji 500 advance mehta 300", 1, 2, 2)).toBe(true);
    expect(needsCheck("didi sun na aaj sharma ji ke yahan jhaadu pocha bartan sab ho gaya aur beta school gaya", 1, 1, 0)).toBe(true);
  });
});

describe("realtime speech-to-text helpers", () => {
  const keys: Keys = { sarvam: "secret", sarvamModel: SARVAM_STT_MODEL, anthropic: "", anthropicModel: "", sarvamTtsModel: "", sarvamSpeaker: "" };

  it("the URL carries the language, model, 16 kHz PCM, the pause length and the names - never the key", () => {
    const u = new URL(realtimeUrl("mr", keys, 700, ["Sharma ji"]));
    expect(u.origin + u.pathname).toBe("wss://api.sarvam.ai/speech-to-text-realtime/ws");
    expect(Object.fromEntries(u.searchParams)).toMatchObject({
      language_code: "mr-IN", model: "saaras:v4", sample_rate: "16000", encoding: "linear16", silence_duration_ms: "700", keyterms: '["Sharma ji"]',
    });
    expect(u.toString()).not.toContain("secret");
  });

  it("a sentence said in two breaths is one turn", () => {
    expect(joinTurn(["शर्मा जी के यहाँ", "झाड़ू पोछा हो गया"], "")).toBe("शर्मा जी के यहाँ झाड़ू पोछा हो गया");
    expect(joinTurn(["Sharma ji"], " 500 advance ")).toBe("Sharma ji 500 advance");
    expect(joinTurn([])).toBe("");
  });

  it("the model is told to ignore other people's talk", () => {
    expect(parseInstructions(hs, today)).toMatch(/other people/);
    expect(parseInstructions(hs, today)).toMatch(/only other talk, intent is unknown/);
  });
});
