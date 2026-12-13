// Everything the app SAYS. Each phrase has:
//   display - what is shown on screen (Hinglish in Latin script for Hindi, as the worker speaks it)
//   speech  - what the phone's voice reads (Devanagari, so hi-IN / mr-IN voices pronounce it well;
//             amounts as digits, which the TTS engine reads out as words)
import type { Draft, EmployerLang, Entry, EntryType, Household, HouseholdDraft, Lang, ScreenLang, Worker } from "./types";
import type { Payday } from "./payday";
import { amountWords, formatINR } from "./numbers";
import { fromIso, iso, addDays, monthLabel, MONTH_NAMES } from "./dates";
import { isDevanagari } from "./normalize";
import { fromDevanagari, isSouthern } from "./langs";
import { DOMESTIC, type Vocabulary } from "../vocab/domestic";

export interface Phrase {
  display: string;
  speechLang?: ScreenLang;
  speech: string;
  /** English translation shown on screen when the interface language is English. */
  en?: string;
}

const EN_TYPE: Record<EntryType, string> = { work: "work done", leave: "leave", advance: "advance", extra: "extra" };
const enTask = (id: string, vocab: Vocabulary = DOMESTIC) => vocab.tasks.find((x) => x.id === id)?.label.en.toLowerCase() ?? id;
const enDay = (date: string, today: Date): string | null => {
  if (date === iso(today)) return null;
  if (date === iso(addDays(today, -1))) return "Yesterday";
  if (date === iso(addDays(today, -2))) return "Day before yesterday";
  const d = fromIso(date);
  return `${d.getDate()} ${MONTH_NAMES.en[d.getMonth()].slice(0, 3)}`;
};

function same(w: Record<EntryType, string>): Record<EntryType, { display: string; speech: string }> {
  return { work: { display: w.work, speech: w.work }, leave: { display: w.leave, speech: w.leave }, advance: { display: w.advance, speech: w.advance }, extra: { display: w.extra, speech: w.extra } };
}

const TYPE_WORD: Record<Lang, Record<EntryType, { display: string; speech: string }>> = {
  hi: {
    work: { display: "kaam ho gaya", speech: "काम हो गया" },
    leave: { display: "chutti", speech: "छुट्टी" },
    advance: { display: "advance", speech: "एडवांस" },
    extra: { display: "extra", speech: "एक्स्ट्रा" },
  },
  mr: {
    work: { display: "काम झालं", speech: "काम झालं" },
    leave: { display: "सुट्टी", speech: "सुट्टी" },
    advance: { display: "उचल (advance)", speech: "उचल" },
    extra: { display: "एक्स्ट्रा", speech: "एक्स्ट्रा" },
  },
  kn: same({ work: "ಕೆಲಸ ಆಯ್ತು", leave: "ರಜೆ", advance: "ಅಡ್ವಾನ್ಸ್", extra: "ಹೆಚ್ಚುವರಿ" }),
  ta: same({ work: "வேலை முடிந்தது", leave: "லீவு", advance: "அட்வான்ஸ்", extra: "கூடுதல்" }),
  te: same({ work: "పని అయింది", leave: "సెలవు", advance: "అడ్వాన్స్", extra: "అదనం" }),
};

/** Words the Kannada / Tamil / Telugu sentences below are built from (each language in its own script). */
const SW = {
  kn: { today: "ಇವತ್ತು", yesterday: "ನಿನ್ನೆ", dayBefore: "ಮೊನ್ನೆ", rupees: "ರೂಪಾಯಿ", ok: "ಸರಿನಾ?", or: "ಅಥವಾ", total: "ಒಟ್ಟು" },
  ta: { today: "இன்று", yesterday: "நேற்று", dayBefore: "முந்தாநாள்", rupees: "ரூபாய்", ok: "சரியா?", or: "அல்லது", total: "மொத்தம்" },
  te: { today: "ఈరోజు", yesterday: "నిన్న", dayBefore: "మొన్న", rupees: "రూపాయలు", ok: "సరేనా?", or: "లేదా", total: "మొత్తం" },
};

export function householdName(h: Household | undefined, lang: Lang, forSpeech: boolean): string {
  if (!h) return "?";
  if (isSouthern(lang)) return southernName(h, lang);
  if (forSpeech || lang === "mr") {
    const deva = h.aliases.find(isDevanagari);
    if (deva) return `${deva} जी`;
  }
  return h.display_name;
}

/**
 * A household's name in Kannada, Tamil or Telugu script: a saved spelling in that script, else the Devanagari
 * spelling rewritten in it ("शर्मा" -> "ಶರ್ಮಾ"), else the name as typed. Without "ji": the sentences add
 * the language's own respect word (ಅವರು / அவர்கள் / గారు).
 */
export function southernName(h: Pick<Household, "display_name" | "aliases">, lang: "kn" | "ta" | "te"): string {
  const range = { kn: /[\u0c80-\u0cff]/, ta: /[\u0b80-\u0bff]/, te: /[\u0c00-\u0c7f]/ }[lang];
  const own = h.aliases.find((a) => range.test(a));
  if (own) return own;
  const deva = h.aliases.find(isDevanagari);
  const bare = h.display_name.replace(/\s+(ji|jee|जी)$/i, "");
  if (deva && !/\s/.test(bare)) return fromDevanagari(deva.replace(/\s*जी$/, ""), lang);
  return bare;
}

/** Household name as shown on screen in the chosen screen language. */
export function householdLabel(h: Household | undefined, screen: ScreenLang): string {
  if (!h) return "?";
  if (isSouthern(screen)) return southernName(h, screen);
  return screen === "mr" ? householdName(h, "mr", false) : h.display_name;
}

export function taskLabel(id: string, lang: Lang, forSpeech: boolean, vocab: Vocabulary = DOMESTIC): string {
  const t = vocab.tasks.find((x) => x.id === id);
  if (!t) return id;
  if (lang === "mr") return t.label.mr;
  if (isSouthern(lang)) return t.label[lang];
  return forSpeech ? t.label.hi : t.label.roman;
}

export function taskIcon(id: string, vocab: Vocabulary = DOMESTIC): string {
  return vocab.tasks.find((x) => x.id === id)?.icon ?? "•";
}

