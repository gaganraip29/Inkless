// Phase 2: when money moved. Every money entry carries the day (date, as before) and, where known, the
// clock time (time, "HH:MM", 24-hour): the time she said ("kal shaam 5 baje") or, for today, the moment she
// confirmed it. created_at keeps when it was written down, so a late entry shows both.
import { iso } from "./dates";
import type { ScreenLang } from "./types";

const HM = /^([01]\d|2[0-3]):[0-5]\d$/;
export const validTime = (t: unknown): t is string => typeof t === "string" && HM.test(t);

export function hm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** The time to save: the one she said, else now if the entry is for today, else none (only the day is known). */
export function stampTime(date: string, said?: string | null, now = new Date()): string | undefined {
  if (validTime(said)) return said;
  return date === iso(now) ? hm(now) : undefined;
}

/** "4:35 pm" (Latin digits on every screen, as the amounts are). */
export function fmtTime(t: string): string {
  const [h, m] = t.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
}

/** The clock time of a saved row: its own time, else when it was written if that was the same day. */
export function timeOf(r: { date: string; time?: string; created_at?: string }): string | null {
  if (validTime(r.time)) return r.time;
  if (!r.created_at) return null;
  const c = new Date(r.created_at);
  return Number.isNaN(c.getTime()) || iso(c) !== r.date ? null : hm(c);
}

/** Written down later than it happened (another day, or more than an hour after the time she said). */
export function writtenLater(r: { date: string; time?: string; created_at?: string }): boolean {
  if (!r.created_at) return false;
  const c = new Date(r.created_at);
  if (Number.isNaN(c.getTime())) return false;
  if (iso(c) !== r.date) return true;
  if (!validTime(r.time)) return false;
  const [h, m] = r.time.split(":").map(Number);
  return c.getHours() * 60 + c.getMinutes() - (h * 60 + m) > 60;
}

// ---------------------------------------------------------------- reading a spoken time

const L = "[\\p{L}\\p{M}\\p{N}]";
const words = (xs: string[]) => xs.sort((a, b) => b.length - a.length).map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join("|");

/** Hour words, 1 to 12, in the six languages (and Hinglish). */
const HOURS: string[][] = [
  ["ek", "one", "एक", "ಒಂದು", "ஒன்று", "ஒரு", "ఒకటి", "ఒంటి"],
  ["do", "two", "दो", "दोन", "ಎರಡು", "இரண்டு", "ரெண்டு", "రెండు"],
  ["teen", "tin", "three", "तीन", "ಮೂರು", "மூன்று", "మూడు"],
  ["char", "chaar", "four", "चार", "ನಾಲ್ಕು", "நான்கு", "நாலு", "నాలుగు"],
  ["paanch", "panch", "five", "पाँच", "पांच", "पाच", "ಐದು", "ஐந்து", "అయిదు", "ఐదు"],
  ["chhe", "chhah", "chah", "che", "six", "छह", "छः", "छे", "सहा", "ಆರು", "ஆறு", "ఆరు"],
  ["saat", "seven", "सात", "ಏಳು", "ஏழு", "ఏడు"],
  ["aath", "eight", "आठ", "ಎಂಟು", "எட்டு", "ఎనిమిది"],
  ["nau", "nine", "नौ", "नऊ", "ಒಂಬತ್ತು", "ஒன்பது", "తొమ్మిది"],
  ["das", "ten", "दस", "दहा", "ಹತ್ತು", "பத்து", "పది"],
  ["gyarah", "gyara", "gyaarah", "eleven", "ग्यारह", "अकरा", "ಹನ್ನೊಂದು", "பதினொன்று", "పదకొండు"],
  ["barah", "bara", "baarah", "twelve", "बारह", "बारा", "ಹನ್ನೆರಡು", "பன்னிரண்டு", "పన్నెండు"],
];
const HOUR_OF = new Map<string, number>(HOURS.flatMap((ws, i) => ws.map((w) => [w, i + 1] as [string, number])));
const NUM = `\\d{1,2}|${words(HOURS.flat())}`;

/** "saade 5" = 5:30, "sawa 5" = 5:15, "paune 5" = 4:45; "dedh" = 1:30, "dhai" = 2:30. */
const FRAC: Record<string, number> = {
  saade: 30, sade: 30, saadhe: 30, "साढ़े": 30, "साढे": 30, "साडे": 30,
  sawa: 15, sava: 15, "सवा": 15, "सव्वा": 15,
  paune: -15, pone: -15, "पौने": -15, "पावणे": -15,
};
const WHOLE: Record<string, number> = { dedh: 90, dhai: 150, dhaai: 150, "डेढ़": 90, "डेढ": 90, "ढाई": 150, "दीड": 90, "अडीच": 150 };

