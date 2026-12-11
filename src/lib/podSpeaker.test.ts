// Echo Pod speaker: reply clips go to the pod when its speaker is on, fall back to the phone if the pod can't
// start, and stop like any other reply. (Playback STATE only; whether it sounded right needs the real pod.)
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { _setSpeechEnv, setCloudVoice, setMuted, setPodSink, speak, stopSpeaking, type PodSink } from "./speech";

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

function fakePod(result: "played" | "failed" | "never", startAfter = 100, playMs = 1500) {
  const pod = {
    played: [] as string[],
    stops: 0,
    sink: null as unknown as PodSink,
  };
  pod.sink = {
    play(src, onStart) {
      pod.played.push(src);
      if (result === "failed") return new Promise((res) => setTimeout(() => res("failed"), startAfter));
      return new Promise((res) => {
        const t1 = setTimeout(onStart, startAfter);
        const t2 = result === "played" ? setTimeout(() => res("played"), startAfter + playMs) : undefined;
        stopHook = () => { clearTimeout(t1); clearTimeout(t2); res("stopped"); };
      });
    },
    stop() { pod.stops++; stopHook?.(); },
  };
  let stopHook: (() => void) | undefined;
  return pod;
}

beforeEach(() => {
  vi.useFakeTimers();
  setMuted(false);
  FakeAudio.made = [];
  _setSpeechEnv({ synth: null, Utterance: null, Audio: FakeAudio as never, online: () => true });
  setCloudVoice(async () => "data:reply");
});
afterEach(() => {
  stopSpeaking();
  setPodSink(null);
  setCloudVoice(null);
  vi.useRealTimers();
});

describe("Echo Pod speaker", () => {
  it("plays the reply on the pod, not the phone", async () => {
    const pod = fakePod("played");
    setPodSink(pod.sink);
    const onStart = vi.fn();
    const p = speak("सही है?", "hi", { onStart });
    await vi.advanceTimersByTimeAsync(2000);
    expect(await p).toMatchObject({ result: "finished", started: true, engine: "cloud" });
    expect(pod.played).toEqual(["data:reply"]);
    expect(FakeAudio.made).toEqual([]);
    expect(onStart).toHaveBeenCalledTimes(1);
  });

  it("falls back to the phone when the pod can't start the clip", async () => {
    const pod = fakePod("failed");
    setPodSink(pod.sink);
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toMatchObject({ result: "finished", engine: "cloud" });
    expect(pod.played).toEqual(["data:reply"]);
    expect(FakeAudio.made).toEqual(["data:reply"]);
  });

  it("stopping (mic tap, newer reply) stops the pod too", async () => {
    const pod = fakePod("never");
    setPodSink(pod.sink);
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(300);
    stopSpeaking();
    expect(await p).toMatchObject({ result: "interrupted", started: true });
    expect(pod.stops).toBeGreaterThan(0);
    expect(FakeAudio.made).toEqual([]);
  });

  it("speaker off: the phone plays as before", async () => {
    setPodSink(null);
    const p = speak("सही है?", "hi");
    await vi.advanceTimersByTimeAsync(3000);
    expect(await p).toMatchObject({ result: "finished", engine: "cloud" });
    expect(FakeAudio.made).toEqual(["data:reply"]);
  });
});