function dayWord(date: string, today: Date, lang: Lang): Phrase | null {
  if (date === iso(today)) return null;
  if (isSouthern(lang)) {
    const w = date === iso(addDays(today, -1)) ? SW[lang].yesterday : date === iso(addDays(today, -2)) ? SW[lang].dayBefore
      : `${fromIso(date).getDate()} ${MONTH_NAMES[lang][fromIso(date).getMonth()]}`;
    return { display: w, speech: w };
  }
  if (date === iso(addDays(today, -1))) return lang === "hi" ? { display: "Kal", speech: "कल" } : { display: "काल", speech: "काल" };
  if (date === iso(addDays(today, -2))) return lang === "hi" ? { display: "Parson", speech: "परसों" } : { display: "परवा", speech: "परवा" };
  const d = fromIso(date);
  const m = MONTH_NAMES[lang][d.getMonth()];
  return { display: `${d.getDate()} ${lang === "hi" ? MONTH_NAMES.en[d.getMonth()].slice(0, 3) : m}`, speech: `${d.getDate()} ${m}` };
}

/** Read-back (FR-09): "{household} - {tasks}, {amount} rupaye {type}. Sahi hai?" */
export function readBack(d: Draft, households: Household[], lang: Lang, today: Date): Phrase {
  const h = households.find((x) => x.id === d.household_id);
  const parts: Phrase[] = [];
  const day = dayWord(d.date, today, lang);
  if (d.type === "leave") {
    parts.push(day ?? (isSouthern(lang) ? { display: SW[lang].today, speech: SW[lang].today } : lang === "hi" ? { display: "aaj", speech: "आज" } : { display: "आज", speech: "आज" }));
    parts.push(TYPE_WORD[lang].leave);
  } else {
    if (day) parts.push(day);
    if (d.tasks.length) {
      parts.push({
        display: d.tasks.map((t) => taskLabel(t, lang, false)).join(", "),
        speech: d.tasks.map((t) => taskLabel(t, lang, true)).join(", "),
      });
    }
    if ((d.type === "advance" || d.type === "extra") && d.amount != null) {
      const rup = isSouthern(lang) ? SW[lang].rupees : lang === "hi" ? "rupaye" : "रुपये";
      parts.push({
        display: `${amountWords(d.amount, lang)} ${rup} ${TYPE_WORD[lang][d.type].display}`,
        speech: `${d.amount} ${isSouthern(lang) ? SW[lang].rupees : "रुपये"} ${TYPE_WORD[lang][d.type].speech}`,
      });
    } else if (d.type === "work") {
      parts.push(TYPE_WORD[lang].work);
    }
  }
  const q = isSouthern(lang) ? { display: SW[lang].ok, speech: SW[lang].ok } : lang === "hi" ? { display: "Sahi hai?", speech: "सही है?" } : { display: "बरोबर आहे का?", speech: "बरोबर आहे का?" };
  const enParts: string[] = [];
  const ed = enDay(d.date, today);
  if (d.type === "leave") enParts.push(`${ed ?? "today"}: leave`);
  else {
    if (ed) enParts.push(ed);
    if (d.tasks.length) enParts.push(d.tasks.map((t) => enTask(t)).join(", "));
    if ((d.type === "advance" || d.type === "extra") && d.amount != null) enParts.push(`₹${formatINR(d.amount)} ${d.type}`);
    else if (d.type === "work") enParts.push("work done");
  }
  return {
    display: `${householdName(h, lang, false)} — ${parts.map((p) => p.display).join(", ")}. ${q.display}`,
    speech: `${householdName(h, lang, true)} — ${parts.map((p) => p.speech).join(", ")}. ${q.speech}`,
    en: `${h?.display_name ?? "?"} — ${enParts.join(", ")}. Is that right?`,
  };
}

export function readBackHousehold(hd: HouseholdDraft, lang: Lang): Phrase {
  const en = `New household: ${hd.display_name} — ₹${formatINR(hd.monthly_pay ?? 0)} a month${hd.agreed_tasks.length ? `, ${hd.agreed_tasks.map((t) => enTask(t)).join(", ")}` : ""}, ${hd.allowed_leave_days} leave days. Is that right?`;
  return { ...readBackHouseholdLocal(hd, lang), en };
}

function readBackHouseholdLocal(hd: HouseholdDraft, lang: Lang): Phrase {
  const tasks = hd.agreed_tasks.map((t) => taskLabel(t, lang, false)).join(", ");
  const tasksS = hd.agreed_tasks.map((t) => taskLabel(t, lang, true)).join(", ");
  if (isSouthern(lang)) {
    const pay = hd.monthly_pay ?? 0, lv = hd.allowed_leave_days, tk = tasks ? `, ${tasks}` : "";
    const t = {
      kn: `ಹೊಸ ಮನೆ: ${hd.display_name} — ತಿಂಗಳಿಗೆ ${pay} ರೂಪಾಯಿ${tk}, ${lv} ರಜೆ ದಿನ. ಸರಿನಾ?`,
      ta: `புது வீடு: ${hd.display_name} — மாதம் ${pay} ரூபாய்${tk}, ${lv} லீவு நாட்கள். சரியா?`,
      te: `కొత్త ఇల్లు: ${hd.display_name} — నెలకు ${pay} రూపాయలు${tk}, ${lv} సెలవు రోజులు. సరేనా?`,
    }[lang];
    return { display: t.replace(` ${pay} `, ` ₹${formatINR(pay)} `), speech: t };
  }
  if (lang === "hi") {
    return {
      display: `Naya ghar: ${hd.display_name} — ${amountWords(hd.monthly_pay ?? 0, "hi")} rupaye mahina${tasks ? `, ${tasks}` : ""}, ${hd.allowed_leave_days} chutti. Sahi hai?`,
      speech: `नया घर: ${hd.display_name} — ${hd.monthly_pay} रुपये महीना${tasksS ? `, ${tasksS}` : ""}, ${hd.allowed_leave_days} छुट्टी. सही है?`,
    };
  }
  return {
    display: `नवीन घर: ${hd.display_name} — महिना ${formatINR(hd.monthly_pay ?? 0)} रुपये${tasks ? `, ${tasks}` : ""}, ${hd.allowed_leave_days} सुट्ट्या. बरोबर आहे का?`,
    speech: `नवीन घर: ${hd.display_name} — महिना ${hd.monthly_pay} रुपये${tasksS ? `, ${tasksS}` : ""}, ${hd.allowed_leave_days} सुट्ट्या. बरोबर आहे का?`,
  };
}

function list(names: string[], lang: Lang, speech: boolean): string {
  if (names.length <= 1) return names.join("");
  const or = isSouthern(lang) ? SW[lang].or : lang === "hi" ? (speech ? "या" : "ya") : "की";
  return `${names.slice(0, -1).join(", ")} ${or} ${names[names.length - 1]}`;
}

