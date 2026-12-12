// What the app says around the checks (verify.ts): one short question for the ONE part that is unsure, the
// "saved, say undo if wrong" line, the undo itself, and the polite no for things it will not do.
// Every number comes from the app (templates), never from the model.
import { localized, money } from "../services";
import { notesOf } from "../amounts";
import type { Ask, Dir } from "../verify";
import type { PhraseFn } from "../phrases";
import type { ScreenLang } from "../types";

type Six = Record<ScreenLang, string>;
const pick = (m: Six, l: ScreenLang) => m[l] ?? m.en;

/** The question for the one unsure part. `name` = the person on the entry, `tool` = what the model proposed. */
export function askPhrase(ask: Ask, lang: ScreenLang, name: string): PhraseFn {
  return localized((l, sp) => {
    const rs = (n: number) => money(n, l, sp);
    const nm = name || pick({ en: "them", hi: "उन", mr: "त्यांना", kn: "ಅವರು", ta: "அவர்", te: "వారు" }, l);
    switch (ask.part) {
      case "amount":
        if (ask.options.length >= 2) return pick({
          en: `${rs(ask.options[0])} or ${rs(ask.options[1])}? Say the right amount.`,
          hi: `${rs(ask.options[0])} या ${rs(ask.options[1])}? सही रकम बोलिए।`,
          mr: `${rs(ask.options[0])} की ${rs(ask.options[1])}? बरोबर रक्कम सांगा.`,
          kn: `${rs(ask.options[0])} ಅಥವಾ ${rs(ask.options[1])}? ಸರಿಯಾದ ಮೊತ್ತ ಹೇಳಿ.`,
          ta: `${rs(ask.options[0])} அல்லது ${rs(ask.options[1])}? சரியான தொகையைச் சொல்லுங்கள்.`,
          te: `${rs(ask.options[0])} లేదా ${rs(ask.options[1])}? సరైన మొత్తం చెప్పండి.`,
        }, l);
        if (ask.options.length === 1) return pick({
          en: `Exactly ${rs(ask.options[0])}?`, hi: `ठीक ${rs(ask.options[0])}?`, mr: `बरोबर ${rs(ask.options[0])}?`,
          kn: `ಸರಿಯಾಗಿ ${rs(ask.options[0])}?`, ta: `சரியாக ${rs(ask.options[0])}?`, te: `సరిగ్గా ${rs(ask.options[0])}?`,
        }, l);
        return pick({ en: "How much? Say the amount.", hi: "कितने रुपये? रकम बोलिए।", mr: "किती रुपये? रक्कम सांगा.", kn: "ಎಷ್ಟು ರೂಪಾಯಿ? ಮೊತ್ತ ಹೇಳಿ.", ta: "எவ்வளவு ரூபாய்? தொகையைச் சொல்லுங்கள்.", te: "ఎన్ని రూపాయలు? మొత్తం చెప్పండి." }, l);
      case "soundalike": {
        const [a, b] = ask.options;
        const n = (x: number) => (sp ? rs(x) : `${rs(x)} (${notesOf(x)})`);
        return pick({
          en: `${n(a)}, or ${n(b)}?`, hi: `${n(a)}, या ${n(b)}?`, mr: `${n(a)}, की ${n(b)}?`,
          kn: `${n(a)}, ಅಥವಾ ${n(b)}?`, ta: `${n(a)}, அல்லது ${n(b)}?`, te: `${n(a)}, లేదా ${n(b)}?`,
        }, l);
      }
      case "person": return pick({
        en: `${ask.candidate.name}? Yes or no.`, hi: `${ask.candidate.name}? हाँ या ना?`, mr: `${ask.candidate.name}? हो की नाही?`,
        kn: `${ask.candidate.name}? ಹೌದು ಅಥವಾ ಇಲ್ಲ?`, ta: `${ask.candidate.name}? ஆமா இல்லையா?`, te: `${ask.candidate.name}? అవునా కాదా?`,
      }, l);
      case "person2": {
        const t = (c: { name: string; descriptor?: string | null }) => (c.descriptor ? `${c.name} ${c.descriptor}` : c.name);
        return pick({
          en: `${t(ask.a)} or ${t(ask.b)}?`, hi: `${t(ask.a)} या ${t(ask.b)}?`, mr: `${t(ask.a)} की ${t(ask.b)}?`,
          kn: `${t(ask.a)} ಅಥವಾ ${t(ask.b)}?`, ta: `${t(ask.a)} அல்லது ${t(ask.b)}?`, te: `${t(ask.a)} లేదా ${t(ask.b)}?`,
        }, l);
      }
      case "new_person": return ask.heard ? pick({
        en: `${ask.heard} is not in your diary. Open a new account for ${ask.heard}?`, hi: `${ask.heard} डायरी में नहीं हैं। नया खाता बनाऊँ?`, mr: `${ask.heard} वहीत नाहीत. नवीन खाते उघडू?`,
        kn: `${ask.heard} ಡೈರಿಯಲ್ಲಿ ಇಲ್ಲ. ಹೊಸ ಖಾತೆ ಮಾಡಲಾ?`, ta: `${ask.heard} டைரியில் இல்லை. புதிய கணக்கு தொடங்கட்டுமா?`, te: `${ask.heard} డైరీలో లేరు. కొత్త ఖాతా తెరవనా?`,
      }, l) : pick({ en: "Whose is it? Say the name.", hi: "किसका है? नाम बोलिए।", mr: "कोणाचे? नाव सांगा.", kn: "ಯಾರದು? ಹೆಸರು ಹೇಳಿ.", ta: "யாருடையது? பெயரைச் சொல்லுங்கள்.", te: "ఎవరిది? పేరు చెప్పండి." }, l);
      case "direction": return pick({
        en: `Did you give it to ${nm}, or get it from ${nm}?`, hi: `${nm} को दिए, या ${nm} से मिले?`, mr: `${nm} ला दिले, की ${nm} कडून मिळाले?`,
        kn: `${nm} ಅವರಿಗೆ ಕೊಟ್ಟಿರಾ, ಅಥವಾ ${nm} ಅವರಿಂದ ಬಂತಾ?`, ta: `${nm}க்குக் கொடுத்தீர்களா, அல்லது ${nm}இடமிருந்து வந்ததா?`, te: `${nm}కి ఇచ్చారా, లేక ${nm} నుండి వచ్చిందా?`,
      }, l);
      case "risk": return pick({
        en: `${rs(ask.amount)}, that is ${notesOf(ask.amount)}. Is that right?`, hi: `${rs(ask.amount)}, यानी ${notesOf(ask.amount)}। सही है?`, mr: `${rs(ask.amount)}, म्हणजे ${notesOf(ask.amount)}. बरोबर?`,
        kn: `${rs(ask.amount)}, ಅಂದರೆ ${notesOf(ask.amount)}. ಸರಿಯಾ?`, ta: `${rs(ask.amount)}, அதாவது ${notesOf(ask.amount)}. சரியா?`, te: `${rs(ask.amount)}, అంటే ${notesOf(ask.amount)}. సరేనా?`,
      }, l);
    }
  }, lang);
}

