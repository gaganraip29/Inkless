// Which language did she just speak? The app answers in that language, whatever the screen shows.
//
// Two signals: the language Sarvam detected in the audio (when there is a key), and the words themselves
// (Devanagari Hindi vs Marathi, Latin English vs Hinglish vs Marathi in English letters). The words win when
// they are clear: Sarvam may call Hinglish "en-IN", but "Sharma ji ke yahan jhaadu ho gaya" is Hindi.
// A bare "haan" / "ok" / "nahi" says nothing about the language: the previous one is kept.
//
// The language is STICKY: once she speaks Kannada, the app keeps answering in Kannada until she clearly speaks
// another language. English loanwords in a Kannada / Tamil / Telugu sentence ("advance", "received", "ok",
// a name or a number) never switch it to English; only a clearly English (or Hinglish) sentence does.
import type { ScreenLang } from "./types";
import { southernScript } from "./langs";
import { LEX, hasAny } from "./lexicon";
import { normalize } from "./normalize";

const HI_DEV = new Set("है हैं हुआ हुई हुए गया गई गए गयी किया कि का की के को से ने में नहीं मिला मिले मिली कितना कितने कितनी दिया दिए दी यहाँ यहां था थी बताओ बताइए दिखाओ क्या और पर लिए मुझे मेरा मेरी मेरे उनका उनके आया आई वाले वाली रुपये रुपए".split(" "));
const MR_DEV = new Set("आहे आहेत झाला झाली झाले झालं केला केली केले केलं मिळाले मिळाला मिळाली नाही नको काय किती माझे माझा माझी मला तुम्ही आम्ही आणि पण होते होता होती दिले दिला दिली घेतले घेतला घेतली सांगा दाखवा पाहिजे उचल रुपये".split(" ").filter((w) => w !== "रुपये"));
const MR_DEV_SUFFIX = ["कडे", "कडून", "च्या", "ांचे", "ाचे", "ाची", "ाचा", "ांना", "ाला"];

const EN = new Set("the i my he she they is was were are did does do done gave give given got paid pay received how much many what when where which today yesterday tomorrow owe owes owed salary leave work worked and from to of for at show tell please this that month week day days has have had will not sweeping mopping dishes cleaning cooking washing house money took taken came come".split(" "));
const HG = new Set("ka ki ke ko se ne mein hai hain tha thi ho gaya gayi gaye hua hui huye kiya kitna kitne kitni mila mile mili diya diye diyi nahi nahin kaam chutti chhutti jhaadu jhadu pocha pochha bartan khana kapde yahan wahan aur bhi wala wali batao bataiye dikhao kya paise paisa rupaye rupay tankhwah mahina mahine din abhi mujhe mera meri mere unka unke unki aaya aayi liya liye".split(" "));
const MR_LAT = new Set("ahe aahe zala zali zale jhala jhali jhale kela keli kele milale milala milali kiti kay majhe maza mazi majha mala kade kadun kaku dila dile ghetla ghetle sanga dakhva pahije ani pan hota hoti nako".split(" "));
const YESNO = new Set("haan haa ha han hanji ho nahi nahin nako yes no ok okay theek thik hmm ji bas sahi galat chhodo हाँ हां हा हो नहीं नाही नको ठीक बस सही गलत houdu howdu haudu hoon illa beda sari saari aama aamaa amaa illai venda seri sari avunu avnu kaadu ledu vaddu sare".split(" "));

const MONEYISH = new Set("rs rupees rupee rupaye rupaiye rupiya rupiye rupaya rupay rupe ruppe rupya inr hazaar hazar hajar hajaar thousand thousands lakh lakhs lac lacs sau hundred hundreds crore k only रुपये रुपए रुपया रुपय रुपयांचे रुपयांची हज़ार हजार सौ लाख ರೂಪಾಯಿ ರೂಪಾಯಿಗಳು ಸಾವಿರ ನೂರು ಲಕ್ಷ ரூபாய் ரூபாய ஆயிரம் நூறு லட்சம் రూపాయలు రూపాయి వేలు వెయ్యి వంద లక్ష".split(" "));

const SARVAM_TO_LANG: Record<string, ScreenLang> = { "hi-IN": "hi", "mr-IN": "mr", "en-IN": "en", "kn-IN": "kn", "ta-IN": "ta", "te-IN": "te" };