/** FR-11: an unmatched name triggers a spoken question listing the saved households. */
export function askHousehold(households: Household[], lang: Lang, heard: string | null): Phrase {
  // No household saved yet: don't ask an empty "Which household? ?" - say how to add the first one.
  if (!households.length) {
    const n = heard ? heard.charAt(0).toUpperCase() + heard.slice(1) : "Sharma";
    const en = `${heard ? `"${heard}" is not saved yet. ` : ""}Add the household first, e.g. "New house, ${n} ji, 3000 a month".`;
    if (lang === "mr") {
      const t = `${heard ? `"${heard}" अजून जोडलेलं नाही. ` : ""}आधी घर जोडा, जसं: "नवीन घर, ${n} जी, महिना 3000".`;
      return { display: t, speech: t, en };
    }
    if (isSouthern(lang)) {
      const t = {
        kn: `${heard ? `"${heard}" ಇನ್ನೂ ಸೇರಿಸಿಲ್ಲ. ` : ""}ಮೊದಲು ಮನೆ ಸೇರಿಸಿ, ಹೀಗೆ: "ಹೊಸ ಮನೆ, ${n}, ತಿಂಗಳಿಗೆ 3000".`,
        ta: `${heard ? `"${heard}" இன்னும் சேர்க்கவில்லை. ` : ""}முதலில் வீட்டைச் சேருங்கள், இப்படி: "புது வீடு, ${n}, மாதம் 3000".`,
        te: `${heard ? `"${heard}" ఇంకా చేర్చలేదు. ` : ""}ముందు ఇల్లు చేర్చండి, ఇలా: "కొత్త ఇల్లు, ${n}, నెలకు 3000".`,
      }[lang];
      return { display: t, speech: t, en };
    }
    return {
      display: `${heard ? `"${heard}" abhi juda nahi hai. ` : ""}Pehle ghar jodiye, jaise: "Naya ghar, ${n} ji, teen hazaar mahina".`,
      speech: `${heard ? `${heard} अभी जुड़ा नहीं है। ` : ""}पहले घर जोड़िए, जैसे: नया घर, ${n} जी, तीन हज़ार महीना।`,
      en,
    };
  }
  const names = households.map((h) => h.display_name.replace(/\s+ji$/i, ""));
  const en = `${heard ? `"${heard}" not found. ` : ""}Which household? ${names.length > 1 ? `${names.slice(0, -1).join(", ")} or ${names[names.length - 1]}` : names.join("")}?`;
  return { ...askHouseholdLocal(households, lang, heard), en };
}

function askHouseholdLocal(households: Household[], lang: Lang, heard: string | null): Phrase {
  const shortD = households.map((h) => (lang === "mr" || isSouthern(lang) ? householdName(h, lang, true) : h.display_name).replace(/\s+(ji|जी)$/i, ""));
  const shortS = households.map((h) => householdName(h, lang, true).replace(/\s+जी$/, ""));
  if (lang === "hi") {
    const pre = heard ? `"${heard}" nahi mila. ` : "";
    const preS = heard ? `${heard} नहीं मिला। ` : "";
    return { display: `${pre}Kaunse ghar? ${list(shortD, lang, false)}?`, speech: `${preS}कौन से घर? ${list(shortS, lang, true)}?` };
  }
  if (isSouthern(lang)) {
    const pre = heard ? { kn: `"${heard}" ಸಿಗಲಿಲ್ಲ. `, ta: `"${heard}" கிடைக்கவில்லை. `, te: `"${heard}" దొరకలేదు. ` }[lang] : "";
    const q = { kn: "ಯಾವ ಮನೆ?", ta: "எந்த வீடு?", te: "ఏ ఇల్లు?" }[lang];
    return { display: `${pre}${q} ${list(shortD, lang, false)}?`, speech: `${pre}${q} ${list(shortS, lang, true)}?` };
  }
  const pre = heard ? `"${heard}" सापडलं नाही. ` : "";
  return { display: `${pre}कोणतं घर? ${list(shortD, lang, false)}?`, speech: `${pre}कोणतं घर? ${list(shortS, lang, true)}?` };
}

const P_EN: Record<string, string> = {"askAmount": "How many rupees?", "askType": "Work, leave, advance or extra?", "askWhat": "What should change? Say the household, the amount or the day.", "askName": "Name of the new household?", "askPay": "How many rupees a month?", "saved": "Saved ✓", "householdSaved": "New household added ✓", "cancelled": "Cancelled. Nothing was saved.", "notUnderstood": "Didn't understand. Please say it again, e.g. \"Sharma ji, sweeping and dishes done\".", "repeatConfirm": "Is that right? Please say yes or no.", "leftUnsaved": "Not saved yet. If it is correct, tap ✓.", "noSpeech": "Voice input isn't available on this device. You can type below instead.", "welcome": "Your records are saved only on your phone. Tap Speak and talk.", "testVoice": "This is a voice test. Your records will be read out like this.", "saveFailed": "Could not save. Your entry is still here — tap Confirm to try again."};