const CLOCK = ["baje", "baja", "bajke", "bajey", "बजे", "बजकर", "वाजता", "वाजले", "वाजेपर्यंत", "o'clock", "oclock", "ಗಂಟೆಗೆ", "ಗಂಟೆ", "மணிக்கு", "மணி", "గంటలకు", "గంటకు", "గంటలు", "గంట"];
const AM = ["am", "a.m.", "a.m"];
const PM = ["pm", "p.m.", "p.m"];

type Part = "morning" | "noon" | "evening" | "night";
const PARTS: [Part, string[]][] = [
  ["morning", ["subah", "subha", "savere", "सुबह", "सवेरे", "सकाळी", "सकाळ", "morning", "ಬೆಳಿಗ್ಗೆ", "ಬೆಳಗ್ಗೆ", "காலை", "காலையில்", "ఉదయం", "పొద్దున"]],
  ["noon", ["dopahar", "dopehar", "dupahar", "दोपहर", "दुपारी", "दुपार", "afternoon", "ಮಧ್ಯಾಹ್ನ", "மதியம்", "மத்தியானம்", "మధ్యాహ్నం"]],
  ["evening", ["shaam", "sham", "शाम", "संध्याकाळी", "संध्याकाळ", "evening", "ಸಂಜೆ", "மாலை", "சாயங்காலம்", "సాయంత్రం"]],
  ["night", ["raat", "rat", "रात", "रात्री", "रात्रि", "night", "ರಾತ್ರಿ", "இரவு", "రాత్రి"]],
];
const PART_OF = new Map<string, Part>(PARTS.flatMap(([p, ws]) => ws.map((w) => [w, p] as [string, Part])));
const PART_WORDS = words(PARTS.flatMap(([, ws]) => ws));
const KO = "(?:\\s+(?:ko|ke|को|के|ला|में|mein|in\\s+the|at))?";

// [part] [frac|whole] hour[:mm] (clock|am|pm) [part]
const RX = new RegExp(
  `(?<!${L})(?:(?:in\\s+the\\s+)?(${PART_WORDS})${KO}\\s+)?(?:at\\s+)?(?:(${words([...Object.keys(FRAC)])})\\s+)?` +
  `(?:(${words(Object.keys(WHOLE))})|(${NUM})(?:[:.](\\d{2}))?)\\s*` +
  `(?:(${words([...AM, ...PM])})|(${words(CLOCK)}))(?!${L})(?:\\s+(?:in\\s+the\\s+)?(${PART_WORDS})(?!${L}))?`,
  "iu",
);
// "5:30" with a colon is a time even without "baje" ("at 5:30"); a dot needs the clock word.
const RX_COLON = new RegExp(`(?<!${L})(?:at\\s+)?([01]?\\d|2[0-3]):([0-5]\\d)(?!${L})`, "iu");

export interface SpokenTime { time: string; rest: string }

/** A clock time she said, and her sentence without it (so "5 baje" is never read as ₹5). */
export function takeTime(text: string, date?: string, now = new Date()): SpokenTime | null {
  const m = text.match(RX);
  let mins: number | null = null;
  let part: Part | null = null;
  let marker: "am" | "pm" | null = null;
  let at = -1, len = 0;
  if (m && m.index != null) {
    const [, p1, frac, whole, num, mm, ampm, , p2] = m;
    part = (PART_OF.get((p1 ?? p2 ?? "").toLowerCase()) ?? null);
    if (whole) mins = WHOLE[whole.toLowerCase()] ?? WHOLE[whole];
    else {
      const h = /^\d+$/.test(num) ? Number(num) : HOUR_OF.get(num.toLowerCase()) ?? HOUR_OF.get(num);
      if (h == null || h > 23) return null;
      mins = h * 60 + (mm ? Number(mm) : 0) + (frac ? FRAC[frac.toLowerCase()] ?? FRAC[frac] ?? 0 : 0);
      if (mm && Number(mm) > 59) return null;
    }
    if (ampm) marker = /^a/i.test(ampm) ? "am" : "pm";
    at = m.index; len = m[0].length;
  } else {
    const c = text.match(RX_COLON);
    if (!c || c.index == null) return null;
    mins = Number(c[1]) * 60 + Number(c[2]);
    at = c.index; len = c[0].length;
  }
  if (mins == null) return null;
  let h = Math.floor(mins / 60), mi = ((mins % 60) + 60) % 60;
  if (h < 12 || (h === 12 && (marker || part))) h = toDay(h, mi, part, marker, date, now);
  const time = `${String(h % 24).padStart(2, "0")}:${String(mi).padStart(2, "0")}`;
  const rest = (text.slice(0, at) + " " + text.slice(at + len)).replace(/\s+([,.?!।])/g, "$1").replace(/^[\s,]+|[\s,]+$/g, "").replace(/\s{2,}/g, " ");
  return { time, rest };
}