/** Sarvam's language code ("mr-IN") as one of the app's languages, or undefined for anything else. */
export function fromSarvamLang(code: string | null | undefined): ScreenLang | undefined {
  return code ? SARVAM_TO_LANG[code] : undefined;
}

export function spokenLanguage(text: string, detected: ScreenLang | undefined, prev: ScreenLang): ScreenLang {
  // Numbers and money words ("5000", "₹500", "500 rupees", "paanch hazaar") belong to no language: an amount
  // never moves the reply to English (Sarvam often hears a bare number as en-IN).
  const tokens = (text.toLowerCase().normalize("NFC").match(/[\p{L}\p{M}]+/gu) ?? []).filter((t) => !MONEYISH.has(t));
  if (!tokens.length) return prev === "kn" || prev === "ta" || prev === "te" || !detected || detected === "en" ? prev : detected;
  if (tokens.every((t) => YESNO.has(t))) return prev;
  // Kannada, Tamil and Telugu each have their own script: the letters say the language outright.
  const south = southernScript(text);
  if (south) return south;
  // Kannada / Tamil / Telugu letters with English words in Latin letters ("Sharma ಮನೆ advance ಕೊಟ್ಟರು"):
  // the Latin words are loanwords and names, the sentence is in the southern language.
  if (!/[ऀ-ॿ]/.test(text)) {
    const indic = southernScript(text.replace(/[A-Za-z]/g, ""));
    if (indic) return indic;
  }
  // "save it", "likh do", "ok done", "सेव इट": a short answer to the app's question is not a change of language
  // (it used to flip the reply, and the voice, to English or Hindi for one sentence).
  if (tokens.length <= 4 && !/\d/.test(text)) {
    const n = normalize(text);
    if (hasAny(n, LEX.confirm) || hasAny(n, LEX.deny) || hasAny(n, LEX.cancel)) return prev;
  }
  const southernPrev = prev === "kn" || prev === "ta" || prev === "te";
  // Southern speech that came back in Latin letters ("tumba", "romba"): trust Sarvam's ear for it.
  if (detected === "kn" || detected === "ta" || detected === "te") {
    if (!/[ऀ-ॿ]/.test(text)) return detected;
  }

  const letters = tokens.join("");
  const dev = (letters.match(/[ऀ-ॿ]/g) ?? []).length;
  if (dev > letters.length / 2) {
    let hi = 0;
    let mr = 0;
    for (const t of tokens) {
      if (HI_DEV.has(t)) hi++;
      if (MR_DEV.has(t) || MR_DEV_SUFFIX.some((s) => t.length > s.length + 1 && t.endsWith(s))) mr++;
    }
    if (mr > hi) return "mr";
    if (hi > mr) return "hi";
    if (detected === "hi" || detected === "mr") return detected;
    return prev === "mr" ? "mr" : "hi";
  }

  let en = 0;
  let hg = 0;
  let mr = 0;
  for (const t of tokens) {
    if (EN.has(t)) en++;
    if (HG.has(t)) hg++;
    if (MR_LAT.has(t)) mr++;
  }
  // After Kannada / Tamil / Telugu, Latin words switch the language only when the sentence is clearly in it:
  // at least three of its words, and at least half of all the words (names and loanwords do not count as English).
  // Hindi / Marathi grammar words ("ne", "liye", "dena", "ghetle") are never Kannada/Tamil/Telugu loanwords, so two
  // of them switch a short sentence ("Suresh ne 400 liye"); English needs three, since loanwords are common.
  const clear = (n: number, min: number) => !southernPrev || (n >= min && n * 2 >= tokens.length);
  if (mr > hg && mr >= en && mr > 0 && clear(mr, 2)) return "mr";
  if (hg > en && clear(hg, 2)) return "hi";
  // English only for a clearly English sentence: at least two English words (after a southern language, three and
  // at least half of all the words). "500 paid", "Ramesh 1000" stay in her language.
  if (en > hg && en >= 2 && clear(en, 3)) return "en";
  // Nothing clear in the words: Sarvam's ear decides, except that it never moves her off a southern language,
  // and never to English on its own.
  return southernPrev || detected === "en" ? prev : detected ?? prev;
}
