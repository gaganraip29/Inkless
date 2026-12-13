// plan.md Phase 2 — everything the assistant SAYS about money, in one place (docs/voice-style-guide.md).
//
//   · lead with the answer: person and amount first, period in two words or fewer
//   · one idea per sentence; ≤ 12 words typical, ≤ 20 at most (checked by replies.test.ts)
//   · direction always as a verb: "se mila" (received), "ko diya" (paid), "ko dena hai" (still to pay);
//     never "ke paas", which can mean the other person is holding the money
//   · exact amounts: digits on screen ("₹2,700"), words in speech ("सत्ताईस सौ…" via spokenNumber); ₹0 is
//     said as "zero" and "nothing recorded" is never said as ₹0
//   · a read-back states who, how much, which direction and which day, then asks one short question
//
// Each template is written per language, not translated: Hinglish on screen is Latin script (as workers
// type on WhatsApp), Hindi speech is Devanagari (so the hi-IN voice pronounces it), Marathi is Marathi.
import type { PhraseFn } from "../phrases";
import type { Household, ScreenLang } from "../types";
import { formatINR, spokenNumber } from "../numbers";
import { addDays, fromIso, iso, monthKey, MONTH_NAMES } from "../dates";
import { isDevanagari } from "../normalize";
import { isSouthern, LANG_NAME_EN } from "../langs";
import { southernName } from "../phrases";
import { DOMESTIC } from "../../vocab/domestic";

type L = ScreenLang; // "en" | "hi" | "mr" | "kn" | "ta" | "te"
type Build = (l: L, speech: boolean) => string;

/** Speech clean-up: no dashes (some voices read them), single spaces, a pause before amounts, a full stop. */
export function prosody(s: string, l: L): string {
  let t = s.replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").replace(/\s+([,.?।!])/g, "$1").replace(/,\s*,/g, ",").replace(/^,\s*/, "").trim();
  if (!/[.?!।]$/.test(t)) t += l === "hi" || l === "mr" ? "।" : ".";
  if (l === "en") t = t.charAt(0).toUpperCase() + t.slice(1);
  return t;
}
function tidy(s: string): string {
  return s.replace(/\s+/g, " ").replace(/\s+([,.?!।])/g, "$1").trim();
}

/** A reply: display in every screen language, speech in the language she spoke. */
export function reply(build: Build, lang: L): PhraseFn {
  return (l) => ({ display: tidy(build(l, false)), en: tidy(build("en", false)), speech: prosody(build(lang, true), lang), speechLang: lang });
}

// ---------------------------------------------------------------- building blocks

export interface Who {
  h?: Household;
  name: string; // what she said, when the person is not saved
}

const HONORIFIC: [RegExp, Record<"hi" | "mr", string>][] = [
  [/\s+ji$/i, { hi: "जी", mr: "जी" }],
  [/\s+bhai$/i, { hi: "भाई", mr: "भाऊ" }],
  [/\s+aunty$/i, { hi: "आंटी", mr: "आंटी" }],
  [/\s+didi$/i, { hi: "दीदी", mr: "ताई" }],
  [/\s+house$/i, { hi: "हाउस", mr: "हाऊस" }],
];

/** "Sharma ji" on an English/Hinglish screen; "शर्मा जी" in Hindi speech; "रमेश भाऊ" in Marathi. */
export function nameFor(w: Who, l: L, speech: boolean): string {
  const h = w.h;
  if (!h) return w.name;
  if (l === "en" || (l === "hi" && !speech)) return h.display_name;
  if (isSouthern(l)) return southernName(h, l);
  const deva = h.aliases.find(isDevanagari);
  if (!deva) return h.display_name;
  const hon = HONORIFIC.find(([re]) => re.test(h.display_name));
  return hon ? `${deva} ${hon[1][l as "hi" | "mr"]}` : deva;
}

/** "₹2,700" on screen; "दो हजार सात सौ रुपये" / "two thousand seven hundred rupees" in speech. */
export function rs(n: number, l: L, speech: boolean): string {
  if (!speech) return `₹${formatINR(n)}`;
  const unit = { en: "rupees", hi: "रुपये", mr: "रुपये", kn: "ರೂಪಾಯಿ", ta: "ரூபாய்", te: "రూపాయలు" }[l];
  return `${spokenNumber(n, l)} ${unit}`;
}

/** Period in two words or fewer. "" = all dates. */
export function when(period: string, today: Date, l: L, speech: boolean): string {
  const W = (en: string, hl: string, hd: string, mr: string, south?: Record<"kn" | "ta" | "te", string>) =>
    isSouthern(l) ? south![l] : l === "en" ? en : l === "mr" ? mr : speech ? hd : hl;
  if (!period) return W("so far", "ab tak", "अब तक", "आतापर्यंत", { kn: "ಇಲ್ಲಿಯವರೆಗೆ", ta: "இதுவரை", te: "ఇప్పటివరకు" });
  if (period.length === 7) {
    if (period === monthKey(today)) return W("this month", "is mahine", "इस महीने", "या महिन्यात", { kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" });
    if (period === monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1))) return W("last month", "pichhle mahine", "पिछले महीने", "मागच्या महिन्यात", { kn: "ಹಿಂದಿನ ತಿಂಗಳು", ta: "போன மாதம்", te: "పోయిన నెల" });
    const m = Number(period.slice(5)) - 1;
    return W(`in ${MONTH_NAMES.en[m]}`, `${MONTH_NAMES.en[m]} mein`, `${MONTH_NAMES.hi[m]} में`, `${MONTH_NAMES.mr[m]}मध्ये`,
      { kn: `${MONTH_NAMES.kn[m]} ತಿಂಗಳಲ್ಲಿ`, ta: `${MONTH_NAMES.ta[m]} மாதத்தில்`, te: `${MONTH_NAMES.te[m]} నెలలో` });
  }
  return dayWord(period, today, l, speech);
}