/** 1 to 12 o'clock -> 24-hour, from am/pm, the part of the day, or (neither) the likeliest hour. */
function toDay(h: number, mi: number, part: Part | null, marker: "am" | "pm" | null, date: string | undefined, now: Date): number {
  const base = h % 12;
  if (marker) return marker === "am" ? base : base + 12;
  if (part === "morning") return base;
  if (part === "noon") return base < 6 ? base + 12 : h === 12 ? 12 : base; // dopahar 12 / 1-5 pm
  if (part === "evening") return base + 12;
  if (part === "night") return base <= 3 ? base : base + 12; // raat 2 baje = 2 am; raat 9 baje = 9 pm
  // No part of the day: today, the latest of the two that has already happened; another day, working hours.
  if (!date || date === iso(now)) {
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const pm = (base + 12) * 60 + mi, am = base * 60 + mi;
    return pm <= nowMin ? base + 12 : am <= nowMin ? base : base >= 7 ? base : base + 12;
  }
  return base >= 7 ? base : base + 12;
}

/** "Kal, 5:00 pm" style label for a draft card and the read-back. */
export function whenLabel(date: string, time: string | null | undefined, l: ScreenLang, now = new Date()): string {
  const today = iso(now);
  const y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const day = date === today ? { en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" }[l]
    : date === y ? { en: "Yesterday", hi: "Kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" }[l]
    : (() => { const [yy, mm, dd] = date.split("-").map(Number); return new Date(yy, mm - 1, dd).toLocaleDateString("en-IN", { day: "numeric", month: "short" }); })();
  return time ? `${day}, ${fmtTime(time)}` : day;
}

/** The time said back in her language: "कल शाम 5 बजे", "काल संध्याकाळी 5 वाजता", "Yesterday at 5 pm". */
export function whenSpeech(date: string, time: string, l: ScreenLang, now = new Date()): string {
  const [h, m] = time.split(":").map(Number);
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const part = h < 12 ? 0 : h < 16 ? 1 : h < 20 ? 2 : 3; // morning, afternoon, evening, night
  const today = iso(now);
  const y = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1));
  const rel = date === today ? 0 : date === y ? 1 : 2;
  const [yy, mm, dd] = date.split("-").map(Number);
  const dayNum = new Date(yy, mm - 1, dd).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
  const T: Record<ScreenLang, { day: string[]; part: string[]; at: (n: string) => string }> = {
    en: { day: ["Today", "Yesterday"], part: [], at: (n) => `at ${n}` },
    hi: { day: ["आज", "कल"], part: ["सुबह", "दोपहर", "शाम", "रात"], at: (n) => `${n} बजे` },
    mr: { day: ["आज", "काल"], part: ["सकाळी", "दुपारी", "संध्याकाळी", "रात्री"], at: (n) => `${n} वाजता` },
    kn: { day: ["ಇವತ್ತು", "ನಿನ್ನೆ"], part: ["ಬೆಳಿಗ್ಗೆ", "ಮಧ್ಯಾಹ್ನ", "ಸಂಜೆ", "ರಾತ್ರಿ"], at: (n) => `${n} ಗಂಟೆಗೆ` },
    ta: { day: ["இன்று", "நேற்று"], part: ["காலை", "மதியம்", "மாலை", "இரவு"], at: (n) => `${n} மணிக்கு` },
    te: { day: ["ఈరోజు", "నిన్న"], part: ["ఉదయం", "మధ్యాహ్నం", "సాయంత్రం", "రాత్రి"], at: (n) => `${n} గంటలకు` },
  };
  const t = T[l];
  const day = rel < 2 ? t.day[rel] : dayNum;
  if (l === "en") return `${day} ${t.at(fmtTime(time))}`;
  const n = m ? `${h12}:${String(m).padStart(2, "0")}` : String(h12);
  return `${day} ${t.part[part]} ${t.at(n)}`;
}