const P_SOUTH: Record<"kn" | "ta" | "te", Record<string, string>> = {
  kn: {
    askAmount: "ಎಷ್ಟು ರೂಪಾಯಿ?", askType: "ಕೆಲಸ, ರಜೆ, ಅಡ್ವಾನ್ಸ್ ಅಥವಾ ಹೆಚ್ಚುವರಿ?", askWhat: "ಏನು ಬದಲಿಸಬೇಕು? ಮನೆ, ಮೊತ್ತ ಅಥವಾ ದಿನ ಹೇಳಿ.",
    askName: "ಹೊಸ ಮನೆಯ ಹೆಸರು?", askPay: "ತಿಂಗಳಿಗೆ ಎಷ್ಟು ರೂಪಾಯಿ?", saved: "ಬರೆದುಕೊಂಡೆ ✓ || ಬರೆದುಕೊಂಡೆ.", householdSaved: "ಹೊಸ ಮನೆ ಸೇರಿಸಲಾಯಿತು ✓ || ಹೊಸ ಮನೆ ಸೇರಿಸಲಾಯಿತು.",
    cancelled: "ರದ್ದು ಮಾಡಿದೆ. ಏನೂ ಬರೆದಿಲ್ಲ.", notUnderstood: "ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ, ಹೀಗೆ: \"ಶರ್ಮಾ ಮನೆ, ಕಸ ಪಾತ್ರೆ ಆಯ್ತು\".",
    repeatConfirm: "ಸರಿನಾ? ಹೌದು ಅಥವಾ ಇಲ್ಲ ಎನ್ನಿ.", leftUnsaved: "ನಮೂದು ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ. ಸರಿ ಇದ್ದರೆ ✓ ಒತ್ತಿ. || ನಮೂದು ಇನ್ನೂ ಉಳಿಸಿಲ್ಲ. ಸರಿ ಇದ್ದರೆ ಹಸಿರು ಬಟನ್ ಒತ್ತಿ.",
    noSpeech: "ಈ ಫೋನಿನಲ್ಲಿ ಮಾತಿನಿಂದ ಬರೆಯುವುದು ಕೆಲಸ ಮಾಡುತ್ತಿಲ್ಲ. ಕೆಳಗೆ ಟೈಪ್ ಮಾಡಬಹುದು.", welcome: "ನಿಮ್ಮ ಲೆಕ್ಕ ನಿಮ್ಮ ಫೋನಿನಲ್ಲೇ ಉಳಿಯುತ್ತದೆ. ಮೈಕ್ ಒತ್ತಿ ಮಾತಾಡಿ.",
    testVoice: "ಇದು ಧ್ವನಿ ಪರೀಕ್ಷೆ. ನಿಮ್ಮ ಲೆಕ್ಕವನ್ನು ಹೀಗೆ ಓದಿ ಹೇಳಲಾಗುತ್ತದೆ.", saveFailed: "ಉಳಿಸಲು ಆಗಲಿಲ್ಲ. ನಮೂದು ಇಲ್ಲೇ ಇದೆ — ಮತ್ತೆ ✓ ಒತ್ತಿ. || ಉಳಿಸಲು ಆಗಲಿಲ್ಲ. ನಮೂದು ಇಲ್ಲೇ ಇದೆ, ಮತ್ತೆ ಹಸಿರು ಬಟನ್ ಒತ್ತಿ.",
  },
  ta: {
    askAmount: "எத்தனை ரூபாய்?", askType: "வேலை, லீவு, அட்வான்ஸ் அல்லது கூடுதல்?", askWhat: "என்ன மாற்ற வேண்டும்? வீடு, தொகை அல்லது நாளைச் சொல்லுங்கள்.",
    askName: "புது வீட்டின் பெயர்?", askPay: "மாதம் எத்தனை ரூபாய்?", saved: "எழுதிக்கொண்டேன் ✓ || எழுதிக்கொண்டேன்.", householdSaved: "புது வீடு சேர்க்கப்பட்டது ✓ || புது வீடு சேர்க்கப்பட்டது.",
    cancelled: "ரத்து செய்தேன். எதுவும் எழுதவில்லை.", notUnderstood: "புரியவில்லை. மீண்டும் சொல்லுங்கள், இப்படி: \"சர்மா வீட்டில் பெருக்கல் பாத்திரம் முடிந்தது\".",
    repeatConfirm: "சரியா? ஆமா அல்லது இல்லை என்று சொல்லுங்கள்.", leftUnsaved: "பதிவு இன்னும் சேமிக்கப்படவில்லை. சரியென்றால் ✓ தொடுங்கள். || பதிவு இன்னும் சேமிக்கப்படவில்லை. சரியென்றால் பச்சைப் பட்டனைத் தொடுங்கள்.",
    noSpeech: "இந்த போனில் பேசி எழுதுவது வேலை செய்யவில்லை. கீழே டைப் செய்யலாம்.", welcome: "உங்கள் கணக்கு உங்கள் போனில் மட்டுமே சேமிக்கப்படும். மைக்கைத் தொட்டுப் பேசுங்கள்.",
    testVoice: "இது குரல் சோதனை. உங்கள் கணக்கு இப்படிப் படித்துச் சொல்லப்படும்.", saveFailed: "சேமிக்க முடியவில்லை. பதிவு இங்கேயே உள்ளது — மீண்டும் ✓ தொடுங்கள். || சேமிக்க முடியவில்லை. பதிவு இங்கேயே உள்ளது, மீண்டும் பச்சைப் பட்டனைத் தொடுங்கள்.",
  },
  te: {
    askAmount: "ఎన్ని రూపాయలు?", askType: "పని, సెలవు, అడ్వాన్స్ లేదా అదనం?", askWhat: "ఏం మార్చాలి? ఇల్లు, మొత్తం లేదా రోజు చెప్పండి.",
    askName: "కొత్త ఇంటి పేరు?", askPay: "నెలకు ఎన్ని రూపాయలు?", saved: "రాసుకున్నాను ✓ || రాసుకున్నాను.", householdSaved: "కొత్త ఇల్లు చేర్చబడింది ✓ || కొత్త ఇల్లు చేర్చబడింది.",
    cancelled: "రద్దు చేశాను. ఏమీ రాయలేదు.", notUnderstood: "అర్థం కాలేదు. మళ్ళీ చెప్పండి, ఇలా: \"శర్మ ఇంట్లో ఊడ్చడం, గిన్నెలు అయ్యాయి\".",
    repeatConfirm: "సరేనా? అవును లేదా కాదు అనండి.", leftUnsaved: "నమోదు ఇంకా సేవ్ కాలేదు. సరైతే ✓ నొక్కండి. || నమోదు ఇంకా సేవ్ కాలేదు. సరైతే ఆకుపచ్చ బటన్ నొక్కండి.",
    noSpeech: "ఈ ఫోన్‌లో మాట్లాడి రాయడం పని చేయడం లేదు. కింద టైప్ చేయవచ్చు.", welcome: "మీ లెక్క మీ ఫోన్‌లోనే సేవ్ అవుతుంది. మైక్ నొక్కి మాట్లాడండి.",
    testVoice: "ఇది గొంతు పరీక్ష. మీ లెక్క ఇలా చదివి వినిపిస్తుంది.", saveFailed: "సేవ్ కాలేదు. నమోదు ఇక్కడే ఉంది — మళ్ళీ ✓ నొక్కండి. || సేవ్ కాలేదు. నమోదు ఇక్కడే ఉంది, మళ్ళీ ఆకుపచ్చ బటన్ నొక్కండి.",
  },
};