/** "today" / "aaj" / "आज" … for a date. */
export function dayWord(date: string, today: Date, l: L, speech: boolean): string {
  const W = (en: string, hl: string, hd: string, mr: string, south?: Record<"kn" | "ta" | "te", string>) =>
    isSouthern(l) ? south![l] : l === "en" ? en : l === "mr" ? mr : speech ? hd : hl;
  if (date === iso(today)) return W("today", "aaj", "आज", "आज", { kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" });
  if (date === iso(addDays(today, -1))) return W("yesterday", "kal", "कल", "काल", { kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" });
  const d = fromIso(date);
  const m = d.getMonth(), dd = d.getDate();
  return W(`on ${dd} ${MONTH_NAMES.en[m].slice(0, 3)}`, `${dd} ${MONTH_NAMES.en[m].slice(0, 3)} ko`, `${dd} ${MONTH_NAMES.hi[m]} को`, `${dd} ${MONTH_NAMES.mr[m]}ला`,
    { kn: `${MONTH_NAMES.kn[m]} ${dd}ರಂದು`, ta: `${MONTH_NAMES.ta[m]} ${dd} அன்று`, te: `${MONTH_NAMES.te[m]} ${dd}న` });
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** English: "for this month", "for last month", "for November", "so far". */
const enFor = (w: string) => (w === "so far" ? w : w.startsWith("in ") ? `for ${w.slice(3)}` : w.startsWith("on ") ? w : `for ${w}`);

function tasksFor(ids: string[], l: L, speech: boolean): string {
  return ids
    .map((id) => DOMESTIC.tasks.find((t) => t.id === id))
    .filter(Boolean)
    .map((t) => (l === "en" ? t!.label.en.toLowerCase() : l === "mr" || isSouthern(l) ? t!.label[l] : speech ? t!.label.hi : t!.label.roman))
    .join(", ");
}

// ---------------------------------------------------------------- answers to questions

type Ctx = { who: Who; period: string; today: Date; lang: L };

export const answers = {
  /** "X का कितना हुआ" for an employer: salary still to receive. */
  balance(c: Ctx, b: { recorded: boolean; amount: number; excess: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!b.recorded) return { en: `Nothing is recorded for ${n} ${enFor(w)}.`, hi: sp ? `${w} ${n} का कुछ लिखा नहीं है।` : `${W} ${n} ka kuch likha nahi hai.`, mr: `${w} ${n} यांची काही नोंद नाही.`, kn: `${w} ${n} ಅವರದ್ದು ಏನೂ ಬರೆದಿಲ್ಲ.`, ta: `${w} ${n} அவர்களுடையது எதுவும் பதியவில்லை.`, te: `${w} ${n} గారిది ఏమీ రాయలేదు.` }[l];
      if (b.excess > 0) return { en: `${n} paid you ${rs(b.excess, l, sp)} more than due ${enFor(w)}.`, hi: sp ? `${w} ${n} से ${rs(b.excess, l, sp)} ज़्यादा मिला।` : `${W} ${n} se ${rs(b.excess, l, sp)} zyada mila.`, mr: `${w} ${n} यांच्याकडून ${rs(b.excess, l, sp)} जास्त मिळाले.`, kn: `${w} ${n} ಅವರಿಂದ ${rs(b.excess, l, sp)} ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ.`, ta: `${w} ${n} அவர்களிடமிருந்து ${rs(b.excess, l, sp)} அதிகமாகக் கிடைத்தது.`, te: `${w} ${n} గారి నుండి ${rs(b.excess, l, sp)} ఎక్కువ వచ్చింది.` }[l];
      if (b.amount === 0) return { en: `${n} has paid in full ${enFor(w)} — ${rs(0, l, sp)} left.`, hi: sp ? `${w} ${n} से पूरा मिल गया, ${rs(0, l, sp)} बाकी।` : `${W} ${n} se poora mil gaya — ${rs(0, l, sp)} baaki.`, mr: `${w} ${n} यांच्याकडून पूर्ण मिळाले, ${rs(0, l, sp)} बाकी.`, kn: `${w} ${n} ಅವರಿಂದ ಪೂರ್ತಿ ಸಿಕ್ಕಿದೆ, ${rs(0, l, sp)} ಬಾಕಿ.`, ta: `${w} ${n} அவர்களிடமிருந்து முழுதும் கிடைத்தது, ${rs(0, l, sp)} மீதம்.`, te: `${w} ${n} గారి నుండి పూర్తిగా వచ్చింది, ${rs(0, l, sp)} బాకీ.` }[l];
      return { en: `${n} still owes you ${rs(b.amount, l, sp)} ${enFor(w)}.`, hi: sp ? `${w} ${n} से ${rs(b.amount, l, sp)} मिलना बाकी है।` : `${W} ${n} se ${rs(b.amount, l, sp)} milna baaki hai.`, mr: `${w} ${n} यांच्याकडून ${rs(b.amount, l, sp)} मिळायचे बाकी आहेत.`, kn: `${w} ${n} ಅವರಿಂದ ಇನ್ನೂ ${rs(b.amount, l, sp)} ಬರಬೇಕು.`, ta: `${w} ${n} அவர்களிடமிருந்து இன்னும் ${rs(b.amount, l, sp)} வர வேண்டும்.`, te: `${w} ${n} గారి నుండి ఇంకా ${rs(b.amount, l, sp)} రావాలి.` }[l];
    }, c.lang);
  },

  advanceIn(c: Ctx, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!a.recorded) return { en: `No advance from ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} से कोई एडवांस लिखा नहीं है।` : `${W} ${n} se koi advance likha nahi hai.`, mr: `${w} ${n} यांच्याकडून कोणतीही उचल नोंदलेली नाही.`, kn: `${w} ${n} ಅವರಿಂದ ಯಾವ ಅಡ್ವಾನ್ಸೂ ಬರೆದಿಲ್ಲ.`, ta: `${w} ${n} அவர்களிடமிருந்து எந்த அட்வான்ஸும் பதியவில்லை.`, te: `${w} ${n} గారి నుండి ఏ అడ్వాన్సూ రాయలేదు.` }[l];
      return { en: `${W}, you got ${rs(a.total, l, sp)} in advances from ${n}.`, hi: sp ? `${w} ${n} से ${rs(a.total, l, sp)} एडवांस मिला।` : `${W} ${n} se ${rs(a.total, l, sp)} advance mila.`, mr: `${w} ${n} यांच्याकडून ${rs(a.total, l, sp)} उचल मिळाली.`, kn: `${w} ${n} ಅವರಿಂದ ${rs(a.total, l, sp)} ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿದೆ.`, ta: `${w} ${n} அவர்களிடமிருந்து ${rs(a.total, l, sp)} அட்வான்ஸ் கிடைத்தது.`, te: `${w} ${n} గారి నుండి ${rs(a.total, l, sp)} అడ్వాన్స్ వచ్చింది.` }[l];
    }, c.lang);
  },

  salaryIn(c: Ctx, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!a.recorded) return { en: `No salary from ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} से कोई तनख्वाह लिखी नहीं है।` : `${W} ${n} se koi tankhwah likhi nahi hai.`, mr: `${w} ${n} यांच्याकडून कोणताही पगार नोंदलेला नाही.`, kn: `${w} ${n} ಅವರಿಂದ ಯಾವ ಸಂಬಳವೂ ಬರೆದಿಲ್ಲ.`, ta: `${w} ${n} அவர்களிடமிருந்து எந்தச் சம்பளமும் பதியவில்லை.`, te: `${w} ${n} గారి నుండి ఏ జీతమూ రాయలేదు.` }[l];
      return { en: `${W}, ${n} paid you ${rs(a.total, l, sp)} in salary.`, hi: sp ? `${w} ${n} से ${rs(a.total, l, sp)} तनख्वाह मिली।` : `${W} ${n} se ${rs(a.total, l, sp)} tankhwah mili.`, mr: `${w} ${n} यांच्याकडून ${rs(a.total, l, sp)} पगार मिळाला.`, kn: `${w} ${n} ಅವರಿಂದ ${rs(a.total, l, sp)} ಸಂಬಳ ಸಿಕ್ಕಿದೆ.`, ta: `${w} ${n} அவர்களிடமிருந்து ${rs(a.total, l, sp)} சம்பளம் கிடைத்தது.`, te: `${w} ${n} గారి నుండి ${rs(a.total, l, sp)} జీతం వచ్చింది.` }[l];
    }, c.lang);
  },

  /** Money still to pay one person. recorded=false = nothing was ever owed (unknown, not ₹0). */
  toPay(c: Ctx, t: { recorded: boolean; left: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp);
      if (!t.recorded) return { en: `Nothing is recorded as owed to ${n}.`, hi: sp ? `${n} को देने का कुछ लिखा नहीं है।` : `${n} ko dene ka kuch likha nahi hai.`, mr: `${n} यांना द्यायचे काही नोंदलेले नाही.`, kn: `${n} ಅವರಿಗೆ ಕೊಡಬೇಕಾದ್ದು ಏನೂ ಬರೆದಿಲ್ಲ.`, ta: `${n} அவர்களுக்குக் கொடுக்க வேண்டியது எதுவும் பதியவில்லை.`, te: `${n} గారికి ఇవ్వాల్సింది ఏమీ రాయలేదు.` }[l];
      if (t.left === 0) return { en: `Nothing left to pay ${n} — ${rs(0, l, sp)}.`, hi: sp ? `${n} को अब ${rs(0, l, sp)} देने हैं, सब चुक गया।` : `${n} ko ab ${rs(0, l, sp)} dena hai — sab chuk gaya.`, mr: `${n} यांना आता ${rs(0, l, sp)} द्यायचे आहेत, सगळे चुकते.`, kn: `${n} ಅವರಿಗೆ ಈಗ ${rs(0, l, sp)} ಕೊಡಬೇಕು, ಎಲ್ಲಾ ತೀರಿದೆ.`, ta: `${n} அவர்களுக்கு இப்போது ${rs(0, l, sp)} கொடுக்க வேண்டும், எல்லாம் தீர்ந்தது.`, te: `${n} గారికి ఇప్పుడు ${rs(0, l, sp)} ఇవ్వాలి, అంతా తీరింది.` }[l];
      return { en: `${rs(t.left, l, sp)} left to pay ${n}.`, hi: sp ? `${n} को ${rs(t.left, l, sp)} देना बाकी है।` : `${n} ko ${rs(t.left, l, sp)} dena baaki hai.`, mr: `${n} यांना ${rs(t.left, l, sp)} द्यायचे बाकी आहेत.`, kn: `${n} ಅವರಿಗೆ ${rs(t.left, l, sp)} ಕೊಡುವುದು ಬಾಕಿ ಇದೆ.`, ta: `${n} அவர்களுக்கு ${rs(t.left, l, sp)} கொடுக்க வேண்டியுள்ளது.`, te: `${n} గారికి ${rs(t.left, l, sp)} ఇవ్వాల్సి ఉంది.` }[l];
    }, c.lang);
  },

  /** Money still to pay everyone; names at most three people so the sentence stays short. */
  toPayAll(lang: L, t: { recorded: boolean; left: number; per: { who: Who; left: number }[] }): PhraseFn {
    return reply((l, sp) => {
      if (!t.recorded) return { en: "Nothing is recorded as money you still owe.", hi: sp ? "देने का कोई बकाया लिखा नहीं है।" : "Dene ka koi bakaya likha nahi hai.", mr: "द्यायची कोणतीही बाकी नोंदलेली नाही.", kn: "ಕೊಡಬೇಕಾದ ಯಾವ ಬಾಕಿಯೂ ಬರೆದಿಲ್ಲ.", ta: "கொடுக்க வேண்டிய எந்த நிலுவையும் பதியவில்லை.", te: "ఇవ్వాల్సిన బాకీ ఏదీ రాయలేదు." }[l];
      if (t.left === 0) return { en: `You owe nothing now — ${rs(0, l, sp)}.`, hi: sp ? `अभी कुछ देना बाकी नहीं, ${rs(0, l, sp)}।` : `Abhi kuch dena baaki nahi — ${rs(0, l, sp)}.`, mr: `आता काही द्यायचे बाकी नाही, ${rs(0, l, sp)}.`, kn: `ಈಗ ಏನೂ ಕೊಡುವುದು ಬಾಕಿ ಇಲ್ಲ, ${rs(0, l, sp)}.`, ta: `இப்போது கொடுக்க வேண்டியது எதுவும் இல்லை, ${rs(0, l, sp)}.`, te: `ఇప్పుడు ఇవ్వాల్సింది ఏమీ లేదు, ${rs(0, l, sp)}.` }[l];
      const top = t.per.slice(0, 3).map((p) => `${nameFor(p.who, l, sp)} ${rs(p.left, l, sp)}`).join(", ");
      const more = t.per.length > 3 ? { en: " and others", hi: sp ? " और बाकी" : " aur baaki", mr: " आणि इतर", kn: " ಮತ್ತು ಇತರರು", ta: " மற்றும் பிறர்", te: " మరియు ఇతరులు" }[l] : "";
      return { en: `You still owe ${rs(t.left, l, sp)} in all: ${top}${more}.`, hi: sp ? `कुल ${rs(t.left, l, sp)} देना बाकी है: ${top}${more}।` : `Kul ${rs(t.left, l, sp)} dena baaki hai: ${top}${more}.`, mr: `एकूण ${rs(t.left, l, sp)} द्यायचे बाकी आहेत: ${top}${more}.`, kn: `ಒಟ್ಟು ${rs(t.left, l, sp)} ಕೊಡುವುದು ಬಾಕಿ: ${top}${more}.`, ta: `மொத்தம் ${rs(t.left, l, sp)} கொடுக்க வேண்டியுள்ளது: ${top}${more}.`, te: `మొత్తం ${rs(t.left, l, sp)} ఇవ్వాల్సి ఉంది: ${top}${more}.` }[l];
    }, lang);
  },

  paidOut(c: Ctx & { anyone?: boolean }, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const w = when(c.period, c.today, l, sp), W = cap(w);
      if (c.anyone) {
        if (!a.recorded) return { en: `No payment is recorded ${enFor(w)}.`, hi: sp ? `${w} कोई भुगतान लिखा नहीं है।` : `${W} koi bhugtaan likha nahi hai.`, mr: `${w} कोणताही भरणा नोंदलेला नाही.`, kn: `${w} ಯಾವ ಪಾವತಿಯೂ ಬರೆದಿಲ್ಲ.`, ta: `${w} கொடுத்ததாக எதுவும் பதியவில்லை.`, te: `${w} ఏ చెల్లింపూ రాయలేదు.` }[l];
        return { en: `${W}, you paid ${rs(a.total, l, sp)} in all.`, hi: sp ? `${w} कुल ${rs(a.total, l, sp)} दिए।` : `${W} kul ${rs(a.total, l, sp)} diye.`, mr: `${w} एकूण ${rs(a.total, l, sp)} दिले.`, kn: `${w} ಒಟ್ಟು ${rs(a.total, l, sp)} ಕೊಟ್ಟಿದ್ದೀರಿ.`, ta: `${w} மொத்தம் ${rs(a.total, l, sp)} கொடுத்தீர்கள்.`, te: `${w} మొత్తం ${rs(a.total, l, sp)} ఇచ్చారు.` }[l];
      }
      const n = nameFor(c.who, l, sp);
      if (!a.recorded) return { en: `No payment to ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} को कोई भुगतान लिखा नहीं है।` : `${W} ${n} ko koi bhugtaan likha nahi hai.`, mr: `${w} ${n} यांना कोणताही भरणा नोंदलेला नाही.`, kn: `${w} ${n} ಅವರಿಗೆ ಯಾವ ಪಾವತಿಯೂ ಬರೆದಿಲ್ಲ.`, ta: `${w} ${n} அவர்களுக்குக் கொடுத்ததாக எதுவும் பதியவில்லை.`, te: `${w} ${n} గారికి ఏ చెల్లింపూ రాయలేదు.` }[l];
      return { en: `${W}, you paid ${n} ${rs(a.total, l, sp)}.`, hi: sp ? `${w} ${n} को ${rs(a.total, l, sp)} दिए।` : `${W} ${n} ko ${rs(a.total, l, sp)} diye.`, mr: `${w} ${n} यांना ${rs(a.total, l, sp)} दिले.`, kn: `${w} ${n} ಅವರಿಗೆ ${rs(a.total, l, sp)} ಕೊಟ್ಟಿದ್ದೀರಿ.`, ta: `${w} ${n} அவர்களுக்கு ${rs(a.total, l, sp)} கொடுத்தீர்கள்.`, te: `${w} ${n} గారికి ${rs(a.total, l, sp)} ఇచ్చారు.` }[l];
    }, c.lang);
  },

  notSaved(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `${name} is not in your diary yet.`, hi: sp ? `${name} आपकी डायरी में नहीं हैं।` : `${name} aapki diary mein nahi hain.`, mr: `${name} तुमच्या वहीत नाहीत.`, kn: `${name} ನಿಮ್ಮ ಡೈರಿಯಲ್ಲಿ ಇನ್ನೂ ಇಲ್ಲ.`, ta: `${name} உங்கள் டைரியில் இன்னும் இல்லை.`, te: `${name} మీ డైరీలో ఇంకా లేరు.` }[l]), lang);
  },

  whose(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Whose account? Say the name.", hi: sp ? "किसका हिसाब? नाम बोलिए।" : "Kiska hisaab? Naam boliye.", mr: "कोणाचा हिशोब? नाव सांगा.", kn: "ಯಾರ ಲೆಕ್ಕ? ಹೆಸರು ಹೇಳಿ.", ta: "யாருடைய கணக்கு? பெயரைச் சொல்லுங்கள்.", te: "ఎవరి లెక్క? పేరు చెప్పండి." }[l]), lang);
  },

  whichOne(names: (l: L, sp: boolean) => string[], lang: L): PhraseFn {
    return reply((l, sp) => {
      const ns = names(l, sp);
      const list = `${ns.slice(0, -1).join(", ")} ${{ en: "or", hi: sp ? "या" : "ya", mr: "की", kn: "ಅಥವಾ", ta: "அல்லது", te: "లేదా" }[l]} ${ns[ns.length - 1]}`;
      return { en: `Which one — ${list}?`, hi: sp ? `कौन से, ${list}?` : `Kaun se — ${list}?`, mr: `कोणते, ${list}?`, kn: `ಯಾವುದು, ${list}?`, ta: `எது, ${list}?`, te: `ఏది, ${list}?` }[l];
    }, lang);
  },

  /** The one-line note when a draft is on screen during a question. */
  draftNote(amount: number): Record<L, string> {
    return { en: `Your ₹${formatINR(amount)} draft is not saved yet and is not counted.`, hi: `₹${formatINR(amount)} wali entry abhi save nahi hui, use nahi gina.`, mr: `₹${formatINR(amount)} ची नोंद अजून जतन नाही, म्हणून धरली नाही.`, kn: `₹${formatINR(amount)} ನಮೂದು ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ, ಅದನ್ನು ಎಣಿಸಿಲ್ಲ.`, ta: `₹${formatINR(amount)} பதிவு இன்னும் சேமிக்கப்படவில்லை, கணக்கில் எடுக்கவில்லை.`, te: `₹${formatINR(amount)} నమోదు ఇంకా సేవ్ కాలేదు, లెక్కలోకి తీసుకోలేదు.` };
  },
};

