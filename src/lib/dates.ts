import type { ScreenLang } from "./types";
import { getExtra } from "./extraLang";
// Step 5 of the keyless parser: resolve the date word; none means today (FR-08).
// "kal" is read as YESTERDAY when logging (you log what already happened).
import { normalize, tokenSays } from "./normalize";
import { findNumbers } from "./numbers";

export function iso(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function fromIso(s: string): Date {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function addDays(d: Date, n: number): Date {
  const x = new Date(d.getFullYear(), d.getMonth(), d.getDate());
  x.setDate(x.getDate() + n);
  return x;
}

export function monthKey(d: Date | string): string {
  const s = typeof d === "string" ? d : iso(d);
  return s.slice(0, 7);
}

const W = (words: string[]) => words.map((w) => normalize(w));

const OFFSETS: [string[], number][] = [
  [W(["aaj", "aj", "today", "aaj ke din", "आज", "ಇವತ್ತು", "ಇಂದು", "இன்று", "இன்னைக்கு", "இன்றைக்கு", "ఈరోజు", "ఇవాళ", "ఇవ్వాళ", "నేడు"]), 0],
  [W(["kal", "kall", "yesterday", "kaal", "कल", "काल", "ನಿನ್ನೆ", "நேற்று", "நேத்து", "நேத்திக்கு", "నిన్న"]), -1],
  [W(["parson", "parso", "parsun", "parva", "parwa", "day before yesterday", "परसों", "परसो", "परवा", "परवाच", "ಮೊನ್ನೆ", "முந்தாநாள்", "முந்தாநேத்து", "మొన్న"]), -2],
  [W(["narson", "नरसों", "तेरवा"]), -3],
];

// 0 = Sunday
const WEEKDAYS: [string[], number][] = [
  [W(["ravivar", "raviwar", "itvaar", "itwar", "itwaar", "sunday", "रविवार", "इतवार", "आइतवार", "ಭಾನುವಾರ", "ஞாயிறு", "ஞாயிற்றுக்கிழமை", "ఆదివారం"]), 0],
  [W(["somvar", "somwar", "monday", "सोमवार", "ಸೋಮವಾರ", "திங்கள்", "திங்கட்கிழமை", "సోమవారం"]), 1],
  [W(["mangalvar", "mangalwar", "mangal", "tuesday", "मंगलवार", "मंगळवार", "ಮಂಗಳವಾರ", "செவ்வாய்", "செவ்வாய்க்கிழமை", "మంగళవారం"]), 2],
  [W(["budhvar", "budhwar", "budh", "wednesday", "बुधवार", "ಬುಧವಾರ", "புதன்", "புதன்கிழமை", "బుధవారం"]), 3],
  [W(["guruvar", "guruwar", "brihaspativar", "veervar", "thursday", "गुरुवार", "गुरूवार", "बृहस्पतिवार", "वीरवार", "ಗುರುವಾರ", "வியாழன்", "வியாழக்கிழமை", "గురువారం"]), 4],
  [W(["shukravar", "shukrawar", "shukra", "friday", "शुक्रवार", "ಶುಕ್ರವಾರ", "வெள்ளி", "வெள்ளிக்கிழமை", "శుక్రవారం"]), 5],
  [W(["shanivar", "shaniwar", "shani", "saturday", "शनिवार", "ಶನಿವಾರ", "சனி", "சனிக்கிழமை", "శనివారం"]), 6],
];

const TARIKH = W(["tarikh", "taarikh", "tareekh", "tarik", "date", "तारीख", "तारीख़", "तारिख", "तारखेला", "तारीखला", "तारखेस", "ತಾರೀಖು", "ದಿನಾಂಕ", "தேதி", "తేదీ"]);

export interface DateHit {
  date: string;
  word: string | null; // which word set it (null = default today)
  tokenIdx: number[];
}

/** Resolve a date for a LOG entry. Returns today when no date word is present. */
export function resolveDate(text: string, today: Date): DateHit {
  const tokens = normalize(text).split(" ").filter(Boolean);
  // "15 tarikh" -> the 15th of this month (or last month if that is in the future)
  for (let i = 1; i < tokens.length; i++) {
    if (TARIKH.includes(tokens[i])) {
      const runs = findNumbers(tokens.slice(0, i));
      const r = runs[runs.length - 1];
      if (r && r.end === i - 1 && r.value >= 1 && r.value <= 31) {
        let d = new Date(today.getFullYear(), today.getMonth(), r.value);
        if (d > today) d = new Date(today.getFullYear(), today.getMonth() - 1, r.value);
        return { date: iso(d), word: tokens[i], tokenIdx: range(r.start, i) };
      }
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    for (const [words, off] of OFFSETS) {
      if (words.some((w) => tokenSays(tokens[i], w))) return { date: iso(addDays(today, off)), word: tokens[i], tokenIdx: [i] };
    }
  }
  for (let i = 0; i < tokens.length; i++) {
    for (const [words, wd] of WEEKDAYS) {
      if (words.some((w) => tokenSays(tokens[i], w))) {
        const back = (today.getDay() - wd + 7) % 7; // most recent such day, today counts
        return { date: iso(addDays(today, -back)), word: tokens[i], tokenIdx: [i] };
      }
    }
  }
  return { date: iso(today), word: null, tokenIdx: [] };
}

export function hasDateWord(text: string, today: Date): boolean {
  return resolveDate(text, today).word !== null;
}

function range(a: number, b: number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) out.push(i);
  return out;
}

const SOUTH_MONTHS = {
  kn: ["ಜನವರಿ", "ಫೆಬ್ರವರಿ", "ಮಾರ್ಚ್", "ಏಪ್ರಿಲ್", "ಮೇ", "ಜೂನ್", "ಜುಲೈ", "ಆಗಸ್ಟ್", "ಸೆಪ್ಟೆಂಬರ್", "ಅಕ್ಟೋಬರ್", "ನವೆಂಬರ್", "ಡಿಸೆಂಬರ್"],
  ta: ["ஜனவரி", "பிப்ரவரி", "மார்ச்", "ஏப்ரல்", "மே", "ஜூன்", "ஜூலை", "ஆகஸ்ட்", "செப்டம்பர்", "அக்டோபர்", "நவம்பர்", "டிசம்பர்"],
  te: ["జనవరి", "ఫిబ్రవరి", "మార్చి", "ఏప్రిల్", "మే", "జూన్", "జూలై", "ఆగస్టు", "సెప్టెంబర్", "అక్టోబర్", "నవంబర్", "డిసెంబర్"],
};
const MONTHS: string[][] = [
  ["january", "jan", "janvari", "जनवरी", "जानेवारी"],
  ["february", "feb", "farvari", "फरवरी", "फेब्रुवारी"],
  ["march", "maarch", "मार्च"],
  ["april", "aprail", "अप्रैल", "एप्रिल"],
  ["may", "मई"],
  ["june", "joon", "जून"],
  ["july", "julai", "जुलाई", "जुलै"],
  ["august", "agast", "अगस्त", "ऑगस्ट"],
  ["september", "sitambar", "सितंबर", "सितम्बर", "सप्टेंबर"],
  ["october", "aktubar", "अक्टूबर", "ऑक्टोबर"],
  ["november", "navambar", "नवंबर", "नवम्बर", "नोव्हेंबर"],
  ["december", "disambar", "दिसंबर", "दिसम्बर", "डिसेंबर"],
].map((names, m) => W([...names, SOUTH_MONTHS.kn[m], SOUTH_MONTHS.ta[m], SOUTH_MONTHS.te[m]]));

/** Month for a "kitna hua?" question: named month, "pichhle mahine", or the current month. */
export function resolveMonth(text: string, today: Date, prevMonthWords: string[]): string {
  const norm = ` ${normalize(text)} `;
  if (prevMonthWords.some((w) => norm.includes(` ${w} `))) {
    return monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1));
  }
  const tokens = norm.trim().split(" ");
  for (let m = 0; m < 12; m++) {
    if (tokens.some((t) => MONTHS[m].some((w) => tokenSays(t, w)))) {
      const year = m > today.getMonth() ? today.getFullYear() - 1 : today.getFullYear();
      return `${year}-${String(m + 1).padStart(2, "0")}`;
    }
  }
  return monthKey(today);
}

