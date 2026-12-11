// plan.md Phase 2 — spoken reply quality: exact amounts, short sentences, direction verbs, zero vs nothing.
import { describe, expect, it } from "vitest";
import { formatINR, parseAmount, spokenNumber } from "./numbers";
import { prosody } from "./replies";
import { SAMPLES } from "./replies/samples";
import { parseUtterance } from "./parser";
import { entryReadBack } from "./replies";
import type { Lang, ScreenLang } from "./types";

const LANGS: ScreenLang[] = ["en", "hi", "mr", "kn", "ta", "te"];
const UNIT: Record<ScreenLang, string> = { en: "rupees", hi: "रुपये", mr: "रुपये", kn: "ರೂಪಾಯಿ", ta: "ரூபாய்", te: "రూపాయలు" };
const words = (s: string) => s.split(/\s+/).filter((w) => /[\p{L}\p{N}₹]/u.test(w)).length;
const DIRECTION: Record<"in" | "out" | "owed", Record<ScreenLang, RegExp>> = {
  in: { en: /\b(gave you|paid you|got|received|paid this month)\b/i, hi: /मिला|मिली/, mr: /मिळाली|मिळाला|मिळाले/, kn: /ಸಿಕ್ಕ|ಬಂದ/, ta: /கிடைத்த|வந்த/, te: /వచ్చ/ },
  out: { en: /\byou paid\b/i, hi: /दिए/, mr: /दिले/, kn: /ಕೊಟ್ಟ/, ta: /கொடுத்த/, te: /ఇచ్చ/ },
  owed: { en: /\byou owe\b/i, hi: /देना है/, mr: /द्यायचे आहेत/, kn: /ಕೊಡಬೇಕು/, ta: /கொடுக்க வேண்டும்/, te: /ఇవ్వాలి/ },
};
const DAY: Record<ScreenLang, RegExp> = { en: /\b(today|yesterday|on \d+)\b/i, hi: /आज|कल|को/, mr: /आज|काल|ला/, kn: /ಇವತ್ತು|ನಿನ್ನೆ|ರಂದು/, ta: /இன்று|நேற்று|அன்று/, te: /ఈరోజు|నిన్న|\d+న/ };
const ZERO: Record<ScreenLang, string> = { en: "zero rupees", hi: "ज़ीरो रुपये", mr: "शून्य रुपये", kn: "0 ರೂಪಾಯಿ", ta: "0 ரூபாய்", te: "0 రూపాయలు" };

describe("every reply template × 6 languages", () => {
  const speechLengths: number[] = [];
  for (const s of SAMPLES) {
    for (const l of LANGS) {
      it(`${s.id} [${l}]`, () => {
        const ph = s.phrase(l)(l as Lang);
        // Exact money: digits on screen, the amount in words when spoken.
        for (const n of s.amounts) {
          expect(ph.display).toContain(`₹${formatINR(n)}`);
          expect(ph.speech.toLowerCase()).toContain(`${spokenNumber(n, l)} ${UNIT[l]}`);
        }
        if (s.zero) expect(ph.speech).toContain(ZERO[l]);
        if (s.none) {
          expect(ph.display).not.toMatch(/₹\s?0\b/);
          expect(ph.speech).not.toContain(ZERO[l]);
        }
        // Short: ≤ 20 words on screen and in speech.
        expect(words(ph.speech)).toBeLessThanOrEqual(20);
        expect(words(ph.display)).toBeLessThanOrEqual(20);
        speechLengths.push(words(ph.speech));
        // Direction as a verb, and never "ke paas" (it can mean the other person holds the money).
        if (s.direction) expect(ph.speech).toMatch(DIRECTION[s.direction][l]);
        if (s.day) expect(ph.speech).toMatch(DAY[l]);
        expect(`${ph.display} ${ph.speech}`).not.toMatch(/ke paas|के पास|कडे आहेत/);
        // Speech is clean for the voice: no dashes, ends with punctuation, speech language set.
        expect(ph.speech).not.toMatch(/[—–]/);
        expect(ph.speech).toMatch(/[.?!।]$/);
        expect(ph.speechLang).toBe(l);
        // Hinglish on screen is Latin script; Hindi speech is Devanagari.
        if (l === "hi") {
          expect(ph.display).not.toMatch(/[ऀ-ॿ]/);
          expect(ph.speech).toMatch(/[ऀ-ॿ]/);
        }
        // Kannada, Tamil and Telugu: their own script on screen and in speech, never Devanagari.
        const script = { kn: /[ಀ-೿]/, ta: /[஀-௿]/, te: /[ఀ-౿]/ }[l as "kn" | "ta" | "te"];
        if (script) {
          expect(ph.speech).toMatch(script);
          expect(ph.display).toMatch(script);
          expect(`${ph.display} ${ph.speech}`).not.toMatch(/[ऀ-ॿ]/);
        }
      });
    }
  }
  it("typical reply is ≤ 12 words (median across all templates and languages)", () => {
    const all = SAMPLES.flatMap((s) => LANGS.map((l) => words(s.phrase(l)(l as Lang).speech))).sort((a, b) => a - b);
    expect(all[Math.floor(all.length / 2)]).toBeLessThanOrEqual(12);
  });
});