const P_HM: Record<string, Record<"hi" | "mr", Phrase>> = {
  askAmount: { hi: { display: "Kitne rupaye?", speech: "कितने रुपये?" }, mr: { display: "किती रुपये?", speech: "किती रुपये?" } },
  askType: {
    hi: { display: "Kaam, chutti, advance ya extra?", speech: "काम, छुट्टी, एडवांस या एक्स्ट्रा?" },
    mr: { display: "काम, सुट्टी, उचल की एक्स्ट्रा?", speech: "काम, सुट्टी, उचल की एक्स्ट्रा?" },
  },
  askWhat: {
    hi: { display: "Kya badalna hai? Ghar, rakam ya din boliye.", speech: "क्या बदलना है? घर, रकम या दिन बोलिए।" },
    mr: { display: "काय बदलायचं? घर, रक्कम की दिवस सांगा.", speech: "काय बदलायचं? घर, रक्कम की दिवस सांगा." },
  },
  askName: { hi: { display: "Naye ghar ka naam?", speech: "नए घर का नाम?" }, mr: { display: "नवीन घराचं नाव?", speech: "नवीन घराचं नाव?" } },
  askPay: { hi: { display: "Mahine ke kitne rupaye?", speech: "महीने के कितने रुपये?" }, mr: { display: "महिन्याला किती रुपये?", speech: "महिन्याला किती रुपये?" } },
  saved: { hi: { display: "Likh liya ✓", speech: "लिख लिया।" }, mr: { display: "लिहून ठेवलं ✓", speech: "लिहून ठेवलं." } },
  householdSaved: { hi: { display: "Naya ghar jud gaya ✓", speech: "नया घर जुड़ गया।" }, mr: { display: "नवीन घर जोडलं ✓", speech: "नवीन घर जोडलं." } },
  cancelled: { hi: { display: "Chhod diya. Kuch nahi likha.", speech: "छोड़ दिया। कुछ नहीं लिखा।" }, mr: { display: "रद्द केलं. काही लिहिलं नाही.", speech: "रद्द केलं. काही लिहिलं नाही." } },
  notUnderstood: {
    hi: { display: "Samjhi nahi. Phir se boliye, jaise: \"Sharma ji, jhaadu-bartan ho gaya\".", speech: "समझ नहीं आया। फिर से बोलिए, जैसे: शर्मा जी, झाड़ू बर्तन हो गया।" },
    mr: { display: "समजलं नाही. पुन्हा सांगा, जसं: \"शर्मा जी, झाडू-भांडी झाली\".", speech: "समजलं नाही. पुन्हा सांगा, जसं: शर्मा जी, झाडू भांडी झाली." },
  },
  repeatConfirm: { hi: { display: "Sahi hai? Haan ya nahi boliye.", speech: "सही है? हाँ या नहीं बोलिए।" }, mr: { display: "बरोबर आहे का? हो किंवा नाही सांगा.", speech: "बरोबर आहे का? हो किंवा नाही सांगा." } },
  leftUnsaved: {
    hi: { display: "Entry abhi save nahi hui. Sahi ho to ✓ dabaiye.", speech: "एंट्री अभी सेव नहीं हुई। सही हो तो हरा बटन दबाइए।" },
    mr: { display: "नोंद अजून जतन झाली नाही. बरोबर असेल तर ✓ दाबा.", speech: "नोंद अजून जतन झाली नाही. बरोबर असेल तर हिरवं बटण दाबा." },
  },
  noSpeech: {
    hi: { display: "Is phone par bolkar likhna nahi chal raha. Neeche likh kar bhi kar sakte hain.", speech: "इस फ़ोन पर बोलकर लिखना नहीं चल रहा।" },
    mr: { display: "या फोनवर बोलून लिहिणं चालत नाही. खाली टाइप करू शकता.", speech: "या फोनवर बोलून लिहिणं चालत नाही." },
  },
  welcome: {
    hi: { display: "Aapka hisaab sirf aapke phone par save hota hai. Mic dabaiye aur boliye.", speech: "आपका हिसाब सिर्फ़ आपके फ़ोन पर सेव होता है। माइक दबाइए और बोलिए।" },
    mr: { display: "तुमचा हिशोब फक्त तुमच्या फोनवर जतन होतो. माइक दाबा आणि बोला.", speech: "तुमचा हिशोब फक्त तुमच्या फोनवर जतन होतो. माइक दाबा आणि बोला." },
  },
  testVoice: {
    hi: { display: "Yeh awaaz ki jaanch hai. Aapka hisaab aise padh kar sunaya jayega.", speech: "यह आवाज़ की जाँच है। आपका हिसाब ऐसे पढ़कर सुनाया जाएगा।" },
    mr: { display: "ही आवाजाची चाचणी आहे. तुमचा हिशोब असा वाचून दाखवला जाईल.", speech: "ही आवाजाची चाचणी आहे. तुमचा हिशोब असा वाचून दाखवला जाईल." },
  },
  saveFailed: {
    hi: { display: "Save nahi hua. Entry yahin hai — dobara ✓ dabaiye.", speech: "सेव नहीं हुआ। एंट्री यहीं है, दोबारा हरा बटन दबाइए।" },
    mr: { display: "जतन झालं नाही. नोंद इथेच आहे — पुन्हा ✓ दाबा.", speech: "जतन झालं नाही. नोंद इथेच आहे, पुन्हा हिरवं बटण दाबा." },
  },
};

export const P: Record<string, Record<Lang, Phrase>> = Object.fromEntries(
  Object.entries(P_HM).map(([k, v]) => {
    const south = (l: "kn" | "ta" | "te"): Phrase => {
      const [display, speech] = P_SOUTH[l][k].split(" || ");
      return { display, speech: speech ?? display, en: P_EN[k] };
    };
    return [k, { hi: { ...v.hi, en: P_EN[k] }, mr: { ...v.mr, en: P_EN[k] }, kn: south("kn"), ta: south("ta"), te: south("te") }];
  }),
);

/** FR-12: "Sharma ji ka kitna hua?" -> days worked, leave, advances, extras and the amount owed. */
export function paydayPhrase(h: Household, p: Payday, lang: Lang): Phrase {
  const [, mm] = p.month.split("-").map(Number);
  const en = `${h.display_name}, ${MONTH_NAMES.en[mm - 1]}: ${p.days_worked} days worked, ${p.leave_days} leave (${p.allowed_leave} allowed), ₹${formatINR(p.advances)} advance, ₹${formatINR(p.extras)} extra${p.leave_deduction ? `, leave deduction ₹${formatINR(p.leave_deduction)}` : ""}. Amount due: ₹${formatINR(p.owed)}.${paidEn(p)}${p.unconfirmed ? ` (${p.unconfirmed} entries not yet confirmed)` : ""}`;
  return { ...paydayLocal(h, p, lang), en };
}