// ---------------------------------------------------------------- read-backs before saving

export interface EntryLike {
  type: "work" | "leave" | "advance" | "extra" | null;
  tasks: string[];
  amount: number | null;
  date: string;
}

/** "Aaj Sharma ji se ₹500 advance mila — likh doon?" Every read-back states who, how much, direction and day. */
export function entryReadBack(d: EntryLike, who: Who, today: Date, lang: L): PhraseFn {
  return reply((l, sp) => {
    const n = nameFor(who, l, sp), day = dayWord(d.date, today, l, sp), D = cap(day);
    const ask = { en: "shall I save it?", hi: sp ? "लिख दूँ?" : "likh doon?", mr: "लिहू का?", kn: "ಬರೆಯಲಾ?", ta: "எழுதட்டுமா?", te: "రాయనా?" }[l];
    const tasks = tasksFor(d.tasks, l, sp);
    const amt = d.amount != null ? rs(d.amount, l, sp) : "";
    switch (d.type) {
      case "advance":
        // "jhaadu-bartan ho gaya, paanch sau advance mila" = work + an incoming advance, both read back.
        if (tasks) return { en: `${cap(tasks)} at ${n} ${day}; they gave you an advance of ${amt} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${tasks} हुआ, और ${amt} एडवांस मिला, ${ask}` : `${D} ${n} ke yahan ${tasks} hua, aur ${amt} advance mila — ${ask}`, mr: `${day} ${n} यांच्याकडे ${tasks} झालं, आणि ${amt} उचल मिळाली, ${ask}`, kn: `${day} ${n} ಅವರ ಮನೆಯಲ್ಲಿ ${tasks} ಆಯ್ತು, ಮತ್ತು ${amt} ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿತು, ${ask}`, ta: `${day} ${n} வீட்டில் ${tasks} முடிந்தது, ${amt} அட்வான்ஸும் கிடைத்தது, ${ask}`, te: `${day} ${n} గారి ఇంట్లో ${tasks} అయింది, ${amt} అడ్వాన్స్ కూడా వచ్చింది, ${ask}` }[l];
        return { en: `${n} gave you an advance of ${amt} ${day} — ${ask}`, hi: sp ? `${day} ${n} से ${amt} एडवांस मिला, ${ask}` : `${D} ${n} se ${amt} advance mila — ${ask}`, mr: `${day} ${n} यांच्याकडून ${amt} उचल मिळाली, ${ask}`, kn: `${day} ${n} ಅವರಿಂದ ${amt} ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿತು, ${ask}`, ta: `${day} ${n} அவர்களிடமிருந்து ${amt} அட்வான்ஸ் கிடைத்தது, ${ask}`, te: `${day} ${n} గారి నుండి ${amt} అడ్వాన్స్ వచ్చింది, ${ask}` }[l];
      case "extra":
        return { en: `${amt} extra for ${tasks || "extra work"} at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${tasks ? `${tasks}, ` : ""}${amt} एक्स्ट्रा, ${ask}` : `${D} ${n} ke yahan ${tasks ? `${tasks}, ` : ""}${amt} extra — ${ask}`, mr: `${day} ${n} यांच्याकडे ${tasks ? `${tasks}, ` : ""}${amt} जादा काम, ${ask}`, kn: `${day} ${n} ಅವರ ಮನೆಯಲ್ಲಿ ${tasks ? `${tasks}, ` : ""}${amt} ಹೆಚ್ಚುವರಿ, ${ask}`, ta: `${day} ${n} வீட்டில் ${tasks ? `${tasks}, ` : ""}${amt} கூடுதல், ${ask}`, te: `${day} ${n} గారి ఇంట్లో ${tasks ? `${tasks}, ` : ""}${amt} అదనం, ${ask}` }[l];
      case "leave":
        return { en: `Leave at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ छुट्टी, ${ask}` : `${D} ${n} ke yahan chutti — ${ask}`, mr: `${day} ${n} यांच्याकडे सुट्टी, ${ask}`, kn: `${day} ${n} ಅವರ ಮನೆಯಲ್ಲಿ ರಜೆ, ${ask}`, ta: `${day} ${n} வீட்டில் லீவு, ${ask}`, te: `${day} ${n} గారి ఇంట్లో సెలవు, ${ask}` }[l];
      default: {
        const what = tasks || { en: "work", hi: sp ? "काम" : "kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" }[l];
        return { en: `${cap(what)} done at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${what} हो गया, ${ask}` : `${D} ${n} ke yahan ${what} ho gaya — ${ask}`, mr: `${day} ${n} यांच्याकडे ${what} झालं, ${ask}`, kn: `${day} ${n} ಅವರ ಮನೆಯಲ್ಲಿ ${what} ಆಯ್ತು, ${ask}`, ta: `${day} ${n} வீட்டில் ${what} முடிந்தது, ${ask}`, te: `${day} ${n} గారి ఇంట్లో ${what} అయింది, ${ask}` }[l];
      }
    }
  }, lang);
}

/** Money going out: "Ramesh bhai ko ₹500 dena hai, abhi diya nahi — likh doon?" / "Aaj Ramesh bhai ko ₹500 diye, ₹300 baaki rahega". */
export function ledgerReadBackReply(d: { kind: "obligation" | "payment_out"; amount: number | null; date: string; label: string; isNew: boolean },
  who: Who, today: Date, lang: L, leftAfter: number | null): PhraseFn {
  return reply((l, sp) => {
    const n = nameFor(who, l, sp), day = dayWord(d.date, today, l, sp), D = cap(day);
    const amt = rs(d.amount ?? 0, l, sp);
    const ask = { en: "shall I save it?", hi: sp ? "लिख दूँ?" : "likh doon?", mr: "लिहू का?", kn: "ಬರೆಯಲಾ?", ta: "எழுதட்டுமா?", te: "రాయనా?" }[l];
    const adv = d.label === "advance" ? { en: " advance", hi: sp ? " एडवांस" : " advance", mr: " उचल", kn: " ಅಡ್ವಾನ್ಸ್", ta: " அட்வான்ஸ்", te: " అడ్వాన్స్" }[l] : "";
    const fresh = d.isNew ? { en: " (new name)", hi: sp ? ", नया नाम" : " (naya naam)", mr: ", नवीन नाव", kn: ", ಹೊಸ ಹೆಸರು", ta: ", புதிய பெயர்", te: ", కొత్త పేరు" }[l] : "";
    if (d.kind === "obligation") {
      return { en: `You owe ${n} ${amt}${adv}, not paid yet${fresh} — ${ask}`, hi: sp ? `आपको ${n} को ${amt}${adv} देना है, अभी दिया नहीं${fresh}, ${ask}` : `Aapko ${n} ko ${amt}${adv} dena hai, abhi diya nahi${fresh} — ${ask}`, mr: `तुम्हाला ${n} यांना ${amt}${adv} द्यायचे आहेत, अजून दिले नाहीत${fresh}, ${ask}`, kn: `ನೀವು ${n} ಅವರಿಗೆ ${amt}${adv} ಕೊಡಬೇಕು, ಇನ್ನೂ ಕೊಟ್ಟಿಲ್ಲ${fresh}, ${ask}`, ta: `நீங்கள் ${n} அவர்களுக்கு ${amt}${adv} கொடுக்க வேண்டும், இன்னும் கொடுக்கவில்லை${fresh}, ${ask}`, te: `మీరు ${n} గారికి ${amt}${adv} ఇవ్వాలి, ఇంకా ఇవ్వలేదు${fresh}, ${ask}` }[l];
    }
    const left = leftAfter == null ? "" : leftAfter === 0
      ? { en: "; that settles it", hi: sp ? ", सब चुक जाएगा" : ", sab chuk jayega", mr: ", सगळे चुकते होईल", kn: ", ಎಲ್ಲಾ ತೀರುತ್ತದೆ", ta: ", எல்லாம் தீர்ந்துவிடும்", te: ", అంతా తీరిపోతుంది" }[l]
      : { en: `; ${rs(leftAfter, l, sp)} will be left`, hi: sp ? `, ${rs(leftAfter, l, sp)} बाकी रहेंगे` : `, ${rs(leftAfter, l, sp)} baaki rahenge`, mr: `, ${rs(leftAfter, l, sp)} बाकी राहतील`, kn: `, ${rs(leftAfter, l, sp)} ಬಾಕಿ ಉಳಿಯುತ್ತದೆ`, ta: `, ${rs(leftAfter, l, sp)} மீதம் இருக்கும்`, te: `, ${rs(leftAfter, l, sp)} బాకీ ఉంటుంది` }[l];
    return { en: `You paid ${n} ${amt}${adv} ${day}${left}${fresh} — ${ask}`, hi: sp ? `${day} ${n} को ${amt}${adv} दिए${left}${fresh}, ${ask}` : `${D} ${n} ko ${amt}${adv} diye${left}${fresh} — ${ask}`, mr: `${day} ${n} यांना ${amt}${adv} दिले${left}${fresh}, ${ask}`, kn: `${day} ${n} ಅವರಿಗೆ ${amt}${adv} ಕೊಟ್ಟಿದ್ದೀರಿ${left}${fresh}, ${ask}`, ta: `${day} ${n} அவர்களுக்கு ${amt}${adv} கொடுத்தீர்கள்${left}${fresh}, ${ask}`, te: `${day} ${n} గారికి ${amt}${adv} ఇచ్చారు${left}${fresh}, ${ask}` }[l];
  }, lang);
}

