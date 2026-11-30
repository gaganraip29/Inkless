// Automated playback-STATE checks with a fake speech engine. These prove the app reacts correctly to
// what the engine reports; they cannot prove a person heard anything (that needs a real phone).
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _setSpeechEnv, played, setCloudVoice, setMuted, speak, stopSpeaking, TIMING } from "./speech";

type Behaviour = { startAt?: number; endAt?: number; errorAt?: number; error?: string };

class FakeUtterance {
  text: string;
  lang = "";
  voice: unknown = null;
  rate = 1;
  pitch = 1;
  onstart: (() => void) | null = null;
  onend: (() => void) | null = null;
  onerror: ((e: { error: string }) => void) | null = null;
  constructor(t: string) { this.text = t; }
}

const HINDI = { name: "Google हिन्दी", lang: "hi-IN", localService: false } as SpeechSynthesisVoice;
const LOCAL = { name: "Offline Hindi", lang: "hi-IN", localService: true } as SpeechSynthesisVoice;

function fakeSynth(plan: (u: FakeUtterance, n: number) => Behaviour, voices: SpeechSynthesisVoice[] = [HINDI]) {
  const timers: ReturnType<typeof setTimeout>[] = [];
  let current: FakeUtterance | null = null;
  const spoken: FakeUtterance[] = [];
  return {
    spoken,
    onvoiceschanged: null as unknown,
    getVoices: () => voices,
    speak(u: FakeUtterance) {
      current = u;
      spoken.push(u);
      const b = plan(u, spoken.length);
      if (b.startAt != null) timers.push(setTimeout(() => u.onstart?.(), b.startAt));
      if (b.endAt != null) timers.push(setTimeout(() => { u.onend?.(); if (current === u) current = null; }, b.endAt));
      if (b.errorAt != null) timers.push(setTimeout(() => u.onerror?.({ error: b.error ?? "synthesis-failed" }), b.errorAt));
    },
    cancel() {
      timers.splice(0).forEach(clearTimeout);
      const u = current;
      current = null;
      u?.onerror?.({ error: "canceled" }); // what Chrome does to a cancelled utterance
    },
  };
}

function use(synth: ReturnType<typeof fakeSynth>, online = true) {
  _setSpeechEnv({ synth: synth as never, Utterance: FakeUtterance as never, online: () => online });
}

beforeEach(() => {
  vi.useFakeTimers();
  setMuted(false);
  setCloudVoice(null);
});
afterEach(() => {
  stopSpeaking();
  vi.useRealTimers();
});

