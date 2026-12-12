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

  it("an amount alone never moves the reply to English", () => {
    expect(spokenLanguage("5000", "en", "hi")).toBe("hi");
    expect(spokenLanguage("₹500", "en", "mr")).toBe("mr");
    expect(spokenLanguage("500 rupees", "en", "hi")).toBe("hi");
    expect(spokenLanguage("paanch hazaar", "en", "hi")).toBe("hi");
    expect(spokenLanguage("500 paid", "en", "hi")).toBe("hi");
    expect(spokenLanguage("Ramesh 1000", "en", "te")).toBe("te");
    expect(spokenLanguage("I gave 1000 rupees rent to Ramesh", "en", "hi")).toBe("en");
  });

  it("names and numbers alone: what Sarvam heard, else the last language", () => {
    expect(spokenLanguage("Sharma ji 500", "mr", "hi")).toBe("mr");
    expect(spokenLanguage("Sharma ji 500", undefined, "en")).toBe("en");
    expect(spokenLanguage("", "hi", "en")).toBe("hi");
  });

  it("sticky: after Kannada, Tamil or Telugu, loanwords and names never switch to English", () => {
    expect(spokenLanguage("Sharma advance received", undefined, "kn")).toBe("kn");
    expect(spokenLanguage("Sharma 500 paid", "en", "kn")).toBe("kn");
    expect(spokenLanguage("ok", "en", "kn")).toBe("kn");
    expect(spokenLanguage("houdu", "en", "kn")).toBe("kn");
    expect(spokenLanguage("illa", undefined, "kn")).toBe("kn");
    expect(spokenLanguage("aama", "en", "ta")).toBe("ta");
    expect(spokenLanguage("avunu", undefined, "te")).toBe("te");
    expect(spokenLanguage("", "en", "kn")).toBe("kn");
    expect(spokenLanguage("Sharma ji 500", "hi", "kn")).toBe("kn");
  });

  it("sticky: Kannada letters with English words in Latin letters are Kannada", () => {
    expect(spokenLanguage("Sharma ಮನೆ advance ಕೊಟ್ಟರು", undefined, "hi")).toBe("kn");
    expect(spokenLanguage("Sharma salary ಬಂತು", "en", "en")).toBe("kn");
    expect(spokenLanguage("Mehta வீட்டில் sweeping முடிந்தது", undefined, "kn")).toBe("ta");
  });

  it("a short yes / save / cancel never changes the language (or the voice)", () => {
    expect(spokenLanguage("save it", undefined, "hi")).toBe("hi");
    expect(spokenLanguage("ok done", "en", "hi")).toBe("hi");
    expect(spokenLanguage("सेव इट", "hi", "kn")).toBe("kn");
    expect(spokenLanguage("likh do", undefined, "kn")).toBe("kn");
    expect(spokenLanguage("mat likho", undefined, "ta")).toBe("ta");
    expect(spokenLanguage("save it", undefined, "mr")).toBe("mr");
  });

  it("a clear sentence in another language does switch", () => {
    expect(spokenLanguage("How much does Sharma owe me this month?", undefined, "kn")).toBe("en");
    expect(spokenLanguage("Sharma ji ke yahan aaj kaam ho gaya", undefined, "kn")).toBe("hi");
    expect(spokenLanguage("शर्मा जी से कितना मिला", undefined, "kn")).toBe("hi");
    // short Hinglish: two Hindi grammar words are enough (they are never Kannada loanwords)
    expect(spokenLanguage("Suresh ne 400 liye", undefined, "kn")).toBe("hi");
    expect(spokenLanguage("Ramesh ko 500 dene hai", undefined, "ta")).toBe("hi");
    expect(spokenLanguage("Sharma advance ok", undefined, "kn")).toBe("kn"); // English loanwords: not enough
    expect(spokenLanguage("ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕೆಲಸ ಆಯ್ತು", undefined, "en")).toBe("kn");
    expect(spokenLanguage("శర్మ ఇంట్లో పని అయింది", undefined, "kn")).toBe("te");
  });

  it("Sarvam's codes", () => {
    expect(fromSarvamLang("mr-IN")).toBe("mr");
    expect(fromSarvamLang("en-IN")).toBe("en");
    expect(fromSarvamLang("ta-IN")).toBe("ta");
    expect(fromSarvamLang("bn-IN")).toBeUndefined();
    expect(fromSarvamLang(null)).toBeUndefined();
  });
});
