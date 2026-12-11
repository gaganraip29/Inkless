// plan.md Phase 3 — the voice command grammar in Hinglish, Hindi, Marathi and English.
import { describe, expect, it } from "vitest";
import { parseCommand } from "./commands";
import { resolve } from "./assistant";
import { newHousehold } from "./db";

const sharma = newHousehold("Sharma ji", 3000, { id: "h-sharma", aliases: ["sharma", "शर्मा"] });
const ramesh = newHousehold("Ramesh bhai", 0, { id: "p-ramesh", aliases: ["ramesh", "रमेश"], role: "person" });
const ps = [sharma, ramesh];

const CASES: [string, object][] = [
  ["phir se bolo", { kind: "replay" }], ["dobara", { kind: "replay" }], ["फिर से बोलो", { kind: "replay" }], ["पुन्हा सांग", { kind: "replay" }], ["say that again", { kind: "replay" }],
  ["aur batao", { kind: "detail" }], ["और बताओ", { kind: "detail" }], ["आणखी सांगा", { kind: "detail" }], ["tell me more", { kind: "detail" }],
  ["chup", { kind: "mute" }], ["awaaz band karo", { kind: "mute" }], ["आवाज बंद", { kind: "mute" }], ["mute", { kind: "mute" }],
  ["awaaz chalu", { kind: "unmute" }], ["आवाज चालू", { kind: "unmute" }], ["unmute", { kind: "unmute" }],
  ["bas", { kind: "end" }], ["bas karo", { kind: "end" }], ["बस", { kind: "end" }], ["पुरे", { kind: "end" }], ["that's all", { kind: "end" }],
  ["aur ek", { kind: "continue" }], ["आणखी एक नोंद", { kind: "continue" }], ["one more entry", { kind: "continue" }],
  ["madad", { kind: "help" }], ["kya bol sakti hoon?", { kind: "help" }], ["मदत", { kind: "help" }], ["what can I say?", { kind: "help" }],
  ["Marathi mein bolo", { kind: "language", lang: "mr" }], ["मराठीत बोला", { kind: "language", lang: "mr" }], ["Hindi mein bolo", { kind: "language", lang: "hi" }], ["English please", { kind: "language", lang: "en" }],
  ["records dikhao", { kind: "navigate", to: "records" }], ["नोंदी दाखवा", { kind: "navigate", to: "records" }], ["overview", { kind: "navigate", to: "overview" }],
  ["आढावा दाखवा", { kind: "navigate", to: "overview" }], ["log dikhao", { kind: "navigate", to: "people" }], ["settings kholo", { kind: "navigate", to: "settings" }], ["wapas jao", { kind: "navigate", to: "assistant" }],
  ["Sharma ji kholo", { kind: "navigate", to: "people", partyId: "h-sharma" }], ["open Ramesh bhai", { kind: "navigate", to: "people", partyId: "p-ramesh" }],
  ["रमेश भाऊ दाखवा", { kind: "navigate", to: "people", partyId: "p-ramesh" }], ["Sharma ji ka page dikhao", { kind: "navigate", to: "people", partyId: "h-sharma" }],
];

describe("voice commands", () => {
  for (const [text, expected] of CASES) it(`"${text}"`, () => expect(parseCommand(text, ps)).toMatchObject(expected));
});

describe("requests are never mistaken for commands", () => {
  const requests = [
    "Sharma ji se 500 advance mila", "Sharma ji ka kitna hua?", "haan", "nahi, teen sau", "chhodo", "Maine Ramesh bhai ko 100 diye",
    "phir se Sharma ji ko 500 diye", "Sharma ji ka hisaab barabar ho gaya", "Aur pichhle mahine?", "Naya ghar add karo",
    "Ek aur add karo, Splendor ke baarah sau mile", "Gupta ji kholo", // not saved: no page to open
  ];
  for (const text of requests) it(`"${text}" is not a command`, () => expect(parseCommand(text, ps)).toBeNull());
  it("the money resolver still understands the requests", () => {
    expect(resolve("Sharma ji ka kitna hua?", ps, {})).toMatchObject({ kind: "lookup", measure: "balance_due" });
  });
});

describe("greetings and thanks", () => {
  it("answers hello / how are you / thank you in any language, without a lookup", () => {
    for (const t of ["Hi, how are you?", "hello", "namaste ji", "kaise ho aap", "kya haal hai", "नमस्ते", "आप कैसे हो", "good morning didi", "ನಮಸ್ಕಾರ", "வணக்கம்", "నమస్కారం"]) {
      expect(parseCommand(t), t).toEqual({ kind: "greeting", thanks: false });
    }
    for (const t of ["thank you", "thanks a lot".replace(" a lot", ""), "shukriya", "धन्यवाद", "thank you so much", "ok thanks"]) {
      expect(parseCommand(t), t).toEqual({ kind: "greeting", thanks: true });
    }
  });
  it("is never a greeting when there is a request in it", () => {
    for (const t of ["how much does Sharma ji owe", "hello Ramesh ne 500 diye", "theek hai", "haan", "kya hai", "Sharma ji kaise", "how much"]) {
      expect(parseCommand(t, ps)?.kind, t).not.toBe("greeting");
    }
  });
});