/** The button words for each way the money can go. */
export const dirLabel = (d: Dir, l: ScreenLang): string => pick({ they_owe: W6.owesMe, in: W6.got, i_owe: W6.iOwe, out: W6.gave }[d], l);

/** "Ramesh: मैंने दिए, या मुझे मिले?" — the two readings, as the buttons say them. */
export function askDirection(name: string, dirs: [Dir, Dir], lang: ScreenLang): PhraseFn {
  return localized((l) => {
    const or = pick({ en: "or", hi: "या", mr: "की", kn: "ಅಥವಾ", ta: "அல்லது", te: "లేదా" }, l);
    return `${name ? `${name}: ` : ""}${dirLabel(dirs[0], l)}, ${or} ${dirLabel(dirs[1], l)}?`;
  }, lang);
}

const UNDO_HINT: Six = { en: "If it's wrong, say undo.", hi: "गलत हो तो 'undo' बोलिए।", mr: "चूक असेल तर 'undo' म्हणा.", kn: "ತಪ್ಪಾದರೆ 'undo' ಎನ್ನಿ.", ta: "தவறு என்றால் 'undo' சொல்லுங்கள்.", te: "తప్పైతే 'undo' అనండి." };

/** The saved line, with "say undo if it is wrong" after it (the app saved without asking). */
export function withUndoHint(fn: PhraseFn, lang: ScreenLang): PhraseFn {
  return (l) => {
    const p = fn(l);
    const sl = p.speechLang ?? lang;
    return { ...p, display: `${p.display} ${pick(UNDO_HINT, l)}`, speech: `${p.speech} ${pick(UNDO_HINT, sl)}`, en: p.en ? `${p.en} ${UNDO_HINT.en}` : p.en };
  };
}