const HEAD_HI_SPOKEN: Record<string, string> = { ration: "राशन", rent: "किराया", travel: "आना-जाना", medicine: "दवाई", school: "स्कूल फीस", bills: "बिल", other: "दूसरा खर्च" };
/** Personal expenses: "Aaj ₹1,000 ka kharcha, kiraya, Ramesh ko diye — likh doon?" */
export function spendReadBackReply(d: { amount: number | null; date: string; head: string; headName: Record<L, string>; who: string; what?: string },
  today: Date, lang: L): PhraseFn {
  return reply((l, sp) => {
    const day = dayWord(d.date, today, l, sp), D = cap(day);
    const amt = rs(d.amount ?? 0, l, sp);
    // "Other" is said as nothing: "Today, ₹500 spent, paid to Sharma ji".
    // Her own name for it ("college fees") is said as she said it, in every language; else the heading's.
    const head = d.what ? d.what : d.head === "other" ? "" : l === "hi" && sp ? HEAD_HI_SPOKEN[d.head] ?? d.headName.hi : d.headName[l];
    const low = (s: string) => (!d.what || /^\p{Lu}\p{Ll}/u.test(s) ? s[0]?.toLowerCase() + s.slice(1) : s); // "PG rent" keeps its capitals
    const h = head ? `, ${l === "hi" && !sp ? low(head) : head}` : "";
    const n = d.who ? nameFor({ name: d.who }, l, sp) : "";
    return {
      en: `${D}, ${amt} ${head ? `on ${low(head)}` : "spent"}${n ? `, paid to ${n}` : ""} — shall I save it?`,
      hi: sp ? `${day} ${amt} का खर्चा${h}${n ? `, ${n} को दिए` : ""}, लिख दूँ?` : `${D} ${amt} ka kharcha${h}${n ? `, ${n} ko diye` : ""} — likh doon?`,
      mr: `${day} ${amt} खर्च${h}${n ? `, ${n} यांना दिले` : ""} — लिहू का?`,
      kn: `${day} ${amt} ಖರ್ಚು${h}${n ? `, ${n} ಅವರಿಗೆ ಕೊಟ್ಟಿದ್ದು` : ""} — ಬರೆಯಲಾ?`,
      ta: `${day} ${amt} செலவு${h}${n ? `, ${n} அவர்களுக்குக் கொடுத்தது` : ""} — எழுதட்டுமா?`,
      te: `${day} ${amt} ఖర్చు${h}${n ? `, ${n} గారికి ఇచ్చింది` : ""} — రాయనా?`,
    }[l];
  }, lang);
}

/** Personal expenses, money in: "Salary ₹40,000 received — shall I save it?" */
export function moneyInReadBack(d: { amount: number | null; date: string; what: string }, today: Date, lang: L): PhraseFn {
  return reply((l, sp) => {
    const day = dayWord(d.date, today, l, sp), D = cap(day), amt = rs(d.amount ?? 0, l, sp), w = d.what;
    return {
      en: `${w ? `${w} ${amt} received` : `${amt} received`} ${day} — shall I save it?`,
      hi: sp ? `${day} ${w ? `${w} के ` : ""}${amt} मिले, लिख दूँ?` : `${D} ${w ? `${w} ke ` : ""}${amt} mile — likh doon?`,
      mr: `${day} ${w ? `${w} ` : ""}${amt} मिळाले — लिहू का?`,
      kn: `${day} ${w ? `${w} ` : ""}${amt} ಬಂತು — ಬರೆಯಲಾ?`,
      ta: `${day} ${w ? `${w} ` : ""}${amt} வந்தது — எழுதட்டுமா?`,
      te: `${day} ${w ? `${w} ` : ""}${amt} వచ్చింది — రాయనా?`,
    }[l];
  }, lang);
}

/** "How much did I get?": only what came in (of one thing, when she named it). */
export function incomeTotalReply(d: { when: "today" | "yesterday" | "month" | "lastMonth"; what?: string; total: number }, lang: L): PhraseFn {
  return reply((l, sp) => {
    const W = {
      today: { en: "Today", hi: sp ? "आज" : "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" },
      yesterday: { en: "Yesterday", hi: sp ? "कल" : "Kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" },
      month: { en: "This month", hi: sp ? "इस महीने" : "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" },
      lastMonth: { en: "Last month", hi: sp ? "पिछले महीने" : "Pichhle mahine", mr: "मागच्या महिन्यात", kn: "ಕಳೆದ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" },
    }[d.when][l];
    const tot = rs(d.total, l, sp), w = d.what ?? "", as = w ? ` (${w})` : "";
    if (!d.total) return { en: `${W} nothing came in${as}.`, hi: sp ? `${W} कुछ नहीं मिला${as}।` : `${W} kuch nahi mila${as}.`, mr: `${W} काही मिळाले नाही${as}.`, kn: `${W} ಏನೂ ಬಂದಿಲ್ಲ${as}.`, ta: `${W} எதுவும் வரவில்லை${as}.`, te: `${W} ఏమీ రాలేదు${as}.` }[l];
    return { en: `${W} you received ${tot}${as}.`, hi: sp ? `${W} ${tot} मिले${as}।` : `${W} ${tot} mile${as}.`, mr: `${W} ${tot} मिळाले${as}.`, kn: `${W} ${tot} ಬಂತು${as}.`, ta: `${W} ${tot} வந்தது${as}.`, te: `${W} ${tot} వచ్చింది${as}.` }[l];
  }, lang);
}

/** "How much did I spend?": "This month you spent ₹1,250: Rent ₹1,000, Ration ₹250." */
export function spendTotalReply(d: { when: "today" | "yesterday" | "month" | "lastMonth"; what?: string; total: number; heads: { head: string; name: Record<L, string>; amount: number }[] }, lang: L): PhraseFn {
  return reply((l, sp) => {
    const list = d.heads.slice(0, 3).map((x) => `${l === "hi" && sp ? HEAD_HI_SPOKEN[x.head] ?? x.name.hi : x.name[l]} ${rs(x.amount, l, sp)}`).join(", ");
    const tot = rs(d.total, l, sp);
    const W = {
      today: { en: "Today", hi: sp ? "आज" : "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" },
      yesterday: { en: "Yesterday", hi: sp ? "कल" : "Kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" },
      month: { en: "This month", hi: sp ? "इस महीने" : "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" },
      lastMonth: { en: "Last month", hi: sp ? "पिछले महीने" : "Pichhle mahine", mr: "मागच्या महिन्यात", kn: "ಕಳೆದ ತಿಂಗಳು", ta: "கடந்த மாதம்", te: "గత నెల" },
    }[d.when][l];
    // One thing she asked about ("travel", "school fees"): only that, in her words.
    if (d.what) {
      const w = d.what, low = /^\p{Lu}\p{Ll}/u.test(w) ? w[0].toLowerCase() + w.slice(1) : w;
      if (!d.total) return { en: `${W} you spent nothing on ${low}.`, hi: sp ? `${W} ${w} पर कोई खर्चा नहीं।` : `${W} ${low} pe koi kharcha nahi.`, mr: `${W} ${w} वर खर्च नाही.`, kn: `${W} ${w}: ಖರ್ಚು ಇಲ್ಲ.`, ta: `${W} ${w}: செலவு இல்லை.`, te: `${W} ${w}: ఖర్చు లేదు.` }[l];
      return { en: `${W} you spent ${tot} on ${low}.`, hi: sp ? `${W} ${w} पर ${tot} खर्चा हुआ।` : `${W} ${low} pe ${tot} kharcha hua.`, mr: `${W} ${w} वर ${tot} खर्च झाला.`, kn: `${W} ${w}: ${tot} ಖರ್ಚಾಯ್ತು.`, ta: `${W} ${w}: ${tot} செலவானது.`, te: `${W} ${w}: ${tot} ఖర్చైంది.` }[l];
    }
    if (!d.total) return { en: `${W} nothing spent yet.`, hi: sp ? `${W} अभी कोई खर्चा नहीं।` : `${W} abhi koi kharcha nahi.`, mr: `${W} अजून खर्च नाही.`, kn: `${W} ಇನ್ನೂ ಖರ್ಚಿಲ್ಲ.`, ta: `${W} இன்னும் செலவு இல்லை.`, te: `${W} ఇంకా ఖర్చు లేదు.` }[l];
    return {
      en: `${W} you spent ${tot}${list && `: ${list}`}.`,
      hi: sp ? `${W} ${tot} खर्चा हुआ${list && `: ${list}`}।` : `${W} ${tot} kharcha hua${list && `: ${list}`}.`,
      mr: `${W} ${tot} खर्च झाला${list && `: ${list}`}.`,
      kn: `${W} ${tot} ಖರ್ಚಾಯ್ತು${list && `: ${list}`}.`,
      ta: `${W} ${tot} செலவானது${list && `: ${list}`}.`,
      te: `${W} ${tot} ఖర్చైంది${list && `: ${list}`}.`,
    }[l];
  }, lang);
}

/** "Mehta House, ₹4,000 mahina — jod doon?" */
/** Someone already in her diary, with new details: "Abhishek: rent ₹10,000 a month — shall I save it?" */
export function personUpdateReadBack(name: string, pay: number, kind: "rent" | "pay", lang: L): PhraseFn {
  return reply((l, sp) => {
    const a = rs(pay, l, sp);
    const what = kind === "rent"
      ? { en: "rent", hi: sp ? "किराया" : "kiraya", mr: "भाडे", kn: "ಬಾಡಿಗೆ", ta: "வாடகை", te: "అద్దె" }[l]
      : { en: "pay", hi: sp ? "तनख्वाह" : "tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" }[l];
    return { en: `${name}: ${what} ${a} a month from now — shall I save it?`, hi: sp ? `${name}: अब से हर महीने ${a} ${what}, लिख दूँ?` : `${name}: ab se har mahine ${a} ${what} — likh doon?`, mr: `${name}: आतापासून दर महिना ${a} ${what}, लिहू का?`, kn: `${name}: ಇನ್ನು ಮುಂದೆ ತಿಂಗಳಿಗೆ ${a} ${what}, ಬರೆಯಲಾ?`, ta: `${name}: இனி மாதம் ${a} ${what}, எழுதட்டுமா?`, te: `${name}: ఇకపై నెలకు ${a} ${what}, రాయనా?` }[l];
  }, lang);
}

export function householdReadBack(name: string, pay: number | null, lang: L): PhraseFn {
  return reply((l, sp) => {
    const ask = { en: "shall I add it?", hi: sp ? "जोड़ दूँ?" : "jod doon?", mr: "जोडू का?", kn: "ಸೇರಿಸಲಾ?", ta: "சேர்க்கட்டுமா?", te: "చేర్చనా?" }[l];
    if (!pay) return { en: `${name}, salary to add later — ${ask}`, hi: sp ? `${name}, तनख्वाह बाद में, ${ask}` : `${name}, tankhwah baad mein — ${ask}`, mr: `${name}, पगार नंतर, ${ask}`, kn: `${name}, ಸಂಬಳ ನಂತರ, ${ask}`, ta: `${name}, சம்பளம் பிறகு, ${ask}`, te: `${name}, జీతం తర్వాత, ${ask}` }[l];
    return { en: `${name}, ${rs(pay, l, sp)} a month — ${ask}`, hi: sp ? `${name}, ${rs(pay, l, sp)} महीना, ${ask}` : `${name}, ${rs(pay, l, sp)} mahina — ${ask}`, mr: `${name}, महिना ${rs(pay, l, sp)}, ${ask}`, kn: `${name}, ತಿಂಗಳಿಗೆ ${rs(pay, l, sp)}, ${ask}`, ta: `${name}, மாதம் ${rs(pay, l, sp)}, ${ask}`, te: `${name}, నెలకు ${rs(pay, l, sp)}, ${ask}` }[l];
  }, lang);
}

