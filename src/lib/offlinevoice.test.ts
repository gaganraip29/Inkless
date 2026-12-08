// Offline voice: natural (Sarvam) clips saved on the phone are played with no internet, and the fixed sentences
// can be saved ahead of time. The phone's robotic voice is only the last resort.
import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fixedSentences, spokenText } from "./offlinevoice";
import { P } from "./phrases";
import { saved as S } from "./replies";
import { SARVAM_STT_MODEL, SARVAM_TTS_MODEL, ANTHROPIC_MODEL, offlineVoiceNeeds, sarvamAudio, sarvamSavedAudio, saveOfflineVoice, type Keys } from "./upgrades";
import { _useVoiceDb, keptClipCount, MAX_CLIPS, saveClip, voiceDb } from "./voicecache";
import { _setSpeechEnv, setCloudVoice, setMuted, setSavedVoice, speak, stopSpeaking } from "./speech";
import { newHousehold } from "./db";
import type { ScreenLang } from "./types";

let dbn = 0;
beforeEach(() => _useVoiceDb(`offline-voice-${++dbn}`));
afterEach(() => { vi.unstubAllGlobals(); });

const keys: Keys = { sarvam: "test-key", sarvamModel: SARVAM_STT_MODEL, anthropic: "", anthropicModel: ANTHROPIC_MODEL, sarvamTtsModel: SARVAM_TTS_MODEL, sarvamSpeaker: "" };
const H = [newHousehold("Sharma ji", 3000, { id: "h1", aliases: ["sharma", "शर्मा"] })];

describe("the sentences saved for offline", () => {
  for (const l of ["en", "hi", "mr", "kn", "ta", "te"] as ScreenLang[]) {
    it(`[${l}] are the exact words speak() receives, without duplicates`, () => {
      const s = fixedSentences(l, H);
      expect(s.length).toBeGreaterThan(25);
      expect(new Set(s).size).toBe(s.length);
      expect(s).toContain(spokenText(S.plain(l), l));
      expect(s.every((x) => x.trim().length > 0)).toBe(true);
    });
  }
  it("Hindi speech is Devanagari, English is English; the house name is hers", () => {
    expect(fixedSentences("hi", H)).toContain(P.saved.hi.speech);
    expect(fixedSentences("en", H)).toContain(P.saved.hi.en);
    expect(fixedSentences("hi", H).some((x) => x.includes("Sharma ji"))).toBe(true);
  });
});

describe("saving them ahead of time", () => {
  it("counts what is missing and the cost; fetches each once; kept clips are never dropped for space", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ audios: ["QUJD"] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const s = fixedSentences("ta", H);
    const before = await offlineVoiceNeeds(s, "ta", keys);
    expect(before.missing.length).toBe(s.length);
    expect(before.rupees).toBeGreaterThan(0);
    expect(before.rupees).toBeLessThan(10); // about ₹2 per 1,000 characters
    const progress: number[] = [];
    const r = await saveOfflineVoice(before.missing, "ta", keys, (d) => progress.push(d), new AbortController().signal);
    expect(r).toEqual({ saved: s.length, failed: false });
    expect(progress.at(-1)).toBe(s.length);
    expect(fetchMock).toHaveBeenCalledTimes(s.length);
    expect((await offlineVoiceNeeds(s, "ta", keys)).missing).toEqual([]);
    expect(await keptClipCount()).toBe(s.length);
    // A busy day of other sentences fills the cache past its limit: the kept ones stay.
    for (let i = 0; i < MAX_CLIPS + 20; i++) await saveClip(`other-${i}`, "data:x");
    expect(await keptClipCount()).toBe(s.length);
    expect(await voiceDb.clips.count()).toBe(s.length + MAX_CLIPS);
  });

  it("stops at the first failure (no credit, no network) and says how far it got", async () => {
    let n = 0;
    vi.stubGlobal("fetch", vi.fn(async () => (++n <= 2 ? new Response(JSON.stringify({ audios: ["QUJD"] }), { status: 200 }) : new Response("no credit", { status: 402 }))));
    const r = await saveOfflineVoice(fixedSentences("hi", H), "hi", keys, () => undefined, new AbortController().signal);
    expect(r).toEqual({ saved: 2, failed: true });
  });

  it("the offline lookup never touches the network", async () => {
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ audios: ["QUJD"] }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await sarvamSavedAudio("लिख लिया।", "hi", keys)).toBeNull();
    await sarvamAudio("लिख लिया।", "hi", keys, new AbortController().signal, { keep: true });
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(await sarvamSavedAudio("लिख लिया।", "hi", keys)).toBe("data:audio/mpeg;base64,QUJD");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("playback with no internet", () => {
  class FakeAudio {
    static made: string[] = [];
    duration = 1;
    onplaying: (() => void) | null = null;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onloadedmetadata: (() => void) | null = null;
    constructor(public src: string) { FakeAudio.made.push(src); }
    play() { setTimeout(() => this.onplaying?.(), 20); setTimeout(() => this.onended?.(), 500); return Promise.resolve(); }
    pause() { /* noop */ }
  }
  const synth = { spoken: [] as string[], onvoiceschanged: null, getVoices: () => [], speak(u: { text: string; onstart?: () => void; onend?: () => void }) { this.spoken.push(u.text); setTimeout(() => u.onstart?.(), 10); setTimeout(() => u.onend?.(), 200); }, cancel() { /* noop */ } };
  class Utt { lang = ""; voice = null; rate = 1; pitch = 1; onstart: (() => void) | null = null; onend: (() => void) | null = null; onerror = null; constructor(public text: string) {} }

  beforeEach(() => {
    vi.useFakeTimers();
    FakeAudio.made = [];
    synth.spoken = [];
    setMuted(false);
    _setSpeechEnv({ synth: synth as never, Utterance: Utt as never, Audio: FakeAudio as never, online: () => false });
  });
  afterEach(() => { stopSpeaking(); setSavedVoice(null); setCloudVoice(null); vi.useRealTimers(); });

  it("a saved sentence plays in the natural voice; the cloud is not called", async () => {
    const cloud = vi.fn(async () => "data:cloud");
    setCloudVoice(cloud);
    setSavedVoice(async (text) => (text === "लिख लिया।" ? "data:saved" : null));
    const p = speak("लिख लिया।", "hi");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toMatchObject({ result: "finished", engine: "cloud" });
    expect(FakeAudio.made).toEqual(["data:saved"]);
    expect(cloud).not.toHaveBeenCalled();
  });

  it("a sentence never saved falls back to the phone's own voice", async () => {
    setSavedVoice(async () => null);
    const p = speak("आज शर्मा जी से 2700 रुपये बाकी।", "hi");
    await vi.advanceTimersByTimeAsync(1000);
    expect(await p).toMatchObject({ result: "finished", engine: "browser" });
    expect(synth.spoken).toEqual(["आज शर्मा जी से 2700 रुपये बाकी।"]);
  });
});