export const undone = (what: string, lang: ScreenLang): PhraseFn => localized((l) => pick({
  en: `Undone: ${what}. It is out of the totals; the history keeps a note.`, hi: `हटा दिया: ${what}। हिसाब से निकल गया।`, mr: `काढून टाकले: ${what}. हिशोबातून गेले.`,
  kn: `ತೆಗೆದುಹಾಕಿದೆ: ${what}. ಲೆಕ್ಕದಿಂದ ಹೊರಗೆ.`, ta: `நீக்கிவிட்டேன்: ${what}. கணக்கிலிருந்து எடுத்தாயிற்று.`, te: `తీసేశాను: ${what}. లెక్క నుండి తీసేశాను.`,
}, l), lang);

export const nothingToUndo = (lang: ScreenLang): PhraseFn => localized((l) => pick({
  en: "Nothing new to undo.", hi: "हटाने को अभी कुछ नया नहीं है।", mr: "काढायला आत्ता काही नवीन नाही.", kn: "ತೆಗೆಯಲು ಹೊಸದೇನೂ ಇಲ್ಲ.", ta: "நீக்க புதிதாக எதுவும் இல்லை.", te: "తీసేయడానికి కొత్తది ఏమీ లేదు.",
}, l), lang);

/** "Sab delete kar do": never by voice. */
export const noDeleteAll = (lang: ScreenLang): PhraseFn => localized((l) => pick({
  en: "I never delete your whole diary by voice. To undo the last entry, say undo. To erase everything, use Settings.",
  hi: "पूरी डायरी मैं आवाज़ से कभी नहीं मिटाती। पिछली एंट्री हटानी हो तो 'undo' बोलिए। सब मिटाना हो तो Settings में जाइए।",
  mr: "संपूर्ण वही मी आवाजाने कधीच पुसत नाही. शेवटची नोंद काढायची असेल तर 'undo' म्हणा. सगळे पुसायचे असेल तर Settings मध्ये जा.",
  kn: "ಪೂರ್ತಿ ಡೈರಿಯನ್ನು ನಾನು ಧ್ವನಿಯಿಂದ ಅಳಿಸುವುದಿಲ್ಲ. ಕೊನೆಯ ನಮೂದು ತೆಗೆಯಲು 'undo' ಎನ್ನಿ. ಎಲ್ಲಾ ಅಳಿಸಲು Settings ಗೆ ಹೋಗಿ.",
  ta: "முழு டைரியையும் குரலால் நான் அழிக்க மாட்டேன். கடைசிப் பதிவை நீக்க 'undo' சொல்லுங்கள். எல்லாம் அழிக்க Settings-க்குச் செல்லுங்கள்.",
  te: "మొత్తం డైరీని నేను గొంతుతో ఎప్పుడూ తొలగించను. చివరి నమోదు తీసేయాలంటే 'undo' అనండి. అన్నీ తొలగించాలంటే Settings కి వెళ్ళండి.",
}, l), lang);