function paidEn(p: Payday): string {
  if (!p.received) return "";
  if (p.excess) return ` Received ₹${formatINR(p.received)}, ₹${formatINR(p.excess)} more than due.`;
  return ` Received ₹${formatINR(p.received)}. Still to get: ₹${formatINR(p.pending)}.`;
}

/** The "received / still to get" sentence, in the spoken language. Empty when nothing was received. */
function paidLocal(p: Payday, lang: Lang): Phrase {
  if (!p.received) return { display: "", speech: "" };
  if (isSouthern(lang)) {
    const r = SW[lang].rupees;
    const t = p.excess
      ? { kn: ` ಸಿಕ್ಕಿದ್ದು ${p.received} ${r}, ಬರಬೇಕಾದ್ದಕ್ಕಿಂತ ${p.excess} ${r} ಹೆಚ್ಚು.`, ta: ` கிடைத்தது ${p.received} ${r}, வர வேண்டியதைவிட ${p.excess} ${r} அதிகம்.`, te: ` వచ్చింది ${p.received} ${r}, రావాల్సిన దానికంటే ${p.excess} ${r} ఎక్కువ.` }[lang]
      : { kn: ` ಸಿಕ್ಕಿದ್ದು ${p.received} ${r}. ಬಾಕಿ ${p.pending} ${r}.`, ta: ` கிடைத்தது ${p.received} ${r}. மீதம் ${p.pending} ${r}.`, te: ` వచ్చింది ${p.received} ${r}. బాకీ ${p.pending} ${r}.` }[lang];
    return { display: t, speech: t };
  }
  if (lang === "hi") {
    if (p.excess) return { display: ` Mila ₹${formatINR(p.received)} — banta se ₹${formatINR(p.excess)} zyada.`, speech: ` मिला ${p.received} रुपये, बनता से ${p.excess} रुपये ज़्यादा।` };
    return { display: ` Mila ₹${formatINR(p.received)}. Baaki ₹${formatINR(p.pending)}.`, speech: ` मिला ${p.received} रुपये। बाकी ${p.pending} रुपये।` };
  }
  if (p.excess) return { display: ` मिळाले ₹${formatINR(p.received)} — देयपेक्षा ₹${formatINR(p.excess)} जास्त.`, speech: ` मिळाले ${p.received} रुपये, देयपेक्षा ${p.excess} रुपये जास्त.` };
  return { display: ` मिळाले ₹${formatINR(p.received)}. बाकी ₹${formatINR(p.pending)}.`, speech: ` मिळाले ${p.received} रुपये. बाकी ${p.pending} रुपये.` };
}

function paydayLocal(h: Household, p: Payday, lang: Lang): Phrase {
  const base = paydayBase(h, p, lang);
  const paid = paidLocal(p, lang);
  return { display: base.display + paid.display, speech: base.speech + paid.speech };
}

function paydayBase(h: Household, p: Payday, lang: Lang): Phrase {
  const [, m] = p.month.split("-").map(Number);
  if (isSouthern(lang)) {
    const r = SW[lang].rupees, n = householdName(h, lang, true), mo = MONTH_NAMES[lang][m - 1];
    const t = {
      kn: `${n}, ${mo}: ${p.days_worked} ದಿನ ಕೆಲಸ, ${p.leave_days} ರಜೆ (${p.allowed_leave} ಅನುಮತಿ), ${p.advances} ${r} ಅಡ್ವಾನ್ಸ್, ${p.extras} ${r} ಹೆಚ್ಚುವರಿ${p.leave_deduction ? `, ರಜೆ ಕಡಿತ ${p.leave_deduction} ${r}` : ""}. ನಿಮ್ಮ ಲೆಕ್ಕ: ${p.owed} ${r}.`,
      ta: `${n}, ${mo}: ${p.days_worked} நாள் வேலை, ${p.leave_days} லீவு (${p.allowed_leave} அனுமதி), ${p.advances} ${r} அட்வான்ஸ், ${p.extras} ${r} கூடுதல்${p.leave_deduction ? `, லீவு பிடித்தம் ${p.leave_deduction} ${r}` : ""}. உங்கள் கணக்கு: ${p.owed} ${r}.`,
      te: `${n}, ${mo}: ${p.days_worked} రోజులు పని, ${p.leave_days} సెలవులు (${p.allowed_leave} అనుమతి), ${p.advances} ${r} అడ్వాన్స్, ${p.extras} ${r} అదనం${p.leave_deduction ? `, సెలవు కోత ${p.leave_deduction} ${r}` : ""}. మీ లెక్క: ${p.owed} ${r}.`,
    }[lang];
    return { display: t.replace(`${p.owed} ${r}.`, `₹${formatINR(p.owed)}.`), speech: t };
  }
  if (lang === "hi") {
    const ded = p.leave_deduction ? `, chutti katauti ${formatINR(p.leave_deduction)}` : "";
    const dedS = p.leave_deduction ? `, छुट्टी कटौती ${p.leave_deduction} रुपये` : "";
    const pend = p.unconfirmed ? ` (${p.unconfirmed} entry abhi pakki nahi)` : "";
    return {
      display: `${h.display_name}, ${MONTH_NAMES.en[m - 1]}: ${p.days_worked} din kaam, ${p.leave_days} chutti (${p.allowed_leave} milti hain), ${formatINR(p.advances)} advance, ${formatINR(p.extras)} extra${ded}. Aapka hisaab: ₹${formatINR(p.owed)}.${pend}`,
      speech: `${householdName(h, lang, true)}, ${MONTH_NAMES.hi[m - 1]}: ${p.days_worked} दिन काम, ${p.leave_days} छुट्टी, ${p.advances} रुपये एडवांस, ${p.extras} रुपये एक्स्ट्रा${dedS}. आपका हिसाब: ${p.owed} रुपये।`,
    };
  }
  const ded = p.leave_deduction ? `, सुट्टी कपात ${p.leave_deduction} रुपये` : "";
  const t = `${householdName(h, lang, true)}, ${MONTH_NAMES.mr[m - 1]}: ${p.days_worked} दिवस काम, ${p.leave_days} सुट्ट्या, ${p.advances} रुपये उचल, ${p.extras} रुपये एक्स्ट्रा${ded}. तुमचा हिशोब: ${p.owed} रुपये.`;
  return { display: t.replace(`${p.owed} रुपये.`, `₹${formatINR(p.owed)}.`), speech: t };
}

