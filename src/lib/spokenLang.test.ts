import { describe, expect, it } from "vitest";
import { fromSarvamLang, spokenLanguage } from "./spokenLang";

describe("the app answers in the language she spoke", () => {
  it("Devanagari: Hindi or Marathi by the words", () => {
    expect(spokenLanguage("शर्मा जी के यहाँ आज झाड़ू बर्तन हो गया", undefined, "mr")).toBe("hi");
    expect(spokenLanguage("शर्मा काकूंकडे आज झाडू भांडी झाली", undefined, "hi")).toBe("mr");
    expect(spokenLanguage("शर्मा जी से कितना मिला", undefined, "mr")).toBe("hi");
    expect(spokenLanguage("मेहता काकूंकडून किती पैसे मिळाले", undefined, "hi")).toBe("mr");
  });

  it("Latin letters: English, Hinglish or Marathi", () => {
    expect(spokenLanguage("How much does Sharma ji owe me?", undefined, "hi")).toBe("en");
    expect(spokenLanguage("Sharma ji, sweeping and dishes done", undefined, "hi")).toBe("en");
    expect(spokenLanguage("Sharmaji gave me 300 rupees advance today.", "en", "hi")).toBe("en");
    expect(spokenLanguage("Sharma ji ke yahan aaj jhaadu bartan ho gaya", "en", "en")).toBe("hi");
    expect(spokenLanguage("sharma ji se 300 advance mila", undefined, "en")).toBe("hi");
    expect(spokenLanguage("sharma kaku kade zadu bhandi zali", undefined, "hi")).toBe("mr");
  });

  it("a bare yes / no keeps the language of the conversation", () => {
    expect(spokenLanguage("haan", "hi", "mr")).toBe("mr");
    expect(spokenLanguage("ok", "en", "hi")).toBe("hi");
    expect(spokenLanguage("हो", "mr", "en")).toBe("en");
    expect(spokenLanguage("yes", undefined, "en")).toBe("en");
  });

  it("names and numbers alone: what Sarvam heard, else the last language", () => {
    expect(spokenLanguage("Sharma ji 500", "mr", "hi")).toBe("mr");
    expect(spokenLanguage("Sharma ji 500", undefined, "en")).toBe("en");
    expect(spokenLanguage("", "hi", "en")).toBe("hi");
  });

  it("Sarvam's codes", () => {
    expect(fromSarvamLang("mr-IN")).toBe("mr");
    expect(fromSarvamLang("en-IN")).toBe("en");
    expect(fromSarvamLang("ta-IN")).toBe("ta");
    expect(fromSarvamLang("bn-IN")).toBeUndefined();
    expect(fromSarvamLang(null)).toBeUndefined();
  });
});
