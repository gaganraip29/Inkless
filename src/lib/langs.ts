// The six languages the app reads and speaks, and the scripts they are written in.
//   en English · hi Hindi (Hinglish on screen, Devanagari in speech) · mr Marathi
//   kn Kannada · ta Tamil · te Telugu (each in its own script, on screen and in speech)
// Plus five screen-only languages (bn Bengali, gu Gujarati, pa Punjabi, ml Malayalam, or Odia): see extraLang.ts.
import type { ExtraLang, Lang, ScreenLang, UiChoice } from "./types";
import { EXTRA_LANGS, getExtra, isExtraLang } from "./extraLang";

export const SPOKEN_LANGS: Lang[] = ["hi", "mr", "kn", "ta", "te"];
/** What she can pick as "I mostly speak": the five Indian languages, and English. */
export const MOSTLY_SPOKEN: ScreenLang[] = [...SPOKEN_LANGS, "en"];
/** Records and Hindi/Marathi-only phrases need one of the five: for an English speaker that is Hindi, as before. */
export const homeLang = (l: ScreenLang): Lang => (l === "en" ? "hi" : l);
export const SCREEN_LANGS: ScreenLang[] = ["en", "hi", "mr", "kn", "ta", "te"];
/** Everything the language picker offers, in the order shown. */
export const UI_CHOICES: UiChoice[] = [...SCREEN_LANGS, ...EXTRA_LANGS];

export const isLang = (v: unknown): v is Lang => typeof v === "string" && (SPOKEN_LANGS as string[]).includes(v);
export const isScreenLang = (v: unknown): v is ScreenLang => v === "en" || isLang(v);
export const isUiChoice = (v: unknown): v is UiChoice => isScreenLang(v) || isExtraLang(v);
/** The core screen language behind a choice: a screen-only language falls back to English. */
export const baseOf = (c: UiChoice): ScreenLang => (isExtraLang(c) ? "en" : c);

/** Each picker choice in its own script, and in English (for the small line under it). */
export const CHOICE_NATIVE: Record<UiChoice, string> = {
  en: "English", hi: "Hinglish", mr: "मराठी", kn: "ಕನ್ನಡ", ta: "தமிழ்", te: "తెలుగు",
  bn: "বাংলা", gu: "ગુજરાતી", pa: "ਪੰਜਾਬੀ", ml: "മലയാളം", or: "ଓଡ଼ିଆ",
};
export const CHOICE_EN: Record<UiChoice, string> = {
  en: "English", hi: "Hindi in English letters", mr: "Marathi", kn: "Kannada", ta: "Tamil", te: "Telugu",
  bn: "Bengali", gu: "Gujarati", pa: "Punjabi", ml: "Malayalam", or: "Odia",
};
export const EXTRA_NAME_EN: Record<ExtraLang, string> = { bn: "Bengali", gu: "Gujarati", pa: "Punjabi", ml: "Malayalam", or: "Odia" };

/** The language's name in English, as said in an English sentence. */
export const LANG_NAME_EN: Record<ScreenLang, string> = { en: "English", hi: "Hindi", mr: "Marathi", kn: "Kannada", ta: "Tamil", te: "Telugu" };
/** The language's own name for itself. */
export const LANG_NAME_NATIVE: Record<ScreenLang, string> = { en: "English", hi: "हिंदी", mr: "मराठी", kn: "ಕನ್ನಡ", ta: "தமிழ்", te: "తెలుగు" };

/** Kannada, Tamil and Telugu: own script everywhere, no Hinglish-style Latin screen. */
export const isSouthern = (l: ScreenLang): l is "kn" | "ta" | "te" => l === "kn" || l === "ta" || l === "te";

// ---------------------------------------------------------------- scripts

const RANGES: [Lang, number, number][] = [
  ["kn", 0x0c80, 0x0cff],
  ["te", 0x0c00, 0x0c7f],
  ["ta", 0x0b80, 0x0bff],
];

/** The southern language whose script most of the letters are in (Kannada, Tamil or Telugu), if any. */
export function southernScript(text: string): "kn" | "ta" | "te" | undefined {
  const n: Record<string, number> = { kn: 0, ta: 0, te: 0 };
  let letters = 0;
  for (const ch of text) {
    const c = ch.codePointAt(0)!;
    if (/\p{L}|\p{M}/u.test(ch)) letters++;
    for (const [l, a, b] of RANGES) if (c >= a && c <= b) n[l]++;
  }
  const best = (Object.keys(n) as ("kn" | "ta" | "te")[]).sort((a, b) => n[b] - n[a])[0];
  return n[best] > 0 && n[best] >= letters / 2 ? best : undefined;
}

/** Locale for dates on screen: the Hinglish screen is Latin ("29 Nov"), every other one uses its own script. */
export const dateLocale = (l: ScreenLang): string => {
  const x = getExtra();
  if (x && l === "en") return `${x}-IN`; // a screen-only language: dates in its own script
  return l === "hi" || l === "en" ? "en-IN" : `${l}-IN`;
};

export const hasSouthernScript = (s: string): boolean => /[஀-௿ఀ-౿ಀ-೿]/.test(s);

// Devanagari → Kannada / Telugu is a fixed offset (the Unicode blocks are laid out in parallel);
// Tamil has no aspirated or voiced stops, so those fold to the plain letter (ख → க, द → த).
const TA_FOLD: Record<string, string> = {
  "ख": "क", "ग": "क", "घ": "क", "छ": "च", "झ": "ज", "ठ": "ट", "ड": "ट", "ढ": "ट", "थ": "त", "द": "त", "ध": "त",
  "फ": "प", "ब": "प", "भ": "प", "श": "ष", "ऋ": "रि", "ृ": "ि", "ऐ": "ऐ", "़": "", "ं": "ம", "ँ": "ம",
};

/** A name written in Devanagari, rewritten in the Kannada, Tamil or Telugu script ("शर्मा" → "ಶರ್ಮಾ"). */
export function fromDevanagari(deva: string, l: "kn" | "ta" | "te"): string {
  if (l === "ta") {
    let s = "";
    const chars = [...deva.normalize("NFD")];
    for (let i = 0; i < chars.length; i++) {
      const ch = chars[i];
      const folded = TA_FOLD[ch];
      if (folded !== undefined) {
        // anusvara before a consonant: ம is right before ப/ம, ன் elsewhere; at the end: ம்
        if (folded === "ம") { s += "ம்"; continue; }
        s += [...folded].map(shiftTa).join("");
        continue;
      }
      s += shiftTa(ch);
    }
    return s.normalize("NFC");
  }
  const off = l === "kn" ? 0x0c80 - 0x0900 : 0x0c00 - 0x0900;
  return [...deva.normalize("NFD")]
    .map((ch) => {
      const c = ch.codePointAt(0)!;
      if (c === 0x093c) return ""; // nukta: ज़ → ಜ
      return c >= 0x0900 && c <= 0x097f && c !== 0x0964 && c !== 0x0965 ? String.fromCodePoint(c + off) : ch;
    })
    .join("")
    .normalize("NFC");
}
function shiftTa(ch: string): string {
  const c = ch.codePointAt(0)!;
  if (c < 0x0900 || c > 0x097f || c === 0x0964 || c === 0x0965) return ch;
  const t = String.fromCodePoint(c + 0x0b80 - 0x0900);
  // a code point with no Tamil letter (unassigned in the block) keeps the Devanagari letter's sound as best it can
  return /\p{L}|\p{M}/u.test(t) ? t : ch;
}