export function allTotalsPhrase(items: { h: Household; p: Payday }[], lang: Lang): Phrase {
  const total = items.reduce((a, x) => a + x.p.owed, 0);
  const en = `${items.map((x) => `${x.h.display_name}: ₹${formatINR(x.p.owed)}`).join("; ")}. Total: ₹${formatINR(total)}.`;
  return { ...allTotalsLocal(items, lang), en };
}

function allTotalsLocal(items: { h: Household; p: Payday }[], lang: Lang): Phrase {
  const sum = items.reduce((a, x) => a + x.p.owed, 0);
  if (isSouthern(lang)) {
    const r = SW[lang].rupees;
    return {
      display: `${items.map((x) => `${householdName(x.h, lang, false)}: ₹${formatINR(x.p.owed)}`).join("; ")}. ${SW[lang].total}: ₹${formatINR(sum)}.`,
      speech: `${items.map((x) => `${householdName(x.h, lang, true)}: ${x.p.owed} ${r}`).join("; ")}. ${SW[lang].total} ${sum} ${r}.`,
    };
  }
  if (lang === "hi") {
    return {
      display: `${items.map((x) => `${x.h.display_name}: ₹${formatINR(x.p.owed)}`).join("; ")}. Kul: ₹${formatINR(sum)}.`,
      speech: `${items.map((x) => `${householdName(x.h, lang, true)}: ${x.p.owed} रुपये`).join("; ")}. कुल ${sum} रुपये।`,
    };
  }
  return {
    display: `${items.map((x) => `${householdName(x.h, lang, true)}: ₹${formatINR(x.p.owed)}`).join("; ")}. एकूण: ₹${formatINR(sum)}.`,
    speech: `${items.map((x) => `${householdName(x.h, lang, true)}: ${x.p.owed} रुपये`).join("; ")}. एकूण ${sum} रुपये.`,
  };
}

/** FR-18: "Aaj kahan kaam kiya?" reads out today's entries across households. */
export function todayPhrase(entries: Entry[], households: Household[], lang: Lang, date: string, today: Date): Phrase {
  const todays = entries.filter((e) => e.date === date && e.confirmed && !e.deleted);
  const day = enDay(date, today) ?? "Today";
  const byH = new Map<string, Entry[]>();
  for (const e of todays) byH.set(e.household_id, [...(byH.get(e.household_id) ?? []), e]);
  const bit = (e: Entry) => (e.type === "work" ? e.tasks.map((t) => enTask(t)).join(", ") || "work done" : e.type === "leave" ? "leave" : `₹${formatINR(e.amount)} ${e.type}`);
  const en = todays.length
    ? `${day}: ${[...byH.entries()].map(([hid, es]) => `${households.find((x) => x.id === hid)?.display_name ?? "?"} — ${es.map(bit).join(", ")}`).join("; ")}.`
    : `${day}: nothing recorded yet.`;
  return { ...todayLocal(entries, households, lang, date, today), en };
}

function todayLocal(entries: Entry[], households: Household[], lang: Lang, date: string, today: Date): Phrase {
  const day = date === iso(today) ? (isSouthern(lang) ? { display: SW[lang].today, speech: SW[lang].today } : lang === "hi" ? { display: "Aaj", speech: "आज" } : { display: "आज", speech: "आज" }) : dayWord(date, today, lang)!;
  const todays = entries.filter((e) => e.date === date && e.confirmed && !e.deleted);
  if (!todays.length && isSouthern(lang)) {
    const t = { kn: `${day.display} ಇನ್ನೂ ಏನೂ ಬರೆದಿಲ್ಲ.`, ta: `${day.display} இன்னும் எதுவும் பதியவில்லை.`, te: `${day.display} ఇంకా ఏమీ రాయలేదు.` }[lang];
    return { display: t, speech: t };
  }
  if (!todays.length) {
    return lang === "hi"
      ? { display: `${day.display} abhi kuch nahi likha.`, speech: `${day.speech} अभी कुछ नहीं लिखा।` }
      : { display: `${day.display} अजून काही लिहिलं नाही.`, speech: `${day.speech} अजून काही लिहिलं नाही.` };
  }
  const byH = new Map<string, Entry[]>();
  for (const e of todays) byH.set(e.household_id, [...(byH.get(e.household_id) ?? []), e]);
  const seg = (forSpeech: boolean) =>
    [...byH.entries()]
      .map(([hid, es]) => {
        const h = households.find((x) => x.id === hid);
        const bits = es.map((e) => {
          if (e.type === "leave") return TYPE_WORD[lang].leave[forSpeech ? "speech" : "display"];
          if (e.type === "work") return e.tasks.map((t) => taskLabel(t, lang, forSpeech)).join(", ") || TYPE_WORD[lang].work[forSpeech ? "speech" : "display"];
          const word = TYPE_WORD[lang][e.type][forSpeech ? "speech" : "display"];
          return `${forSpeech ? e.amount : "₹" + formatINR(e.amount)} ${forSpeech ? (isSouthern(lang) ? SW[lang].rupees : "रुपये") + " " : ""}${word}`;
        });
        return `${householdName(h, lang, forSpeech)} — ${bits.join(", ")}`;
      })
      .join("; ");
  return { display: `${day.display}: ${seg(false)}.`, speech: `${day.speech}: ${seg(true)}.` };
}

// ---------------------------------------------------------------- employer summary (FR-13)