/** "Sharma ji se is mahine ki baaki ₹2,700 tankhwah mili — likh doon?" */
export function salaryReadBack(who: Who, amount: number, lang: L): PhraseFn {
  return reply((l, sp) => {
    const n = nameFor(who, l, sp), a = rs(amount, l, sp);
    return { en: `${n} paid this month's remaining ${a} salary — shall I save it?`, hi: sp ? `${n} से इस महीने की बाकी ${a} तनख्वाह मिली, लिख दूँ?` : `${n} se is mahine ki baaki ${a} tankhwah mili — likh doon?`, mr: `${n} यांच्याकडून या महिन्याचा बाकी ${a} पगार मिळाला, लिहू का?`, kn: `${n} ಅವರಿಂದ ಈ ತಿಂಗಳ ಬಾಕಿ ${a} ಸಂಬಳ ಸಿಕ್ಕಿತು, ಬರೆಯಲಾ?`, ta: `${n} அவர்களிடமிருந்து இந்த மாத மீதிச் சம்பளம் ${a} கிடைத்தது, எழுதட்டுமா?`, te: `${n} గారి నుండి ఈ నెల మిగిలిన జీతం ${a} వచ్చింది, రాయనా?` }[l];
  }, lang);
}

// ---------------------------------------------------------------- after saving

export const saved = {
  plain(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Saved.", hi: sp ? "लिख लिया।" : "Likh liya.", mr: "लिहून ठेवलं.", kn: "ಬರೆದುಕೊಂಡೆ.", ta: "எழுதிக்கொண்டேன்.", te: "రాసుకున్నాను." }[l]), lang);
  },
  /** "Likh liya. Is mahine ab tak ₹800 advance." */
  advance(monthTotal: number, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `Saved. ${rs(monthTotal, l, sp)} in advances this month.`, hi: sp ? `लिख लिया। इस महीने अब तक ${rs(monthTotal, l, sp)} एडवांस।` : `Likh liya. Is mahine ab tak ${rs(monthTotal, l, sp)} advance.`, mr: `लिहून ठेवलं. या महिन्यात आतापर्यंत ${rs(monthTotal, l, sp)} उचल.`, kn: `ಬರೆದುಕೊಂಡೆ. ಈ ತಿಂಗಳು ಇಲ್ಲಿಯವರೆಗೆ ${rs(monthTotal, l, sp)} ಅಡ್ವಾನ್ಸ್.`, ta: `எழுதிக்கொண்டேன். இந்த மாதம் இதுவரை ${rs(monthTotal, l, sp)} அட்வான்ஸ்.`, te: `రాసుకున్నాను. ఈ నెల ఇప్పటివరకు ${rs(monthTotal, l, sp)} అడ్వాన్స్.` }[l]), lang);
  },
  /** After money to pay / a payment: what is now left to pay that person. */
  ledger(who: Who, left: number, lang: L): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(who, l, sp);
      if (left === 0) return { en: `Saved. Nothing left to pay ${n}.`, hi: sp ? `लिख लिया। ${n} का सब चुक गया।` : `Likh liya. ${n} ka sab chuk gaya.`, mr: `लिहून ठेवलं. ${n} यांचे सगळे चुकते.`, kn: `ಬರೆದುಕೊಂಡೆ. ${n} ಅವರ ಲೆಕ್ಕ ಎಲ್ಲಾ ತೀರಿತು.`, ta: `எழுதிக்கொண்டேன். ${n} அவர்களின் கணக்கு முழுதும் தீர்ந்தது.`, te: `రాసుకున్నాను. ${n} గారి లెక్క అంతా తీరింది.` }[l];
      return { en: `Saved. ${rs(left, l, sp)} left to pay ${n}.`, hi: sp ? `लिख लिया। ${n} को अब ${rs(left, l, sp)} देना बाकी।` : `Likh liya. ${n} ko ab ${rs(left, l, sp)} dena baaki.`, mr: `लिहून ठेवलं. ${n} यांना आता ${rs(left, l, sp)} द्यायचे बाकी.`, kn: `ಬರೆದುಕೊಂಡೆ. ${n} ಅವರಿಗೆ ಇನ್ನೂ ${rs(left, l, sp)} ಕೊಡಬೇಕು.`, ta: `எழுதிக்கொண்டேன். ${n} அவர்களுக்கு இன்னும் ${rs(left, l, sp)} கொடுக்க வேண்டும்.`, te: `రాసుకున్నాను. ${n} గారికి ఇంకా ${rs(left, l, sp)} ఇవ్వాలి.` }[l];
    }, lang);
  },
  personUpdated(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `Saved: ${name} updated.`, hi: sp ? `${name} का बदलाव लिख लिया।` : `${name} ka badlav likh liya.`, mr: `${name} यांचा बदल नोंदवला.`, kn: `${name} ಬದಲಾವಣೆ ಉಳಿಸಲಾಯಿತು.`, ta: `${name} மாற்றம் சேமிக்கப்பட்டது.`, te: `${name} మార్పు సేవ్ అయింది.` }[l]), lang);
  },
  household(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `${name} added.`, hi: sp ? `${name} जुड़ गया।` : `${name} jud gaya.`, mr: `${name} जोडले.`, kn: `${name} ಸೇರಿಸಲಾಯಿತು.`, ta: `${name} சேர்க்கப்பட்டது.`, te: `${name} చేర్చబడింది.` }[l]), lang);
  },
};

// ---------------------------------------------------------------- "aur batao": the detail behind the last answer

export interface DetailRow {
  label: Record<L, string>;
  hl?: string; // Hinglish (Latin) label for the Hinglish screen; label.hi (Devanagari) is spoken
  amount: number;
}

/** Reads up to five rows behind the last answer: "₹3,000 monthly salary, ₹300 advances received, ₹2,700 due." */
export function detail(rows: DetailRow[], lang: L): PhraseFn {
  return reply((l, sp) => {
    if (!rows.length) return { en: "There is nothing more recorded.", hi: sp ? "इससे ज़्यादा कुछ लिखा नहीं है।" : "Isse zyada kuch likha nahi hai.", mr: "यापेक्षा जास्त काही नोंदलेले नाही.", kn: "ಇದಕ್ಕಿಂತ ಹೆಚ್ಚು ಏನೂ ಬರೆದಿಲ್ಲ.", ta: "இதற்கு மேல் எதுவும் பதியவில்லை.", te: "ఇంతకంటే ఎక్కువ ఏమీ రాయలేదు." }[l];
    const label = (r: DetailRow) => (l === "hi" && !sp ? r.hl ?? r.label.en : r.label[l]);
    const shown = rows.slice(0, 5).map((r) => `${label(r).replace(/^[−+=]\s*/, "")} ${rs(r.amount, l, sp)}`);
    const more = rows.length > 5 ? { en: `, and ${rows.length - 5} more`, hi: sp ? `, और ${rows.length - 5}` : `, aur ${rows.length - 5}`, mr: `, आणि आणखी ${rows.length - 5}`, kn: `, ಮತ್ತು ಇನ್ನೂ ${rows.length - 5}`, ta: `, மேலும் ${rows.length - 5}`, te: `, ఇంకా ${rows.length - 5}` }[l] : "";
    return `${shown.join(", ")}${more}${l === "hi" && sp ? "।" : "."}`;
  }, lang);
}

/** Words that ask for the detail behind the last answer. */
export const DETAIL_WORDS = /^\s*(aur batao|aur bataiye|aur bolo|detail|details|sab batao|poora batao|pura batao|vistaar se|tell me more|more detail|more details|break ?down|और बताओ|और बताइए|पूरा बताओ|विस्तार से|आणखी सांगा|सविस्तर सांगा|तपशील|ಇನ್ನಷ್ಟು ಹೇಳಿ|ವಿವರ|இன்னும் சொல்லுங்க|விவரம்|ఇంకా చెప్పండి|వివరాలు)(?=\s|$|[?.!।,])/i;

// ---------------------------------------------------------------- voice control (plan.md Phase 3)

export type Place = "assistant" | "records" | "people" | "overview" | "settings" | "profiles" | "work" | "language" | "account" | "pod" | "menu";