describe("browser playback states", () => {
  it("start then end -> finished (played)", async () => {
    use(fakeSynth(() => ({ startAt: 400, endAt: 2500 })));
    const p = speak("शर्मा जी — 300 रुपये एडवांस. सही है?", "hi");
    await vi.advanceTimersByTimeAsync(3000);
    const o = await p;
    expect(o).toMatchObject({ result: "finished", started: true, engine: "browser" });
    expect(played(o)).toBe(true);
  });

  it("REGRESSION: no start event is a failure, never a silent success", async () => {
    use(fakeSynth(() => ({})));
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(TIMING.browserStartMs + 100);
    const o = await p;
    expect(o.result).toBe("failed");
    expect(o.started).toBe(false);
    expect(o.reason).toBe("no-start");
    expect(played(o)).toBe(false);
  });

  it("started but never ended -> timeout, reported as started", async () => {
    use(fakeSynth(() => ({ startAt: 300 })));
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(TIMING.endMaxMs + 1000);
    const o = await p;
    expect(o).toMatchObject({ result: "timeout", started: true });
    expect(played(o)).toBe(true);
  });

  it("engine error -> failed", async () => {
    use(fakeSynth(() => ({ errorAt: 200, error: "synthesis-failed" })));
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(500);
    expect(await p).toMatchObject({ result: "failed", started: false, reason: "synthesis-failed" });
  });

  it("an instant end with no start (missing voice) -> failed", async () => {
    use(fakeSynth(() => ({ endAt: 5 }), []));
    const p = speak("बरोबर आहे का?", "mr");
    await vi.advanceTimersByTimeAsync(50);
    expect(await p).toMatchObject({ result: "failed", started: false, reason: "no-voice" });
  });

  it("missing voice that never starts -> failed with reason no-voice", async () => {
    use(fakeSynth(() => ({}), []));
    const p = speak("बरोबर आहे का?", "mr");
    await vi.advanceTimersByTimeAsync(TIMING.browserStartMs + 100);
    expect(await p).toMatchObject({ result: "failed", reason: "no-voice" });
  });

  it("muted -> nothing is spoken", async () => {
    const s = fakeSynth(() => ({ startAt: 1, endAt: 10 }));
    use(s);
    setMuted(true);
    expect(await speak("सही है?", "hi")).toMatchObject({ result: "muted", started: false });
    expect(s.spoken.length).toBe(0);
  });

  it("mute DURING speech interrupts it", async () => {
    use(fakeSynth(() => ({ startAt: 100, endAt: 4000 })));
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(500);
    setMuted(true);
    expect(await p).toMatchObject({ result: "interrupted", started: true });
  });

  it("replay (a new speak) interrupts the reply that is playing", async () => {
    use(fakeSynth(() => ({ startAt: 100, endAt: 3000 })));
    const first = speak("पहला", "hi");
    await vi.advanceTimersByTimeAsync(500);
    const second = speak("दूसरा", "hi");
    expect(await first).toMatchObject({ result: "interrupted" });
    await vi.advanceTimersByTimeAsync(3500);
    expect(await second).toMatchObject({ result: "finished" });
  });

  it("a network voice that never starts falls back to an offline voice once", async () => {
    const s = fakeSynth((u) => ((u.voice as SpeechSynthesisVoice)?.localService ? { startAt: 100, endAt: 1500 } : {}), [HINDI, LOCAL]);
    use(s);
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(TIMING.browserStartMs + 2000);
    const o = await p;
    expect(o.result).toBe("finished");
    expect((s.spoken[1].voice as SpeechSynthesisVoice).name).toBe("Offline Hindi");
  });

  it("offline: prefers the offline voice straight away", async () => {
    const s = fakeSynth(() => ({ startAt: 100, endAt: 1000 }), [HINDI, LOCAL]);
    use(s, false);
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(1500);
    await p;
    expect((s.spoken[0].voice as SpeechSynthesisVoice).name).toBe("Offline Hindi");
  });
});

describe("cloud voice (Sarvam) safety", () => {
  class FakeAudio {
    static made: string[] = [];
    duration = 2;
    onplaying: (() => void) | null = null;
    onended: (() => void) | null = null;
    onerror: (() => void) | null = null;
    onloadedmetadata: (() => void) | null = null;
    constructor(public src: string) { FakeAudio.made.push(src); }
    play() { setTimeout(() => this.onplaying?.(), 50); setTimeout(() => this.onended?.(), 2050); return Promise.resolve(); }
    pause() { /* noop */ }
  }
  beforeEach(() => { FakeAudio.made = []; });

  it("a slow cloud reply for an OLD turn never plays over the newer turn", async () => {
    use(fakeSynth(() => ({ startAt: 100, endAt: 1000 })));
    _setSpeechEnv({ Audio: FakeAudio as never });
    setCloudVoice((text) => new Promise((res) => setTimeout(() => res(text === "old" ? "data:old" : null), text === "old" ? 5000 : 10)));
    const old = speak("old", "hi");
    await vi.advanceTimersByTimeAsync(1000);
    const newer = speak("new", "hi"); // cloud returns null quickly -> browser voice
    await vi.advanceTimersByTimeAsync(6000);
    expect(await old).toMatchObject({ result: "interrupted" });
    expect(await newer).toMatchObject({ result: "finished", engine: "browser" });
    expect(FakeAudio.made).not.toContain("data:old");
  });

  it("a hung cloud request is cut off and the browser voice speaks", async () => {
    use(fakeSynth(() => ({ startAt: 100, endAt: 1000 })));
    _setSpeechEnv({ Audio: FakeAudio as never });
    setCloudVoice((_t, _l, signal) => new Promise((_res, rej) => signal.addEventListener("abort", () => rej(new Error("aborted")))));
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(TIMING.cloudFetchMs + 1500);
    expect(await p).toMatchObject({ result: "finished", engine: "browser" });
  });

  it("cloud audio plays through the same stoppable path", async () => {
    use(fakeSynth(() => ({ startAt: 100, endAt: 1000 })));
    _setSpeechEnv({ Audio: FakeAudio as never });
    setCloudVoice(async () => "data:ok");
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(300);
    stopSpeaking(); // e.g. she taps the mic
    expect(await p).toMatchObject({ result: "interrupted", engine: "cloud", started: true });
  });
});