/** The words of the message to the employer. Written as she would say it, not as a report. */
const SUMMARY: Record<EmployerLang, {
  hello: (name: string) => string; intro: (month: string) => string; days: string; leave: (n: number, allowed: number) => string;
  pay: string; extra: string; advance: string; cut: string; total: string; got: string; due: string;
  extraPaid: (amount: string) => string; clear: string; thanks: string;
}> = {
  en: {
    hello: (n) => `Namaste ${n},`, intro: (m) => `Here is my work account for ${m}.`,
    days: "Days I worked", leave: (n, a) => `Days off: ${n} (${a} allowed)`, pay: "Monthly salary", extra: "Extra work",
    advance: "Advance already taken", cut: "Cut for extra days off", total: "Total for this month", got: "Already received", due: "Still to be paid",
    extraPaid: (x) => `You have paid ${x} extra.`, clear: "Nothing is pending.", thanks: "Thank you",
  },
  hi: {
    hello: (n) => `नमस्ते ${n},`, intro: (m) => `${m} का मेरा हिसाब यह है।`,
    days: "काम के दिन", leave: (n, a) => `छुट्टी: ${n} (${a} की छूट)`, pay: "महीने की तनख्वाह", extra: "अलग काम के",
    advance: "एडवांस लिया हुआ", cut: "ज़्यादा छुट्टी की कटौती", total: "इस महीने का कुल", got: "अब तक मिला", due: "अभी देना बाकी",
    extraPaid: (x) => `आपने ${x} ज़्यादा दिए हैं।`, clear: "कुछ बाकी नहीं है।", thanks: "धन्यवाद",
  },
  mr: {
    hello: (n) => `नमस्कार ${n},`, intro: (m) => `${m} चा माझा हिशोब असा आहे.`,
    days: "कामाचे दिवस", leave: (n, a) => `सुट्ट्या: ${n} (${a} मान्य)`, pay: "महिन्याचा पगार", extra: "जादा कामाचे",
    advance: "घेतलेली उचल", cut: "जास्त सुट्ट्यांची कपात", total: "या महिन्याची एकूण रक्कम", got: "आत्तापर्यंत मिळाले", due: "अजून देणे बाकी",
    extraPaid: (x) => `तुम्ही ${x} जास्त दिले आहेत.`, clear: "काही बाकी नाही.", thanks: "धन्यवाद",
  },
  kn: {
    hello: (n) => `ನಮಸ್ಕಾರ ${n} ಅವರೇ,`, intro: (m) => `${m} ತಿಂಗಳ ನನ್ನ ಕೆಲಸದ ಲೆಕ್ಕ ಇಲ್ಲಿದೆ.`,
    days: "ಕೆಲಸ ಮಾಡಿದ ದಿನಗಳು", leave: (n, a) => `ರಜೆ: ${n} (${a} ಅನುಮತಿ)`, pay: "ತಿಂಗಳ ಸಂಬಳ", extra: "ಹೆಚ್ಚುವರಿ ಕೆಲಸ",
    advance: "ತೆಗೆದುಕೊಂಡ ಅಡ್ವಾನ್ಸ್", cut: "ಹೆಚ್ಚು ರಜೆಯ ಕಡಿತ", total: "ಈ ತಿಂಗಳ ಒಟ್ಟು", got: "ಇಲ್ಲಿಯವರೆಗೆ ಸಿಕ್ಕಿದ್ದು", due: "ಇನ್ನೂ ಕೊಡಬೇಕಾದದ್ದು",
    extraPaid: (x) => `ನೀವು ${x} ಹೆಚ್ಚು ಕೊಟ್ಟಿದ್ದೀರಿ.`, clear: "ಏನೂ ಬಾಕಿ ಇಲ್ಲ.", thanks: "ಧನ್ಯವಾದಗಳು",
  },
  ta: {
    hello: (n) => `வணக்கம் ${n} அவர்களே,`, intro: (m) => `${m} மாதத்திற்கான என் வேலைக் கணக்கு இதோ.`,
    days: "வேலை செய்த நாட்கள்", leave: (n, a) => `விடுமுறை: ${n} (${a} அனுமதி)`, pay: "மாதச் சம்பளம்", extra: "கூடுதல் வேலை",
    advance: "வாங்கிய அட்வான்ஸ்", cut: "கூடுதல் விடுமுறைக்கான பிடித்தம்", total: "இந்த மாத மொத்தம்", got: "இதுவரை கிடைத்தது", due: "இன்னும் தர வேண்டியது",
    extraPaid: (x) => `நீங்கள் ${x} அதிகம் கொடுத்துள்ளீர்கள்.`, clear: "பாக்கி எதுவும் இல்லை.", thanks: "நன்றி",
  },
  te: {
    hello: (n) => `నమస్తే ${n} గారు,`, intro: (m) => `${m} నెల నా పని లెక్క ఇది.`,
    days: "పని చేసిన రోజులు", leave: (n, a) => `సెలవులు: ${n} (${a} అనుమతి)`, pay: "నెల జీతం", extra: "అదనపు పని",
    advance: "తీసుకున్న అడ్వాన్స్", cut: "అదనపు సెలవుల కోత", total: "ఈ నెల మొత్తం", got: "ఇప్పటివరకు వచ్చింది", due: "ఇంకా ఇవ్వాల్సింది",
    extraPaid: (x) => `మీరు ${x} ఎక్కువ ఇచ్చారు.`, clear: "బాకీ ఏమీ లేదు.", thanks: "ధన్యవాదాలు",
  },
};

export function employerSummary(worker: Worker, h: Household, p: Payday, lang: EmployerLang): string {
  const w = SUMMARY[lang];
  const name = isSouthern(lang) ? southernName(h, lang) : lang === "en" ? h.display_name : householdName(h, lang, true);
  const rs = (n: number) => `₹${formatINR(n)}`;
  const sender = worker.name?.trim();
  return [
    w.hello(name),
    "",
    w.intro(monthLabel(p.month, lang)),
    "",
    `• ${w.days}: ${p.days_worked}`,
    `• ${w.leave(p.leave_days, p.allowed_leave)}`,
    `• ${w.pay}: ${rs(p.monthly_pay)}`,
    p.extras ? `• ${w.extra}: + ${rs(p.extras)}` : null,
    p.advances ? `• ${w.advance}: − ${rs(p.advances)}` : null,
    p.leave_deduction ? `• ${w.cut}: − ${rs(p.leave_deduction)}` : null,
    "",
    p.owed >= 0 ? `${w.total}: ${rs(p.owed)}` : null,
    p.received ? `${w.got}: ${rs(p.received)}` : null,
    p.pending > 0 ? `${w.due}: ${rs(p.pending)}` : p.excess > 0 ? w.extraPaid(rs(p.excess)) : w.clear,
    "",
    sender ? `${w.thanks},\n${sender}` : w.thanks,
  ].filter((line) => line !== null).join("\n");
}

/** Entry type as shown on screen. */
export function typeLabel(t: EntryType, screen: ScreenLang): string {
  return screen === "en" ? EN_TYPE[t] : TYPE_WORD[screen][t].display;
}

export function taskLabelUi(id: string, screen: ScreenLang): string {
  return screen === "en" ? enTask(id) : taskLabel(id, screen, false);
}

/** A phrase builder: each reply can be shown in any screen language and spoken in the spoken language. */
export type PhraseFn = (l: Lang) => Phrase;