export const MONTH_NAMES = {
  en: ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"],
  hi: ["जनवरी", "फरवरी", "मार्च", "अप्रैल", "मई", "जून", "जुलाई", "अगस्त", "सितंबर", "अक्टूबर", "नवंबर", "दिसंबर"],
  mr: ["जानेवारी", "फेब्रुवारी", "मार्च", "एप्रिल", "मे", "जून", "जुलै", "ऑगस्ट", "सप्टेंबर", "ऑक्टोबर", "नोव्हेंबर", "डिसेंबर"],
  ...SOUTH_MONTHS,
} satisfies Record<ScreenLang, string[]>;

export function monthLabel(key: string, lang: ScreenLang): string {
  const [y, m] = key.split("-").map(Number);
  return `${MONTH_NAMES[lang][m - 1]} ${y}`;
}

/** A month for the SCREEN: in a screen-only language (Bengali, Gujarati…) it is written in that script. */
export function monthLabelUi(key: string, lang: ScreenLang): string {
  const x = getExtra();
  if (x && lang === "en") {
    const [y, m] = key.split("-").map(Number);
    try { return new Date(y, m - 1, 1).toLocaleDateString(`${x}-IN`, { month: "long", year: "numeric" }); } catch { /* old WebView */ }
  }
  // The Hinglish screen is written in Latin letters: "December 2026", never "दिसंबर 2026" (blueprint §16 risk 6).
  // Spoken Hindi and messages in Hindi keep monthLabel's Devanagari.
  return monthLabel(key, lang === "hi" ? "en" : lang);
}