export const voice = {
  /** Spoken after a voice navigation, so she knows where she is without looking. */
  opened(place: Place, lang: L, partyName?: string): PhraseFn {
    return reply((l, sp) => {
      if (partyName) return { en: `Opened ${partyName}.`, hi: sp ? `${partyName} का पेज खोल दिया।` : `${partyName} ka page khol diya.`, mr: `${partyName} यांचे पान उघडले.`, kn: `${partyName} ಪುಟ ತೆರೆಯಲಾಗಿದೆ.`, ta: `${partyName} பக்கம் திறக்கப்பட்டது.`, te: `${partyName} పేజీ తెరిచాను.` }[l];
      const t: Record<Place, Record<L, [string, string]>> = {
        assistant: { en: ["Back to the assistant.", ""], hi: ["Wapas aa gaye.", "वापस आ गए।"], mr: ["परत आलो.", ""], kn: ["ಮತ್ತೆ ಬಂದೆವು.", ""], ta: ["திரும்ப வந்தோம்.", ""], te: ["మళ్ళీ వచ్చాం.", ""] },
        records: { en: ["Opened your records.", ""], hi: ["Records khol diye.", "रिकॉर्ड खोल दिए।"], mr: ["नोंदी उघडल्या.", ""], kn: ["ನಿಮ್ಮ ದಾಖಲೆಗಳನ್ನು ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["உங்கள் பதிவுகள் திறக்கப்பட்டன.", ""], te: ["మీ రికార్డులు తెరిచాను.", ""] },
        people: { en: ["Opened people and jobs.", ""], hi: ["Log aur kaam khol diye.", "लोग और काम खोल दिए।"], mr: ["लोक आणि कामे उघडली.", ""], kn: ["ಜನರು ಮತ್ತು ಕೆಲಸಗಳನ್ನು ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["ஆட்கள், வேலைகள் திறக்கப்பட்டன.", ""], te: ["మనుషులు, పనులు తెరిచాను.", ""] },
        overview: { en: ["Opened the overview.", ""], hi: ["Saransh khol diya.", "सारांश खोल दिया।"], mr: ["आढावा उघडला.", ""], kn: ["ಸಾರಾಂಶ ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["சுருக்கம் திறக்கப்பட்டது.", ""], te: ["సారాంశం తెరిచాను.", ""] },
        settings: { en: ["Opened settings.", ""], hi: ["Settings khol di.", "सेटिंग्स खोल दी।"], mr: ["सेटिंग्ज उघडल्या.", ""], kn: ["ಸೆಟ್ಟಿಂಗ್ಸ್ ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["அமைப்புகள் திறக்கப்பட்டன.", ""], te: ["సెట్టింగ్స్ తెరిచాను.", ""] },
        profiles: { en: ["Opened profiles. Tap one to open it.", ""], hi: ["Profiles khol diye. Kholne ke liye ek dabaiye.", "प्रोफ़ाइल खोल दिए। खोलने के लिए एक दबाइए।"], mr: ["प्रोफाइल उघडले. उघडायला एक दाबा.", ""], kn: ["ಪ್ರೊಫೈಲ್‌ಗಳನ್ನು ತೆರೆಯಲಾಗಿದೆ. ತೆರೆಯಲು ಒಂದನ್ನು ಒತ್ತಿ.", ""], ta: ["சுயவிவரங்கள் திறக்கப்பட்டன. திறக்க ஒன்றைத் தொடுங்கள்.", ""], te: ["ప్రొఫైల్‌లు తెరిచాను. తెరవడానికి ఒకటి నొక్కండి.", ""] },
        work: { en: ["Opened My work.", ""], hi: ["Mera kaam khol diya.", "मेरा काम खोल दिया।"], mr: ["माझे काम उघडले.", ""], kn: ["ನನ್ನ ಕೆಲಸ ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["என் வேலை திறக்கப்பட்டது.", ""], te: ["నా పని తెరిచాను.", ""] },
        language: { en: ["Opened the screen language.", ""], hi: ["Bhasha khol di.", "भाषा खोल दी।"], mr: ["भाषा उघडली.", ""], kn: ["ಭಾಷೆ ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["மொழி திறக்கப்பட்டது.", ""], te: ["భాష తెరిచాను.", ""] },
        account: { en: ["Opened your account and online copy.", ""], hi: ["Account khol diya.", "अकाउंट खोल दिया।"], mr: ["खाते उघडले.", ""], kn: ["ಖಾತೆ ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["கணக்கு திறக்கப்பட்டது.", ""], te: ["ఖాతా తెరిచాను.", ""] },
        pod: { en: ["Opened the Echo Pod.", ""], hi: ["Echo Pod khol diya.", "इको पॉड खोल दिया।"], mr: ["Echo Pod उघडले.", ""], kn: ["Echo Pod ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["Echo Pod திறக்கப்பட்டது.", ""], te: ["Echo Pod తెరిచాను.", ""] },
        menu: { en: ["Opened More.", ""], hi: ["Aur options khol diye.", "और विकल्प खोल दिए।"], mr: ["अधिक पर्याय उघडले.", ""], kn: ["ಇನ್ನಷ್ಟು ಆಯ್ಕೆಗಳನ್ನು ತೆರೆಯಲಾಗಿದೆ.", ""], ta: ["மேலும் விருப்பங்கள் திறக்கப்பட்டன.", ""], te: ["మరిన్ని ఎంపికలు తెరిచాను.", ""] },
      };
      const [screen, speech] = t[place][l];
      return sp && speech ? speech : screen;
    }, lang);
  },
  /** "madad": three things she can say right now. */
  help(lang: L, opts: { draft: boolean; name: string }): PhraseFn {
    return reply((l, sp) => {
      const n = opts.name;
      if (opts.draft) return { en: "Say 'yes' to save, 'no, three hundred' to change it, or 'cancel'.", hi: sp ? "सेव के लिए 'हाँ', बदलने के लिए 'नहीं, तीन सौ', हटाने के लिए 'छोड़ो' बोलिए।" : "Save ke liye 'haan', badalne ke liye 'nahi, teen sau', hatane ke liye 'chhodo' boliye.", mr: "जतन करायला 'हो', बदलायला 'नाही, तीनशे', काढायला 'रद्द' सांगा.", kn: "ಉಳಿಸಲು 'ಹೌದು', ಬದಲಿಸಲು 'ಇಲ್ಲ, ಮುನ್ನೂರು', ತೆಗೆಯಲು 'ಬೇಡ' ಎನ್ನಿ.", ta: "சேமிக்க 'ஆமா', மாற்ற 'இல்லை, முன்னூறு', நீக்க 'வேண்டாம்' என்று சொல்லுங்கள்.", te: "సేవ్ చేయడానికి 'అవును', మార్చడానికి 'కాదు, మూడు వందలు', తీసేయడానికి 'వద్దు' అనండి." }[l];
      return { en: `Try: '${n} gave me 500 advance', 'how much does ${n} owe me', 'add Ravi', or 'show records'.`, hi: sp ? `ऐसे बोलिए: '${n} से पाँच सौ एडवांस मिला', '${n} का कितना हुआ', 'रवि को जोड़ो', या 'रिकॉर्ड दिखाओ'।` : `Aise boliye: '${n} se ₹500 advance mila', '${n} ka kitna hua', 'Ravi ko jodo', ya 'records dikhao'.`, mr: `असं सांगा: '${n} कडून पाचशे उचल मिळाली', '${n} चा हिशोब किती झाला', किंवा 'नोंदी दाखवा'.`, kn: `ಹೀಗೆ ಹೇಳಿ: '${n} ಐನೂರು ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು', '${n} ಲೆಕ್ಕ ಎಷ್ಟು', ಅಥವಾ 'ದಾಖಲೆ ತೋರಿಸು'.`, ta: `இப்படிச் சொல்லுங்கள்: '${n} ஐநூறு அட்வான்ஸ் கொடுத்தாங்க', '${n} கணக்கு எவ்வளவு', அல்லது 'பதிவுகளைக் காட்டு'.`, te: `ఇలా చెప్పండి: '${n} ఐదు వందలు అడ్వాన్స్ ఇచ్చారు', '${n} లెక్క ఎంత', లేదా 'రికార్డులు చూపించు'.` }[l];
    }, lang);
  },
  /** "Hello", "kaise ho", "thank you": a friendly answer and what she can say, never a lookup. */
  greeting(lang: L, thanks: boolean): PhraseFn {
    return reply((l, sp) => (thanks
      ? { en: "You're welcome. Tell me whenever you want to write something.", hi: sp ? "कोई बात नहीं। जब भी कुछ लिखना हो, बोलिए।" : "Koi baat nahi. Jab bhi kuch likhna ho, boliye.", mr: "काही हरकत नाही. काही लिहायचं असेल तेव्हा सांगा.", kn: "ಪರವಾಗಿಲ್ಲ. ಏನಾದರೂ ಬರೆಯಬೇಕಾದಾಗ ಹೇಳಿ.", ta: "பரவாயில்லை. எதாவது எழுதணும்னா சொல்லுங்க.", te: "పర్వాలేదు. ఏదైనా రాయాలంటే చెప్పండి." }
      : { en: "Namaste! I'm here. Tell me what to write, or ask about anyone's account.", hi: sp ? "नमस्ते! मैं ठीक हूँ। बोलिए, क्या लिखना है, या किसी का हिसाब पूछिए।" : "Namaste! Main theek hoon. Boliye, kya likhna hai, ya kisi ka hisaab poochhiye.", mr: "नमस्कार! मी ठीक आहे. काय लिहायचं ते सांगा, किंवा कोणाचा हिशोब विचारा.", kn: "ನಮಸ್ಕಾರ! ನಾನು ಚೆನ್ನಾಗಿದ್ದೇನೆ. ಏನು ಬರೆಯಬೇಕು ಹೇಳಿ, ಅಥವಾ ಯಾರದಾದರೂ ಲೆಕ್ಕ ಕೇಳಿ.", ta: "வணக்கம்! நான் நல்லா இருக்கேன். என்ன எழுதணும்னு சொல்லுங்க, இல்லன்னா யாரோட கணக்காவது கேளுங்க.", te: "నమస్కారం! నేను బాగున్నాను. ఏం రాయాలో చెప్పండి, లేదా ఎవరి లెక్కైనా అడగండి." })[l], lang);
  },
  ended(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Okay, I'll stop listening.", hi: sp ? "ठीक है, अब नहीं सुनूँगी।" : "Theek hai, ab nahi sunungi.", mr: "ठीक आहे, आता ऐकणं थांबवते.", kn: "ಸರಿ, ಈಗ ಕೇಳುವುದನ್ನು ನಿಲ್ಲಿಸುತ್ತೇನೆ.", ta: "சரி, இனி கேட்பதை நிறுத்துகிறேன்.", te: "సరే, ఇక వినడం ఆపుతాను." }[l]), lang);
  },
  /** "ruko" / "ek minute": someone needs her. Nothing is lost; the draft stays on screen. */
  paused(lang: L, draft: boolean): PhraseFn {
    return reply((l, sp) => (draft
      ? { en: "Okay, I'll wait. Your entry is still on screen; tap the mic when you're ready.", hi: sp ? "ठीक है, रुकती हूँ। आपकी एंट्री स्क्रीन पर है, तैयार हों तो माइक दबाइए।" : "Theek hai, rukti hoon. Aapki entry screen par hai — taiyaar hon to mic dabaiye.", mr: "ठीक आहे, थांबते. तुमची नोंद स्क्रीनवर आहे, तयार झाल्यावर माइक दाबा.", kn: "ಸರಿ, ಕಾಯುತ್ತೇನೆ. ನಿಮ್ಮ ನಮೂದು ಪರದೆಯ ಮೇಲಿದೆ; ಸಿದ್ಧವಾದಾಗ ಮೈಕ್ ಒತ್ತಿ.", ta: "சரி, காத்திருக்கிறேன். உங்கள் பதிவு திரையில் உள்ளது; தயாரானதும் மைக்கைத் தொடுங்கள்.", te: "సరే, ఆగుతాను. మీ నమోదు స్క్రీన్ మీద ఉంది; సిద్ధమైనప్పుడు మైక్ నొక్కండి." }
      : { en: "Okay, I'll wait. Tap the mic when you're ready.", hi: sp ? "ठीक है, रुकती हूँ। तैयार हों तो माइक दबाइए।" : "Theek hai, rukti hoon. Taiyaar hon to mic dabaiye.", mr: "ठीक आहे, थांबते. तयार झाल्यावर माइक दाबा.", kn: "ಸರಿ, ಕಾಯುತ್ತೇನೆ. ಸಿದ್ಧವಾದಾಗ ಮೈಕ್ ಒತ್ತಿ.", ta: "சரி, காத்திருக்கிறேன். தயாரானதும் மைக்கைத் தொடுங்கள்.", te: "సరే, ఆగుతాను. సిద్ధమైనప్పుడు మైక్ నొక్కండి." })[l], lang);
  },
  /** Her answer to "likh doon?" came mixed with other talk: ask for just yes or no. */
  sideTalk(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "I heard other talk too. If the entry is right, just say yes.", hi: sp ? "बीच में किसी और की बात भी आ गई। एंट्री सही है तो सिर्फ़ हाँ बोलिए।" : "Beech mein kisi aur ki baat bhi aa gayi. Entry sahi hai to sirf haan boliye.", mr: "मध्ये दुसऱ्याचं बोलणंही आलं. नोंद बरोबर असेल तर फक्त हो सांगा.", kn: "ಮಧ್ಯದಲ್ಲಿ ಬೇರೆಯವರ ಮಾತೂ ಕೇಳಿಸಿತು. ನಮೂದು ಸರಿ ಇದ್ದರೆ 'ಹೌದು' ಎನ್ನಿ ಸಾಕು.", ta: "இடையில் வேறு யாரோ பேசியதும் கேட்டது. பதிவு சரியென்றால் 'ஆமா' என்று மட்டும் சொல்லுங்கள்.", te: "మధ్యలో వేరేవాళ్ళ మాటలు కూడా వినిపించాయి. నమోదు సరైతే 'అవును' అంటే చాలు." }[l]), lang);
  },
  goOn(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Go ahead.", hi: sp ? "बोलिए।" : "Boliye.", mr: "बोला.", kn: "ಹೇಳಿ.", ta: "சொல்லுங்கள்.", te: "చెప్పండి." }[l]), lang);
  },
  unmuted(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Voice is on.", hi: sp ? "आवाज़ चालू है।" : "Awaaz chalu hai.", mr: "आवाज चालू आहे.", kn: "ಧ್ವನಿ ಆನ್ ಆಗಿದೆ.", ta: "குரல் இயங்குகிறது.", te: "గొంతు ఆన్‌లో ఉంది." }[l]), lang);
  },
  muted(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Voice off. Say 'voice on' to hear me again.", hi: sp ? "आवाज़ बंद। फिर सुनने के लिए 'आवाज़ चालू' बोलिए।" : "Awaaz band. Phir sunne ke liye 'awaaz chalu' boliye.", mr: "आवाज बंद. पुन्हा ऐकायला 'आवाज चालू' सांगा.", kn: "ಧ್ವನಿ ಆಫ್. ಮತ್ತೆ ಕೇಳಲು 'ಧ್ವನಿ ಆನ್' ಎನ್ನಿ.", ta: "குரல் அணைந்தது. மீண்டும் கேட்க 'குரல் ஆன்' என்று சொல்லுங்கள்.", te: "గొంతు ఆఫ్. మళ్ళీ వినడానికి 'గొంతు ఆన్' అనండి." }[l]), lang);
  },
  /** Confirms the new spoken language, spoken in that language; every screen names the target language. */
  language(target: L): PhraseFn {
    const latin = LANG_NAME_EN[target];
    const deva = { en: "अंग्रेज़ी", hi: "हिंदी", mr: "मराठी", kn: "कन्नड़", ta: "तमिल", te: "तेलुगु" }[target];
    const mrIn = { en: "इंग्रजीत", hi: "हिंदीत", mr: "मराठीत", kn: "कन्नडमध्ये", ta: "तमिळमध्ये", te: "तेलुगूमध्ये" }[target];
    // Each southern sentence names the target in its own script, e.g. Kannada says "ಕನ್ನಡದಲ್ಲಿ" for Kannada.
    const knIn = { en: "ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ", hi: "ಹಿಂದಿಯಲ್ಲಿ", mr: "ಮರಾಠಿಯಲ್ಲಿ", kn: "ಕನ್ನಡದಲ್ಲಿ", ta: "ತಮಿಳಿನಲ್ಲಿ", te: "ತೆಲುಗಿನಲ್ಲಿ" }[target];
    const taIn = { en: "ஆங்கிலத்தில்", hi: "இந்தியில்", mr: "மராத்தியில்", kn: "கன்னடத்தில்", ta: "தமிழில்", te: "தெலுங்கில்" }[target];
    const teIn = { en: "ఇంగ్లీషులో", hi: "హిందీలో", mr: "మరాఠీలో", kn: "కన్నడలో", ta: "తమిళంలో", te: "తెలుగులో" }[target];
    return reply((l, sp) => ({
      en: `Okay, I'll speak ${latin} now.`,
      hi: sp ? `ठीक है, अब ${deva} में बोलूँगी।` : `Theek hai, ab ${latin} mein bolungi.`,
      mr: `ठीक आहे, आता ${mrIn} बोलते.`,
      kn: `ಸರಿ, ಈಗ ${knIn} ಮಾತಾಡುತ್ತೇನೆ.`,
      ta: `சரி, இனி ${taIn} பேசுகிறேன்.`,
      te: `సరే, ఇక ${teIn} మాట్లాడతాను.`,
    }[l]), target);
  },
  /** Not understood the first time: one example relevant to what she seemed to be doing. */
  notUnderstood(lang: L, topic: "money" | "add" | "general", name: string): PhraseFn {
    return reply((l, sp) => {
      const ex = {
        money: { en: `'${name} gave me 500 advance'`, hi: sp ? `'${name} से पाँच सौ एडवांस मिला'` : `'${name} se ₹500 advance mila'`, mr: `'${name} कडून पाचशे उचल मिळाली'`, kn: `'${name} ಐನೂರು ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು'`, ta: `'${name} ஐநூறு அட்வான்ஸ் கொடுத்தாங்க'`, te: `'${name} ఐదు వందలు అడ్వాన్స్ ఇచ్చారు'` },
        add: { en: "'Add Mehta House, four thousand a month'", hi: sp ? "'नया घर, मेहता हाउस, चार हज़ार महीना'" : "'Naya ghar, Mehta House, chaar hazaar mahina'", mr: "'नवीन घर, मेहता हाऊस, चार हजार महिना'", kn: "'ಹೊಸ ಮನೆ, ಮೆಹ್ತಾ ಹೌಸ್, ತಿಂಗಳಿಗೆ ನಾಲ್ಕು ಸಾವಿರ'", ta: "'புது வீடு, மேத்தா ஹவுஸ், மாதம் நாலாயிரம்'", te: "'కొత్త ఇల్లు, మెహతా హౌస్, నెలకు నాలుగు వేలు'" },
        general: { en: `'how much does ${name} owe me'`, hi: sp ? `'${name} का कितना हुआ'` : `'${name} ka kitna hua'`, mr: `'${name} चा हिशोब किती झाला'`, kn: `'${name} ಲೆಕ್ಕ ಎಷ್ಟು'`, ta: `'${name} கணக்கு எவ்வளவு'`, te: `'${name} లెక్క ఎంత'` },
      }[topic][l];
      return { en: `I didn't catch that. Try ${ex}.`, hi: sp ? `समझ नहीं आया। ऐसे बोलिए: ${ex}।` : `Samajh nahi aaya. Aise boliye: ${ex}.`, mr: `समजलं नाही. असं सांगा: ${ex}.`, kn: `ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಹೀಗೆ ಹೇಳಿ: ${ex}.`, ta: `புரியவில்லை. இப்படிச் சொல்லுங்கள்: ${ex}.`, te: `అర్థం కాలేదు. ఇలా చెప్పండి: ${ex}.` }[l];
    }, lang);
  },
  /** Not understood twice in a row: never a dead end. */
  stillNotUnderstood(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Still didn't catch that. Say it again, or say 'help'.", hi: sp ? "अभी भी समझ नहीं आया। फिर से बोलिए, या 'मदद' बोलिए।" : "Abhi bhi samajh nahi aaya. Phir se boliye, ya 'madad' boliye.", mr: "अजूनही समजलं नाही. पुन्हा सांगा, किंवा 'मदत' म्हणा.", kn: "ಇನ್ನೂ ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ, ಅಥವಾ 'ಸಹಾಯ' ಎನ್ನಿ.", ta: "இன்னும் புரியவில்லை. மீண்டும் சொல்லுங்கள், அல்லது 'உதவி' என்று சொல்லுங்கள்.", te: "ఇంకా అర్థం కాలేదు. మళ్ళీ చెప్పండి, లేదా 'సహాయం' అనండి." }[l]), lang);
  },
  /** Recognition needs the network: said aloud (the voice itself may work offline), the draft is kept. */
  offline(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "No internet right now. Use the buttons, or speak again later.", hi: sp ? "अभी इंटरनेट नहीं है। बटन से लिखिए, या बाद में बोलिए।" : "Abhi internet nahi hai. Button se likhiye, ya baad mein boliye.", mr: "आत्ता इंटरनेट नाही. बटणं वापरा, किंवा नंतर बोला.", kn: "ಈಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ಬಟನ್ ಬಳಸಿ, ಅಥವಾ ನಂತರ ಮತ್ತೆ ಮಾತಾಡಿ.", ta: "இப்போது இணையம் இல்லை. பட்டன்களைப் பயன்படுத்துங்கள், அல்லது பிறகு பேசுங்கள்.", te: "ఇప్పుడు ఇంటర్నెట్ లేదు. బటన్లు వాడండి, లేదా తర్వాత మళ్ళీ మాట్లాడండి." }[l]), lang);
  },
  /** "Kitna mila?" with no name: what came in today and this month (the same figures as the Today screen). */
  cameIn(today: number, month: number, lang: L): PhraseFn {
    return reply((l, sp) => {
      const d = rs(today, l, sp), m = rs(month, l, sp);
      return {
        en: `Today you got ${d}. This month, ${m} so far.`,
        hi: sp ? `आज ${d} मिले। इस महीने अब तक ${m}।` : `Aaj ${d} mile. Is mahine ab tak ${m}.`,
        mr: `आज ${d} मिळाले. या महिन्यात आतापर्यंत ${m}.`,
        kn: `ಇವತ್ತು ${d} ಸಿಕ್ಕಿತು. ಈ ತಿಂಗಳು ಇಲ್ಲಿಯವರೆಗೆ ${m}.`,
        ta: `இன்று ${d} கிடைத்தது. இந்த மாதம் இதுவரை ${m}.`,
        te: `ఈరోజు ${d} వచ్చింది. ఈ నెల ఇప్పటివరకు ${m}.`,
      }[l];
    }, lang);
  },
  /** No internet, a new entry: her words are kept; the app calls her back when the internet returns. */
  kept(lang: L): PhraseFn {
    return reply((l, sp) => ({
      en: "No internet right now. Your request is noted. When the internet is back, I will call you and reply.",
      hi: sp ? "अभी इंटरनेट नहीं है। आपकी बात नोट कर ली है। इंटरनेट आते ही मैं कॉल करके जवाब दूँगा।" : "Abhi internet nahi hai. Aapki baat note kar li hai. Internet aate hi main call karke jawaab dunga.",
      mr: "आत्ता इंटरनेट नाही. तुमची विनंती नोंदवली आहे. इंटरनेट आल्यावर मी कॉल करून उत्तर देईन.",
      kn: "ಈಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ನಿಮ್ಮ ಮಾತನ್ನು ಬರೆದಿಟ್ಟಿದ್ದೇನೆ. ಇಂಟರ್ನೆಟ್ ಬಂದ ತಕ್ಷಣ ಕಾಲ್ ಮಾಡಿ ಉತ್ತರಿಸುತ್ತೇನೆ.",
      ta: "இப்போது இணையம் இல்லை. உங்கள் கோரிக்கை குறித்துக்கொள்ளப்பட்டது. இணையம் வந்ததும் அழைத்து பதில் சொல்கிறேன்.",
      te: "ఇప్పుడు ఇంటర్నెట్ లేదు. మీ మాట నోట్ చేసుకున్నాను. ఇంటర్నెట్ రాగానే కాల్ చేసి జవాబు చెబుతాను.",
    })[l], lang);
  },
  /** The phone can't listen without internet (no offline language pack): her voice is recorded and kept instead. */
  keepAgain(lang: L): PhraseFn {
    return reply((l, sp) => ({
      en: "No internet. Say it once more: I will keep your voice and call you back.",
      hi: sp ? "इंटरनेट नहीं है। एक बार फिर बोलिए: आपकी आवाज़ रख लूँगा और बाद में कॉल करूँगा।" : "Internet nahi hai. Ek baar phir boliye: aapki awaaz rakh lunga aur baad mein call karunga.",
      mr: "इंटरनेट नाही. पुन्हा एकदा सांगा: तुमचा आवाज ठेवतो आणि नंतर कॉल करतो.",
      kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ: ನಿಮ್ಮ ಧ್ವನಿ ಇಟ್ಟು ನಂತರ ಕಾಲ್ ಮಾಡುತ್ತೇನೆ.",
      ta: "இணையம் இல்லை. இன்னொரு முறை சொல்லுங்கள்: உங்கள் குரலை வைத்து பிறகு அழைக்கிறேன்.",
      te: "ఇంటర్నెట్ లేదు. మళ్ళీ ఒకసారి చెప్పండి: మీ గొంతు దాచి తర్వాత కాల్ చేస్తాను.",
    })[l], lang);
  },
  /** The server's daily Sarvam calls are used up: the phone's own listening takes over, so she just says it again. */
  cloudLimit(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Today's online voice limit is used up. I'll listen with the phone's own voice now. Please say it again.", hi: sp ? "आज की ऑनलाइन आवाज़ की सीमा पूरी हो गई। अब फ़ोन की अपनी आवाज़ से सुनूँगी। फिर से बोलिए।" : "Aaj ki online aawaz ki seema poori ho gayi. Ab phone ki apni aawaz se sunungi. Phir se boliye.", mr: "आजची ऑनलाइन आवाजाची मर्यादा संपली. आता फोनच्या स्वतःच्या आवाजाने ऐकेन. पुन्हा सांगा.", kn: "ಇಂದಿನ ಆನ್‌ಲೈನ್ ಧ್ವನಿ ಮಿತಿ ಮುಗಿದಿದೆ. ಈಗ ಫೋನಿನ ಸ್ವಂತ ಧ್ವನಿಯಿಂದ ಕೇಳುತ್ತೇನೆ. ಮತ್ತೆ ಹೇಳಿ.", ta: "இன்றைய ஆன்லைன் குரல் வரம்பு முடிந்தது. இனி போனின் சொந்தக் குரலால் கேட்கிறேன். மீண்டும் சொல்லுங்கள்.", te: "ఈరోజు ఆన్‌లైన్ గొంతు పరిమితి అయిపోయింది. ఇప్పుడు ఫోన్ సొంత గొంతుతో వింటాను. మళ్ళీ చెప్పండి." }[l]), lang);
  },
};

// ---------------------------------------------------------------- the agent's thinking replies

/**
 * "Who owes me / kisko kitna dena baaki hai?" in the app's own words, from the same due-now list as the facts
 * sheet: "Abhi aapko kul ₹12,000 lena baaki hai: Sharma ji ₹5,000, Rushikesh ₹2,000, Ayush ₹5,000 udhaar.
 * Abhishek ne ₹200 zyada diye."
 */
export function dueNowAnswer(items: { name: string; together: number; left: number; udhaar: number; extra: number }[], total: number, lang: L): PhraseFn {
  const open = items.filter((x) => x.together > 0);
  const extra = items.filter((x) => x.extra > 0);
  const UDH = { en: "udhaar", hi: "udhaar", mr: "उधार", kn: "ಸಾಲ", ta: "கடன்", te: "అప్పు" } as const;
  return reply((l, sp) => {
    const udh = l === "hi" && sp ? "उधार" : UDH[l];
    const names = open.slice(0, 6).map((x) => `${x.name} ${rs(x.together, l, sp)}${!x.left && x.udhaar ? ` ${udh}` : ""}`).join(", ") + (open.length > 6 ? ", …" : "");
    const t = rs(total, l, sp);
    const head = !open.length
      ? { en: "Nobody owes you anything right now.", hi: sp ? "अभी किसी से कुछ लेना बाकी नहीं।" : "Abhi kisi se kuch lena baaki nahi.", mr: "आत्ता कोणाकडूनही काही घेणे बाकी नाही.", kn: "ಈಗ ಯಾರಿಂದಲೂ ಏನೂ ಬರಬೇಕಿಲ್ಲ.", ta: "இப்போது யாரிடமிருந்தும் எதுவும் வர வேண்டியதில்லை.", te: "ఇప్పుడు ఎవరి నుండీ ఏమీ రావాల్సింది లేదు." }[l]
      : { en: `Right now ${t} is due to you in all: ${names}.`, hi: sp ? `अभी आपको कुल ${t} लेना बाकी है: ${names}।` : `Abhi aapko kul ${t} lena baaki hai: ${names}.`, mr: `आत्ता एकूण ${t} घेणे बाकी आहे: ${names}.`, kn: `ಈಗ ಒಟ್ಟು ${t} ಬರಬೇಕು: ${names}.`, ta: `இப்போது மொத்தம் ${t} வர வேண்டும்: ${names}.`, te: `ఇప్పుడు మొత్తం ${t} రావాలి: ${names}.` }[l];
    const more = extra.slice(0, 3).map((x) => {
      const a = rs(x.extra, l, sp);
      return { en: `${x.name} paid ${a} extra.`, hi: sp ? `${x.name} ने ${a} ज़्यादा दिए।` : `${x.name} ne ${a} zyada diye.`, mr: `${x.name} यांनी ${a} जास्त दिले.`, kn: `${x.name} ${a} ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದಾರೆ.`, ta: `${x.name} ${a} கூடுதலாகக் கொடுத்தார்.`, te: `${x.name} ${a} ఎక్కువ ఇచ్చారు.` }[l];
    });
    return [head, ...more].join(" ");
  }, lang);
}

const ASK_SAVE = (l: L, sp: boolean) => ({ en: "shall I save it?", hi: sp ? "लिख दूँ?" : "likh doon?", mr: "लिहू का?", kn: "ಬರೆಯಲಾ?", ta: "எழுதட்டுமா?", te: "రాయనా?" }[l]);

/**
 * Money from a tenant / student / workplace, set against what was still due this month:
 * "Abhishek se ₹3,000 mile. Baaki sirf ₹2,800 tha, to ₹200 zyada mile — likh doon?"
 */
export function paymentReadBack(who: Who, amount: number, pending: number, rent: boolean, lang: L): PhraseFn {
  return reply((l, sp) => {
    const n = nameFor(who, l, sp), a = rs(amount, l, sp), p = rs(pending, l, sp), ask = ASK_SAVE(l, sp);
    const what = rent ? { en: "rent", hi: sp ? "किराया" : "kiraya", mr: "भाडे", kn: "ಬಾಡಿಗೆ", ta: "வாடகை", te: "అద్దె" }[l]
      : { en: "salary", hi: sp ? "तनख्वाह" : "tankhwah", mr: "पगार", kn: "ಸಂಬಳ", ta: "சம்பளம்", te: "జీతం" }[l];
    if (pending <= 0) return {
      en: `${n} paid ${a}. This month's ${what} was already fully paid, so all ${a} is extra — ${ask}`,
      hi: sp ? `${n} से ${a} मिले। इस महीने का हिसाब पहले ही पूरा था, तो ये पूरे ${a} ज़्यादा हैं। ${ask}` : `${n} se ${a} mile. Is mahine ka hisaab pehle hi poora tha, to ye poore ${a} zyada hain — ${ask}`,
      mr: `${n} यांच्याकडून ${a} मिळाले. या महिन्याचे ${what} आधीच पूर्ण मिळाले होते, म्हणून हे सर्व ${a} जास्त आहेत. ${ask}`,
      kn: `${n} ಅವರಿಂದ ${a} ಸಿಕ್ಕಿತು. ಈ ತಿಂಗಳ ${what} ಈಗಾಗಲೇ ಪೂರ್ತಿ ಬಂದಿತ್ತು, ಆದ್ದರಿಂದ ಈ ${a} ಹೆಚ್ಚುವರಿ. ${ask}`,
      ta: `${n} இடமிருந்து ${a} கிடைத்தது. இந்த மாத ${what} ஏற்கனவே முழுதும் வந்துவிட்டது, அதனால் இந்த ${a} கூடுதல். ${ask}`,
      te: `${n} నుండి ${a} వచ్చింది. ఈ నెల ${what} ఇప్పటికే పూర్తిగా వచ్చింది, కాబట్టి ఈ ${a} అదనం. ${ask}`,
    }[l];
    if (amount > pending) {
      const x = rs(amount - pending, l, sp);
      return {
        en: `${n} paid ${a}. Only ${p} was due, so ${x} is extra — ${ask}`,
        hi: sp ? `${n} से ${a} मिले। बाकी सिर्फ़ ${p} था, तो ${x} ज़्यादा मिले। ${ask}` : `${n} se ${a} mile. Baaki sirf ${p} tha, to ${x} zyada mile — ${ask}`,
        mr: `${n} यांच्याकडून ${a} मिळाले. बाकी फक्त ${p} होते, म्हणून ${x} जास्त मिळाले. ${ask}`,
        kn: `${n} ಅವರಿಂದ ${a} ಸಿಕ್ಕಿತು. ಬಾಕಿ ${p} ಮಾತ್ರ ಇತ್ತು, ಆದ್ದರಿಂದ ${x} ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ. ${ask}`,
        ta: `${n} இடமிருந்து ${a} கிடைத்தது. பாக்கி ${p} மட்டுமே இருந்தது, அதனால் ${x} அதிகம் கிடைத்தது. ${ask}`,
        te: `${n} నుండి ${a} వచ్చింది. బాకీ ${p} మాత్రమే ఉంది, కాబట్టి ${x} ఎక్కువ వచ్చింది. ${ask}`,
      }[l];
    }
    if (amount < pending) {
      const x = rs(pending - amount, l, sp);
      return {
        en: `${n} paid ${a} ${what}; ${x} will still be due this month — ${ask}`,
        hi: sp ? `${n} से ${a} मिले, इस महीने का ${x} अभी बाकी रहेगा। ${ask}` : `${n} se ${a} mile; is mahine ka ${x} abhi baaki rahega — ${ask}`,
        mr: `${n} यांच्याकडून ${a} ${what} मिळाले; या महिन्याचे ${x} अजून बाकी राहील. ${ask}`,
        kn: `${n} ಅವರಿಂದ ${a} ${what} ಸಿಕ್ಕಿತು; ಈ ತಿಂಗಳ ${x} ಇನ್ನೂ ಬಾಕಿ ಇರುತ್ತದೆ. ${ask}`,
        ta: `${n} இடமிருந்து ${a} ${what} கிடைத்தது; இந்த மாதம் ${x} இன்னும் பாக்கி இருக்கும். ${ask}`,
        te: `${n} నుండి ${a} ${what} వచ్చింది; ఈ నెల ${x} ఇంకా బాకీ ఉంటుంది. ${ask}`,
      }[l];
    }
    return {
      en: `${n} paid ${a} ${what} — this month is now fully paid. Shall I save it?`,
      hi: sp ? `${n} से ${a} मिले, इस महीने का हिसाब पूरा हो गया। ${ask}` : `${n} se ${a} mile — is mahine ka hisaab poora ho gaya. Likh doon?`,
      mr: `${n} यांच्याकडून ${a} ${what} मिळाले, या महिन्याचा हिशोब पूर्ण झाला. ${ask}`,
      kn: `${n} ಅವರಿಂದ ${a} ${what} ಸಿಕ್ಕಿತು, ಈ ತಿಂಗಳ ಲೆಕ್ಕ ಪೂರ್ತಿಯಾಯಿತು. ${ask}`,
      ta: `${n} இடமிருந்து ${a} ${what} கிடைத்தது, இந்த மாதக் கணக்கு முடிந்தது. ${ask}`,
      te: `${n} నుండి ${a} ${what} వచ్చింది, ఈ నెల లెక్క పూర్తయింది. ${ask}`,
    }[l];
  }, lang);
}

/** Said before a read-back when the same money for the same person is already written today. */
export function alreadyWritten(name: string, amount: number, lang: L): PhraseFn {
  return reply((l, sp) => {
    const a = rs(amount, l, sp);
    return {
      en: `Note: ${a} for ${name} is already written today.`,
      hi: sp ? `ध्यान दें: ${name} के ${a} आज पहले ही लिखे हुए हैं।` : `Dhyaan dein: ${name} ke ${a} aaj pehle hi likhe hue hain.`,
      mr: `लक्षात घ्या: ${name} यांचे ${a} आज आधीच लिहिले आहेत.`,
      kn: `ಗಮನಿಸಿ: ${name} ಅವರ ${a} ಇವತ್ತು ಈಗಾಗಲೇ ಬರೆದಿದೆ.`,
      ta: `கவனிக்கவும்: ${name} அவர்களின் ${a} இன்று ஏற்கனவே எழுதப்பட்டுள்ளது.`,
      te: `గమనించండి: ${name} గారి ${a} ఈ రోజు ఇప్పటికే రాసి ఉంది.`,
    }[l];
  }, lang);
}

const NATIVE_DIGIT = /[०-९೦-೯౦-౯௦-௯]/g;
const toAscii = (s: string) => s.replace(NATIVE_DIGIT, (ch) => {
  const c = ch.charCodeAt(0);
  const z = [0x966, 0xce6, 0xc66, 0xbe6].find((z0) => c >= z0 && c <= z0 + 9)!;
  return String(c - z);
});

/**
 * The agent's own answer (checked against her facts first): shown in the screen's language when the model wrote
 * it (Hinglish for Hindi, English otherwise), spoken in hers with amounts said as words.
 */
export function spokenAnswer(a: { reply: string; hinglish: string | null; english: string }, lang: L): PhraseFn {
  const said = lang === "en" ? a.english : a.reply;
  const speech = prosody(toAscii(said).replace(/₹\s?(\d[\d,]*)/g, (_, n: string) => rs(Number(n.replace(/,/g, "")), lang, true)), lang);
  return (l) => ({
    display: tidy(l === lang ? (l === "hi" ? a.hinglish ?? a.reply : said) : a.english),
    en: tidy(a.english),
    speech,
    speechLang: lang,
  });
}
