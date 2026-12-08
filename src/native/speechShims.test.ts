import { beforeEach, describe, expect, it, vi } from "vitest";

// A fake native plugin: records calls and lets the test fire native events.
const listeners: Record<string, ((ev: unknown) => void)[]> = {};
const calls: { method: string; arg?: unknown }[] = [];
vi.mock("./echo", () => ({
  isNative: () => true,
  Echo: {
    addListener: (e: string, fn: (ev: unknown) => void) => {
      (listeners[e] ??= []).push(fn);
      return Promise.resolve({ remove: () => { listeners[e] = (listeners[e] ?? []).filter((f) => f !== fn); return Promise.resolve(); } });
    },
    startRecognition: (arg: unknown) => { calls.push({ method: "startRecognition", arg }); return Promise.resolve(); },
    stopRecognition: () => { calls.push({ method: "stopRecognition" }); return Promise.resolve(); },
    abortRecognition: () => { calls.push({ method: "abortRecognition" }); return Promise.resolve(); },
    getVoices: () => Promise.resolve({ voices: [
      { name: "hi-in-x-hid-network", lang: "hi-IN", local: false },
      { name: "hi-in-x-hia-local", lang: "hi-IN", local: true },
      { name: "en-in-x-enc-local", lang: "en-IN", local: true },
    ] }),
    speak: (arg: { id: string }) => { calls.push({ method: "speak", arg }); return Promise.resolve({ id: arg.id }); },
    stopSpeaking: () => { calls.push({ method: "stopSpeaking" }); return Promise.resolve(); },
  },
}));

const fire = (e: string, ev: unknown) => (listeners[e] ?? []).forEach((f) => f(ev));
const tick = () => new Promise((r) => setTimeout(r, 0));

describe("native speech in the Android app", async () => {
  (globalThis as unknown as { window: unknown }).window = globalThis;
  const { installNativeSpeech } = await import("./speechShims");
  const speech = await import("../lib/speech");
  installNativeSpeech();
  await tick();

  beforeEach(() => { calls.length = 0; });

  it("phone-mic recognition: partial and final results reach listen(), in the chosen language", async () => {
    const heard: string[] = [];
    let final = "";
    const l = speech.listen("hi", { onInterim: (t) => heard.push(t), onFinal: (t) => { final = t; } }, { silenceMs: 50 });
    expect(l).not.toBeNull();
    await tick();
    expect(calls[0]).toEqual({ method: "startRecognition", arg: { lang: "hi-IN", preferOffline: false } });
    fire("recognition", { type: "partial", text: "शर्मा जी" });
    fire("recognition", { type: "final", text: "शर्मा जी झाड़ू बर्तन हो गया" });
    fire("recognition", { type: "end" });
    expect(heard).toContain("शर्मा जी");
    expect(final).toBe("शर्मा जी झाड़ू बर्तन हो गया");
  });

  it("a native recognition error is reported once nothing was heard", async () => {
    let err = "";
    speech.listen("en", { onInterim: () => undefined, onFinal: () => undefined, onError: (c) => { err = c; } });
    await tick();
    fire("recognition", { type: "error", error: "network" });
    fire("recognition", { type: "end" });
    expect(err).toBe("network");
  });

  it("speech output goes to Android TTS with a female voice, and resolves when it finishes", async () => {
    const p = speech.speak("सही है?", "hi");
    await tick();
    const call = calls.find((c) => c.method === "speak")!.arg as { id: string; voice: string; lang: string };
    expect(call.lang).toBe("hi-IN");
    expect(call.voice).toBe("hi-in-x-hia-local"); // "a" = female; never the male "d" voice
    fire("tts", { id: call.id, type: "start" });
    await new Promise((r) => setTimeout(r, 300));
    fire("tts", { id: call.id, type: "end" });
    const o = await p;
    expect(o.result).toBe("finished");
    expect(speech.played(o)).toBe(true);
  });
});