/** "Aaj mausam kaisa hai?": not her diary. */
export const offTopic = (lang: ScreenLang): PhraseFn => localized((l) => pick({
  en: "I can only help with your money diary. Try: “Ramesh ko 500 diye” or “Abhishek ka kitna hua?”",
  hi: "मैं सिर्फ़ आपके हिसाब में मदद करती हूँ। जैसे बोलिए: “रमेश को 500 दिए” या “अभिषेक का कितना हुआ?”",
  mr: "मी फक्त तुमच्या हिशोबात मदत करते. असे म्हणा: “रमेशला 500 दिले” किंवा “अभिषेकचे किती झाले?”",
  kn: "ನಾನು ನಿಮ್ಮ ಲೆಕ್ಕಕ್ಕೆ ಮಾತ್ರ ಸಹಾಯ ಮಾಡುತ್ತೇನೆ. ಹೀಗೆ ಹೇಳಿ: “ರಮೇಶ್‌ಗೆ 500 ಕೊಟ್ಟೆ”.",
  ta: "உங்கள் கணக்குக்கு மட்டுமே நான் உதவுவேன். இப்படிச் சொல்லுங்கள்: “ரமேஷுக்கு 500 கொடுத்தேன்”.",
  te: "నేను మీ లెక్కలో మాత్రమే సహాయం చేస్తాను. ఇలా చెప్పండి: “రమేష్‌కి 500 ఇచ్చాను”.",
}, l), lang);

/** Choice-button words. */
export const W6 = {
  yes: { en: "Yes", hi: "हाँ", mr: "हो", kn: "ಹೌದು", ta: "ஆமா", te: "అవును" } as Six,
  noOther: { en: "No, someone else", hi: "नहीं, कोई और", mr: "नाही, दुसरे कोणी", kn: "ಇಲ್ಲ, ಬೇರೆಯವರು", ta: "இல்லை, வேறு ஒருவர்", te: "కాదు, వేరే వాళ్ళు" } as Six,
  newAccount: { en: "Yes, new account", hi: "हाँ, नया खाता", mr: "हो, नवीन खाते", kn: "ಹೌದು, ಹೊಸ ಖಾತೆ", ta: "ஆமா, புதிய கணக்கு", te: "అవును, కొత్త ఖాతా" } as Six,
  no: { en: "No", hi: "नहीं", mr: "नाही", kn: "ಇಲ್ಲ", ta: "இல்லை", te: "కాదు" } as Six,
  gave: { en: "I gave", hi: "मैंने दिए", mr: "मी दिले", kn: "ನಾನು ಕೊಟ್ಟೆ", ta: "நான் கொடுத்தேன்", te: "నేను ఇచ్చాను" } as Six,
  got: { en: "I got", hi: "मुझे मिले", mr: "मला मिळाले", kn: "ನನಗೆ ಬಂತು", ta: "எனக்கு வந்தது", te: "నాకు వచ్చింది" } as Six,
  owesMe: { en: "They owe me", hi: "उन्हें देना है", mr: "त्यांनी द्यायचे आहे", kn: "ಅವರು ಕೊಡಬೇಕು", ta: "அவர் தர வேண்டும்", te: "వారు ఇవ్వాలి" } as Six,
  iOwe: { en: "I owe them", hi: "मुझे देना है", mr: "मला द्यायचे आहे", kn: "ನಾನು ಕೊಡಬೇಕು", ta: "நான் தர வேண்டும்", te: "నేను ఇవ్వాలి" } as Six,
  right: { en: "Yes, right", hi: "हाँ, सही है", mr: "हो, बरोबर", kn: "ಹೌದು, ಸರಿ", ta: "ஆமா, சரி", te: "అవును, సరే" } as Six,
};