describe("the brief's examples", () => {
  const sharma = SAMPLES[0];
  it("'Sharma ji ke paas aaj mujhe 500 advance mila' is read back with direction and day", async () => {
    const { newHousehold } = await import("./db");
    const h = newHousehold("Sharma ji", 3000, { id: "h-sharma", aliases: ["sharma", "शर्मा"] });
    const today = new Date(2026, 10, 29);
    const d = parseUtterance("Sharma ji ke paas aaj mujhe 500 advance mila", { households: [h], today }).draft!;
    const ph = entryReadBack(d, { h, name: "Sharma ji" }, today, "hi")("hi");
    expect(ph.display).toBe("Aaj Sharma ji se ₹500 advance mila — likh doon?");
    expect(ph.speech).toBe("आज शर्मा जी से, पांच सौ रुपये एडवांस मिला, लिख दूँ?".replace(", पांच", " पांच"));
    expect(ph.en).toBe("Sharma ji gave you an advance of ₹500 today — shall I save it?");
  });
  it("'you owe' says who pays, so it can't be heard the other way round", () => {
    const owe = SAMPLES.find((x) => x.id === "owe-read-back")!;
    expect(owe.phrase("hi")("hi").display).toMatch(/^Aapko .+ ko ₹800 dena hai/);
    expect(owe.phrase("hi")("hi").speech).toMatch(/^आपको /);
    expect(owe.phrase("hi")("hi").en).toMatch(/^You owe /);
    for (const [l, w] of [["mr", "तुम्हाला"], ["kn", "ನೀವು"], ["ta", "நீங்கள்"], ["te", "మీరు"]] as const) expect(owe.phrase(l)(l).display, l).toMatch(new RegExp(`^${w} `));
  });
  it("'Sharma ji का कितना हुआ' answers in one short sentence with the exact figure", () => {
    const ph = sharma.phrase("hi")("hi");
    expect(ph.display).toBe("Is mahine Sharma ji se ₹2,700 milna baaki hai.");
    expect(ph.en).toBe("Sharma ji still owes you ₹2,700 for this month.");
  });
});

describe("number speech (0 – 1,00,000)", () => {
  it("every number has words in all three languages", () => {
    for (let n = 0; n <= 100000; n++) for (const l of LANGS) {
      const w = spokenNumber(n, l);
      if (!w || w.includes("undefined") || /\s{2,}/.test(w)) throw new Error(`${l} ${n}: "${w}"`);
    }
  });
  it("Hindi words round-trip through the app's own number parser", () => {
    const bad: string[] = [];
    for (let n = 1; n <= 100000; n += n < 2000 ? 1 : 37) if (parseAmount(spokenNumber(n, "hi")) !== n) bad.push(`${n}: ${spokenNumber(n, "hi")} -> ${parseAmount(spokenNumber(n, "hi"))}`);
    expect(bad.slice(0, 10)).toEqual([]);
  });
  it("Marathi hundreds use the -शे forms; zero is spoken, not skipped", () => {
    expect([200, 300, 500, 900].map((n) => spokenNumber(n, "mr"))).toEqual(["दोनशे", "तीनशे", "पाचशे", "नऊशे"]);
    expect(spokenNumber(100, "mr")).toBe("शंभर");
    expect(spokenNumber(1500, "mr")).toBe("एक हजार पाचशे");
    expect(spokenNumber(250, "mr")).toBe("दोनशे पन्नास");
    expect([spokenNumber(0, "hi"), spokenNumber(0, "mr"), spokenNumber(0, "en")]).toEqual(["ज़ीरो", "शून्य", "zero"]);
  });
  it("English and Hindi samples", () => {
    expect(spokenNumber(2700, "en")).toBe("two thousand seven hundred");
    expect(spokenNumber(100000, "en")).toBe("one lakh");
    expect(spokenNumber(2700, "hi")).toBe("दो हजार सात सौ");
    expect(spokenNumber(100000, "hi")).toBe("एक लाख");
  });
});

describe("voice control replies", () => {
  it("'Marathi mein bolo' is confirmed in Marathi, and every screen names Marathi", async () => {
    const { voice } = await import("./replies");
    const ph = voice.language("mr")("hi" as Lang);
    expect(ph.speechLang).toBe("mr");
    expect(ph.speech).toContain("मराठीत");
    expect(ph.en).toContain("Marathi");
    expect(ph.display).toContain("Marathi");
    expect(voice.language("en")("hi" as Lang).en).toContain("English");
  });
  it("'Tamil la pesu' is confirmed in Tamil script, and the English screen says Tamil", async () => {
    const { voice } = await import("./replies");
    for (const [l, word, name] of [["kn", "ಕನ್ನಡದಲ್ಲಿ", "Kannada"], ["ta", "தமிழில்", "Tamil"], ["te", "తెలుగులో", "Telugu"]] as const) {
      const ph = voice.language(l)(l);
      expect(ph.speechLang).toBe(l);
      expect(ph.speech).toContain(word);
      expect(ph.en).toContain(name);
    }
  });
});

describe("prosody", () => {
  it("turns dashes into pauses and always ends a sentence", () => {
    expect(prosody("Aaj Sharma ji se ₹500 advance mila — likh doon?", "hi")).toBe("Aaj Sharma ji se ₹500 advance mila, likh doon?");
    expect(prosody("Likh liya", "hi")).toBe("Likh liya।");
    expect(prosody("Saved", "en")).toBe("Saved.");
    expect(prosody("a  ,  b", "en")).toBe("A, b.");
    expect(prosody("three hundred rupees left", "en")).toBe("Three hundred rupees left.");
  });
});

describe("amounts written the Indian way (2026-12-11)", () => {
  it("1,00,000 is one lakh, not 1", () => {
    expect(parseAmount("1,00,000")).toBe(100000);
    expect(parseAmount("₹10,00,000 ka loan")).toBe(1000000);
    expect(parseAmount("10,000")).toBe(10000);
    expect(parseAmount("1,500 diye")).toBe(1500);
  });
});
