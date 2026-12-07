import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  ANTHROPIC_MODEL, SARVAM_LLM_MODEL, SARVAM_STT_MODEL, SARVAM_TTS_MODEL, SARVAM_VOICE, llmParse, llmToParse, readLlmEntry,
  sarvamAudio, sarvamKeyterms, type Keys,
} from "./upgrades";
import { _useVoiceDb, clearVoiceCache, voiceDb } from "./voicecache";
import { speechBounds } from "./audio";
import type { Household } from "./types";

let dbn = 0;
beforeEach(() => _useVoiceDb(`voice-test-${++dbn}`));

const keys: Keys = {
  sarvam: "test-key", sarvamModel: SARVAM_STT_MODEL, anthropic: "", anthropicModel: ANTHROPIC_MODEL,
  sarvamTtsModel: SARVAM_TTS_MODEL, sarvamSpeaker: "",
};

describe("cloud upgrades use the newest, most accurate models", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("defaults: Sarvam saaras:v4 (speech-to-text), bulbul:v4-flash (voice), Claude Opus 5.5 (understanding)", () => {
    expect(SARVAM_STT_MODEL).toBe("saaras:v4");
    expect(SARVAM_TTS_MODEL).toBe("bulbul:v4-flash");
    expect(ANTHROPIC_MODEL).toBe("claude-opus-5-5");
  });

  it("keyterms: household names and aliases first, no duplicates, at most 50", () => {
    const hs = [
      { display_name: "Sharma ji", aliases: ["sharma", "Sharma ji"] },
      { display_name: "मेहता", aliases: ["mehta"] },
    ];
    const t = sarvamKeyterms(hs);
    expect(t.slice(0, 4)).toEqual(["Sharma ji", "sharma", "मेहता", "mehta"]);
    expect(t).toContain("jhaadu");
    const many = Array.from({ length: 80 }, (_, i) => ({ display_name: `House ${i}`, aliases: [] }));
    expect(sarvamKeyterms(many)).toHaveLength(50);
  });

  it("voice request: current API shape, a female voice in the reply's own language (English included)", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ audios: ["UklGRg=="] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    for (const lang of ["hi", "mr", "en"] as const) {
      const url = await sarvamAudio("Sahi hai?", lang, keys, new AbortController().signal);
      expect(url).toBe("data:audio/mpeg;base64,UklGRg==");
      const body = JSON.parse((fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1].body as string);
      expect(body).toMatchObject({ text: "Sahi hai?", language_code: `${lang}-IN`, model: "bulbul:v4-flash", speaker: SARVAM_VOICE[lang], output_audio_codec: "mp3" });
      expect(body.speaker.startsWith(`ishita_${lang}_`)).toBe(true);
    }
  });

  it("voice: a sentence said before plays from the phone, not a new (paid) request", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ audios: ["QUJD"] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const say = (t: string, l: "hi" | "mr" = "hi") => sarvamAudio(t, l, keys, new AbortController().signal);
    expect(await say("Likh liya.")).toBe("data:audio/mpeg;base64,QUJD");
    await new Promise((r) => setTimeout(r, 20)); // saved in the background
    expect(await say("Likh liya.")).toBe("data:audio/mpeg;base64,QUJD");
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await say("Likh liya.", "mr"); // another language is another voice
    await say("Kal chutti — likh doon?");
    expect(fetchMock).toHaveBeenCalledTimes(3);
    await new Promise((r) => setTimeout(r, 20));
    expect(await voiceDb.clips.count()).toBe(3);
    await clearVoiceCache();
    expect(await voiceDb.clips.count()).toBe(0);
  });

  it("voice: a failed request is not saved", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("no", { status: 429 })));
    expect(await sarvamAudio("Likh liya.", "hi", keys, new AbortController().signal)).toBeNull();
    expect(await voiceDb.clips.count()).toBe(0);
  });
});

