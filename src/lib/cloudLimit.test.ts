import { afterEach, describe, expect, it, vi } from "vitest";
import { _setCloudLimited, cloudLimited, nextIndiaMidnight, sarvamViaCloud } from "./cloud";

describe("Sarvam daily limit", () => {
  afterEach(() => { _setCloudLimited(false); vi.unstubAllGlobals(); });

  it("lasts until midnight India time", () => {
    // 8 pm in India on 11 Dec = 14:30 UTC; midnight in India = 18:30 UTC the same day
    expect(new Date(nextIndiaMidnight(Date.parse("2026-12-11T14:30:00Z"))).toISOString()).toBe("2026-12-11T18:30:00.000Z");
    // 1 am in India on 12 Dec = 19:30 UTC on 11 Dec; next midnight is 18:30 UTC on 12 Dec
    expect(new Date(nextIndiaMidnight(Date.parse("2026-12-11T19:30:00Z"))).toISOString()).toBe("2026-12-12T18:30:00.000Z");
  });

  it("once set, no call goes to the server", async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal("fetch", fetchSpy);
    _setCloudLimited(true);
    expect(cloudLimited()).toBe(true);
    await expect(sarvamViaCloud("speech-to-text", { method: "POST" })).rejects.toThrow("daily_limit");
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
