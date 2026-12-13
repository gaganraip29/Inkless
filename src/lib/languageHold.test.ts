// The language she chose holds: words in another language never switch it; only her choice does.
import "fake-indexeddb/auto";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { useConversation } from "../useConversation";
import { agentPlan, agentPrompt, type AgentState } from "./agent";
import { db } from "./db";
import { finishTrial, trialReply } from "./lab";
import { readReplyLock, writeReplyLock } from "./replyLang";
import type { ScreenLang } from "./types";

vi.mock("./agent", async (original) => ({ ...await original<typeof import("./agent")>(), agentPlan: vi.fn() }));
vi.mock("./upgrades", async (original) => ({ ...await original<typeof import("./upgrades")>(), getKeys: async () => ({ sarvam: "test" }) }));
vi.mock("./speech", async (original) => ({
  ...await original<typeof import("./speech")>(), stopSpeaking: vi.fn(), speak: async () => ({ result: "muted", started: false, engine: null }),
}));
vi.mock("./lab", async (original) => ({
  ...await original<typeof import("./lab")>(), beginTrial: () => "test", finishTrial: vi.fn(), trialReply: vi.fn(),
}));

const store = new Map<string, string>();
vi.stubGlobal("localStorage", { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) });

function conversation(spoken: ScreenLang) {
  const setSpoken = vi.fn();
  let convo!: ReturnType<typeof useConversation>;
  function Harness() {
    convo = useConversation(spoken, [], "language-test", { setSpoken, navigate: vi.fn() });
    return null;
  }
  renderToStaticMarkup(createElement(Harness));
  async function hear(words: string, heard?: ScreenLang) {
    vi.mocked(finishTrial).mockClear();
    convo.submitVoice(words, { heard });
    await vi.waitFor(() => expect(finishTrial).toHaveBeenCalledOnce());
  }
  return { convo, hear, setSpoken };
}

/** The language the AI was told to answer in, on its last call. */
const askedIn = () => (vi.mocked(agentPlan).mock.calls.at(-1)!.find((a) => !!a && typeof a === "object" && "lang" in a) as AgentState | undefined)?.lang;

beforeEach(async () => {
  store.clear();
  vi.clearAllMocks();
  vi.mocked(agentPlan).mockReset().mockResolvedValue({ actions: [{ tool: "open_page", page: "people", party: null }], ms: 1 });
  await db.events.clear();
});

describe("her chosen language holds", () => {
  it("is on unless she turns it off", () => {
    expect(readReplyLock()).toBe(true);
    writeReplyLock(false);
    expect(readReplyLock()).toBe(false);
  });

  it.each([
    ["ನನ್ನ ಗ್ರಾಹಕರ ಪುಟ ತೋರಿಸು ಈಗಲೇ", "kn"],
    ["मेरे ग्राहक वाला पन्ना अभी दिखाओ", "hi"],
  ] as const)("does not switch for words in another language (%s)", async (words, heard) => {
    const { convo, hear, setSpoken } = conversation("en");
    await hear(words, heard);
    expect(askedIn()).toBe("en");
    expect(convo.answerIn(heard)).toBe("en"); // the call back about a kept note uses this too
    expect(setSpoken).not.toHaveBeenCalled();
  });

  it("switches when she asks, saves it, and stays there", async () => {
    const { convo, hear, setSpoken } = conversation("en");
    await hear("kannada mein bolo");
    expect(setSpoken).toHaveBeenCalledWith("kn");
    await hear("show me my customers page right now", "en");
    expect(askedIn()).toBe("kn");
    expect(convo.answerIn("en")).toBe("kn");
    expect(vi.mocked(trialReply)).toHaveBeenCalled();
  });

  it("follows the sentence only when she has turned it off", async () => {
    writeReplyLock(false);
    const { convo, hear } = conversation("en");
    await hear("ನನ್ನ ಗ್ರಾಹಕರ ಪುಟ ತೋರಿಸು ಈಗಲೇ", "kn");
    expect(askedIn()).toBe("kn");
    expect(convo.answerIn("ta")).toBe("ta");
  });

  it("tells the AI not to change it by itself", async () => {
    const { hear } = conversation("kn");
    await hear("show me my customers page right now", "en");
    const state = vi.mocked(agentPlan).mock.calls.at(-1)!.find((x) => !!x && typeof x === "object" && "lang" in x) as AgentState;
    expect(agentPrompt(state)).toContain("She is speaking Kannada");
    expect(agentPrompt(state)).toContain("in that language only");
  });
});
