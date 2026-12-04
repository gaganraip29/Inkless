import { afterEach, describe, expect, it, vi } from "vitest";
import { ANTHROPIC_MODEL, SARVAM_STT_MODEL, SARVAM_TTS_MODEL, SARVAM_VOICE, sarvamAudio, sarvamKeyterms, type Keys } from "./upgrades";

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
      expect(url).toBe("data:audio/wav;base64,UklGRg==");
      const body = JSON.parse((fetchMock.mock.calls.at(-1) as unknown as [string, RequestInit])[1].body as string);
      expect(body).toMatchObject({ text: "Sahi hai?", language_code: `${lang}-IN`, model: "bulbul:v4-flash", speaker: SARVAM_VOICE[lang] });
      expect(body.speaker.startsWith(`ishita_${lang}_`)).toBe(true);
    }
  });
});