describe("silence is cut before audio goes to Sarvam (billed per second)", () => {
  const rate = 16_000;
  const clip = (parts: [number, number][]) => { // [seconds, loudness]
    const out: number[] = [];
    for (const [sec, amp] of parts) for (let i = 0; i < sec * rate; i++) out.push(amp * Math.sin(i / 5) + (Math.random() - 0.5) * 0.004);
    return Float32Array.from(out);
  };

  it("keeps the speech with a little room either side; drops the 2 s tail and the pause before", () => {
    const f = clip([[0.8, 0], [3, 0.3], [2, 0]]);
    const [a, b] = speechBounds(f)!;
    expect(a / rate).toBeCloseTo(0.5, 1); // 0.8 s lead - 0.3 s kept
    expect(b / rate).toBeCloseTo(4.3, 1); // speech ends at 3.8 s, + 0.5 s kept
  });

  it("a pause in the middle of the sentence is kept", () => {
    const f = clip([[0.2, 0], [1, 0.3], [1, 0], [1, 0.3], [2, 0]]);
    const [a, b] = speechBounds(f)!;
    expect(a).toBe(0);
    expect(b / rate).toBeCloseTo(3.7, 1);
  });

  it("soft speech counts; silence alone gives null", () => {
    expect(speechBounds(clip([[1, 0], [1, 0.03], [1, 0]]))).not.toBeNull();
    expect(speechBounds(clip([[3, 0]]))).toBeNull();
  });
});

describe("Sarvam understands the sentences the rules could not read (in place of Claude)", () => {
  afterEach(() => vi.unstubAllGlobals());
  const today = new Date(2026, 11, 7);
  const hs = [
    { id: "h1", display_name: "Sharma ji", aliases: ["sharma", "शर्मा"] },
    { id: "h2", display_name: "Kulkarni kaku", aliases: ["kulkarni"] },
  ] as unknown as Household[];

  it("reads JSON with or without fences, and rejects anything else", () => {
    expect(readLlmEntry('```json\n{"intent":"log","household":"Sharma ji","date":"2026-12-07","type":"advance","tasks":["jhaadu"],"amount":"500","confidence":0.9}\n```'))
      .toEqual({ intent: "log", household: "Sharma ji", date: "2026-12-07", type: "advance", tasks: ["jhaadu"], amount: 500, confidence: 0.9 });
    expect(readLlmEntry('{"intent":"log","household":"null","type":"holiday","tasks":"x"}')).toMatchObject({ household: null, type: null, tasks: [], amount: null, confidence: 0.5 });
    expect(readLlmEntry("Sorry, I can't")).toBeNull();
    expect(readLlmEntry('{"intent":"dance"}')).toBeNull();
  });

  it("maps to the same draft the rules make; an amount is never kept for plain work", () => {
    const r = llmToParse({ intent: "log", household: "Kulkarni kaku", date: "2026-12-06", type: "work", tasks: ["bartan", "flying"], amount: 300, confidence: 0.95 }, "kal kulkarni bartan", hs, today)!;
    expect(r.via).toBe("llm");
    expect(r.draft).toMatchObject({ household_id: "h2", date: "2026-12-06", type: "work", amount: null });
    expect(r.missing).toEqual([]);
  });

  it("with a Sarvam key: one JSON-mode call to Sarvam's chat model, no Claude", async () => {
    const reply = { intent: "log", household: "Sharma ji", date: "2026-12-07", type: "advance", tasks: [], amount: 500, confidence: 0.95 };
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: JSON.stringify(reply) } }] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const r = await llmParse("sharma ji se paanch sau advance", hs, today, { ...keys, anthropic: "also-set" });
    expect(r?.draft).toMatchObject({ household_id: "h1", type: "advance", amount: 500 });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("https://api.sarvam.ai/v1/chat/completions");
    expect((init.headers as Record<string, string>)["api-subscription-key"]).toBe("test-key");
    const body = JSON.parse(init.body as string);
    expect(body).toMatchObject({ model: SARVAM_LLM_MODEL, response_format: { type: "json_object" } });
    expect(body.messages[0].content).toContain("Sharma ji (sharma/शर्मा)");
    expect(body.messages[0].content).toContain("Today is 2026-12-07");
  });

  it("an error or a non-JSON answer gives null (the app asks her again)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("busy", { status: 429 })));
    expect(await llmParse("kuch bhi", hs, today, keys)).toBeNull();
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ choices: [{ message: { content: "I am not sure." } }] }), { status: 200 })));
    expect(await llmParse("kuch bhi", hs, today, keys)).toBeNull();
  });
});
