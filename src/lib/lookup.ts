import { db, entriesForMonth, paymentsForMonth } from "./db";
import { iso, fromIso, monthKey, monthLabel, resolveDate, resolveMonth, MONTH_NAMES } from "./dates";
import { computePayday } from "./payday";
import { normalize } from "./normalize";
import { householdName, type PhraseFn } from "./phrases";
import { nameKey, isQuestion, languageOf, localized, mentions, money, moneyKind } from "./services";
import type { Household, ScreenLang } from "./types";

export interface Choice {
  label: string;
  phrase: PhraseFn;
  /** Gets her words when she answered by voice or typing (a tap sends the label). */
  run?: (text?: string) => Promise<void>;
  /** Her spoken answer picks this choice ("haan", "paanch sau", "Ramesh wala"); checked in order, first wins. */
  match?: (text: string) => boolean;
  /** Not drawn as a button (a catch-all, e.g. any other amount she says). Kept after the drawn ones. */
  hidden?: boolean;
}
export interface Answer { phrase: PhraseFn; choices?: Choice[] }
const messages = {
  missing: { en: "No matching record. Which name or date should I look up?", hi: "कोई मिलती हुई नोंद नहीं मिली। कौन सा नाम या तारीख देखूँ?", mr: "जुळणारी नोंद मिळाली नाही. कोणते नाव किंवा तारीख पाहू?", kn: "ಹೊಂದುವ ದಾಖಲೆ ಇಲ್ಲ. ಯಾವ ಹೆಸರು ಅಥವಾ ದಿನಾಂಕ ನೋಡಲಿ?", ta: "பொருந்தும் பதிவு இல்லை. எந்தப் பெயர் அல்லது தேதியைப் பார்க்கட்டும்?", te: "సరిపోయే రికార్డు లేదు. ఏ పేరు లేదా తేదీ చూడాలి?" },
  choose: { en: "Which record did you mean?", hi: "कौन सी नोंद देखूँ?", mr: "कोणती नोंद पाहू?", kn: "ನೀವು ಯಾವ ದಾಖಲೆ ಹೇಳಿದಿರಿ?", ta: "நீங்கள் எந்தப் பதிவைச் சொன்னீர்கள்?", te: "మీరు ఏ రికార్డు అన్నారు?" },
  unknown: { en: "That amount was not recorded.", hi: "यह रकम दर्ज नहीं है।", mr: "ही रक्कम नोंदलेली नाही.", kn: "ಆ ಮೊತ್ತ ಬರೆದಿಲ್ಲ.", ta: "அந்தத் தொகை பதியவில்லை.", te: "ఆ మొత్తం రాయలేదు." },
  period: { en: "The remaining salary is calculated by month. Which month?", hi: "बाकी वेतन महीने के हिसाब से है। कौन सा महीना?", mr: "बाकी पगार महिन्यानुसार आहे. कोणता महिना?", kn: "ಉಳಿದ ಸಂಬಳ ತಿಂಗಳ ಪ್ರಕಾರ ಲೆಕ್ಕ ಹಾಕಲಾಗುತ್ತದೆ. ಯಾವ ತಿಂಗಳು?", ta: "மீதச் சம்பளம் மாதவாரியாகக் கணக்கிடப்படும். எந்த மாதம்?", te: "మిగిలిన జీతం నెల వారీగా లెక్కిస్తారు. ఏ నెల?" }
};
const labels = {
  advance: { en: "Advance", hi: "एडवांस", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" }, extra: { en: "Extra", hi: "अतिरिक्त", mr: "जादा", kn: "ಹೆಚ್ಚುವರಿ", ta: "கூடுதல்", te: "అదనం" },
  salary: { en: "Salary received", hi: "वेतन मिला", mr: "पगार मिळाला", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" }, balance: { en: "Remaining", hi: "बाकी", mr: "बाकी", kn: "ಉಳಿದದ್ದು", ta: "மீதம்", te: "మిగిలింది" },
  charged: { en: "Price", hi: "कीमत", mr: "किंमत", kn: "ಬೆಲೆ", ta: "விலை", te: "ధర" }, received: { en: "Received", hi: "मिले", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" }
};
export function periodOf(text: string, today: Date) {
  const exact = text.match(/\b(\d{4}-\d{2})(-\d{2})?\b/);
  if (exact) return exact[0];
  const tokens = normalize(text).split(" ");
  for (const names of Object.values(MONTH_NAMES)) {
    const i = tokens.findIndex(w => names.some(m => m.toLowerCase() === w));
    if (i < 0) continue;
    const day = [tokens[i - 1], tokens[i + 1]].find(w => /^\d{1,2}(?:st|nd|rd|th)?$/.test(w ?? ""));
    if (day) {
      const year = Number(tokens.find(w => /^20\d{2}$/.test(w))) || Number(resolveMonth(text, today, []).slice(0, 4));
      const month = names.findIndex(m => m.toLowerCase() === tokens[i]) + 1;
      return [year, String(month).padStart(2, "0"), String(parseInt(day)).padStart(2, "0")].join("-");
    }
  }
  const d = resolveDate(text.replace(/आजच(?:ा|ी|े|्या)/g, "आज").replace(/कालच(?:ा|ी|े|्या)/g, "काल"), today);
  if (d.word) return d.date;
  const m = resolveMonth(text, today, ["last month", "pichhle mahine", "पिछले महीने", "मागच्या महिन्यात", "मागील महिन्यात", "ಹಿಂದಿನ ತಿಂಗಳು", "ಕಳೆದ ತಿಂಗಳು", "போன மாசம்", "போன மாதம்", "కడచిన నెల", "పోయిన నెల", "గత నెల"]);
  const monthNames = Object.values(MONTH_NAMES).flat().map(x => x.toLowerCase());
  const words = normalize(text).split(" ");
  if (m !== monthKey(today) || words.some(w => monthNames.includes(w)) || /month|mahine|महीने|महिने|महिन|ತಿಂಗಳ|மாத|மாச|నెల/i.test(text)) {
    const year = text.match(/\b(20\d{2})\b/)?.[1];
    return year ? year + m.slice(4) : m;
  }
  return "";
}
// Match a grammatical subject in full so "Activa Deluxe" cannot become "Activa".
function namedSubject(text: string): string | null {
  const s = normalize(text).replace(/[\s?？!.।]+$/u, "").replace(/^(today|yesterday|आज|कल|काल|aaj|kal)\s+/i, "");
  const english = s.match(/\b(?:for|from) (?:the )?(.+?)(?=\s+(?:today|yesterday|on|in|this month|last month)\b|$)/i);
  const local = s.match(/^(.+?)\s+(?:se|ke|ki|ka|से|के|की|का|कडून|जींकडून)\s+(?:kitn|कित|kiti|price|keemat)/i);
  const marathi = s.match(/^([^ ]+(?:चे|चा|ची|च्या))\s+किती/);
  return (english?.[1] ?? local?.[1] ?? marathi?.[1])?.replace(/\s+(?:ji|जी)$/i, "") ?? null;
}

function periodText(period: string, today: Date, l: ScreenLang) {
  if (!period) return { en: "All dates", hi: "सभी तारीखें", mr: "सर्व तारखा", kn: "ಎಲ್ಲಾ ದಿನಾಂಕಗಳು", ta: "எல்லா தேதிகளும்", te: "అన్ని తేదీలు" }[l];
  if (period === iso(today)) return { en: "Today", hi: "आज", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" }[l];
  if (period.length === 7) return period === monthKey(today) ? { en: "This month", hi: "इस महीने", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" }[l] : monthLabel(period, l);
  return fromIso(period).toLocaleDateString(l + "-IN", { year: "numeric", month: "long", day: "numeric" });
}
const balance = /balance|pending|outstanding|unpaid|\bdue\b|\bowe[sd]?\b|still to (?:get|receive)|left to (?:get|receive)|ba[ak]+i|बाकी|बकाया|शिल्लक|येणे|ಬಾಕಿ|ಉಳಿದ|ಬರಬೇಕು|பாக்கி|மீதி|வர வேண்டும்|బాకీ|మిగిలిం|రావాలి/i;
const aggregate = /\b(total|kul|sabhi)\b|एकूण|कुल|सभी|ಒಟ್ಟು|மொத்தம்|మొత్తం/i;
export async function lookup(text: string, households: Household[], today: Date, fallback: ScreenLang): Promise<Answer | null> {
  if (!isQuestion(text) && !aggregate.test(text) && !/hisaab|हिसाब|हिशोब|ಲೆಕ್ಕ|கணக்கு|లెక్క/i.test(text)) return null;
  const language = languageOf(text, fallback);
  const message = (key: keyof typeof messages) => localized(l => messages[key][l], language);
  const period = periodOf(text, today);
  const subject = namedSubject(text);
  const matches = households.filter(h => [h.display_name.replace(/\s+(ji|जी)$/i, ""), ...h.aliases].filter(Boolean).some(n => subject ? nameKey(n) === nameKey(subject) : mentions(text, n)));
  const hhFact = /advance|एडवांस|अडवांस|उचल|अग्रिम|ಅಡ್ವಾನ್ಸ್|ಮುಂಗಡ|அட்வான்ஸ்|முன்பணம்|అడ్వాన్స్|ముందస్తు/i.test(text) ? "advance" : /extra|एक्स्ट्रा|जादा|अतिरिक्त|ಹೆಚ್ಚುವರಿ|ಎಕ್ಸ್ಟ್ರಾ|கூடுதல்|எக்ஸ்ட்ரா|అదనం|అదనపు|ఎక్స్ట్రా/i.test(text) ? "extra" : /salary|पगार|वेतन|तनख्वाह|pagaar|pagar|ಸಂಬಳ|சம்பளம்|జీతం/i.test(text) && !balance.test(text) ? "salary" : null;
  if (hhFact || (matches.length && balance.test(text))) {
    const fact = hhFact ?? "balance";
    const span = period || monthKey(today), month = span.slice(0, 7);
    if (!matches.length) return { phrase: message("missing") };
    const [entries, payments] = await Promise.all([entriesForMonth(month),
    span.length > 7 && fact === "salary" ? db.payments.filter(p => p.date === span).toArray() : paymentsForMonth(month)]);
    const choices = matches.map(h => {
      const rows = entries.filter(e => e.household_id === h.id && e.confirmed && !e.deleted && e.date.startsWith(span) && e.type === fact);
      const ps = payments.filter(p => p.household_id === h.id && !p.deleted && (span.length === 7 || p.date === span));
      let n: number | null;
      if (fact === "salary") n = ps.length ? ps.reduce((a, p) => a + p.amount, 0) : null;
      else if (fact === "balance") n = computePayday(h, entries, month, payments).pending;
      else n = rows.length ? rows.reduce((a, e) => a + e.amount, 0) : null;
      const phrase = localized((l, s) => {
        const when = periodText(span, today, l), name = l === "en" ? h.display_name : householdName(h, l, true);
        if (n === null) return [when, name, labels[fact][l], { en: "No matching record.", hi: "कोई रिकॉर्ड नहीं मिला।", mr: "नोंद मिळाली नाही.", kn: "ಹೊಂದುವ ದಾಖಲೆ ಇಲ್ಲ.", ta: "பொருந்தும் பதிவு இல்லை.", te: "సరిపోయే రికార్డు లేదు." }[l]].join(" · ");
        const amount = money(n, l, s);
        // Whole sentences: they are read aloud, and "· · ·" fragments sound robotic.
        if (fact === "advance") return { en: when + ", you received " + amount + " in advances from " + name + ".", hi: when + " " + name + " से " + amount + " एडवांस मिले।", mr: when + " " + name + " कडून " + amount + " उचल मिळाली.", kn: when + " " + name + " ಅವರಿಂದ " + amount + " ಅಡ್ವಾನ್ಸ್ ಸಿಕ್ಕಿದೆ.", ta: when + " " + name + " அவர்களிடமிருந்து " + amount + " அட்வான்ஸ் கிடைத்தது.", te: when + " " + name + " గారి నుండి " + amount + " అడ్వాన్స్ వచ్చింది." }[l];
        if (fact === "balance") return n === 0
          ? { en: when + ", nothing is left to get from " + name + ".", hi: when + " " + name + " से कुछ बाकी नहीं है।", mr: when + " " + name + " कडून काही बाकी नाही.", kn: when + " " + name + " ಅವರಿಂದ ಏನೂ ಬಾಕಿ ಇಲ್ಲ.", ta: when + " " + name + " அவர்களிடமிருந்து எதுவும் பாக்கி இல்லை.", te: when + " " + name + " గారి నుండి ఏమీ బాకీ లేదు." }[l]
          : { en: when + ", " + name + " still owes you " + amount + ".", hi: when + " " + name + " से " + amount + " मिलना बाकी है।", mr: when + " " + name + " कडून " + amount + " येणे बाकी आहे.", kn: when + " " + name + " ಅವರಿಂದ ಇನ್ನೂ " + amount + " ಬರಬೇಕು.", ta: when + " " + name + " அவர்களிடமிருந்து இன்னும் " + amount + " வர வேண்டும்.", te: when + " " + name + " గారి నుండి ఇంకా " + amount + " రావాలి." }[l];
        if (fact === "salary") return { en: when + ", you got " + amount + " salary from " + name + ".", hi: when + " " + name + " से " + amount + " तनख्वाह मिली।", mr: when + " " + name + " कडून " + amount + " पगार मिळाला.", kn: when + " " + name + " ಅವರಿಂದ " + amount + " ಸಂಬಳ ಸಿಕ್ಕಿದೆ.", ta: when + " " + name + " அவர்களிடமிருந்து " + amount + " சம்பளம் கிடைத்தது.", te: when + " " + name + " గారి నుండి " + amount + " జీతం వచ్చింది." }[l];
        if (fact === "extra") return { en: when + ", " + name + " gave " + amount + " extra.", hi: when + " " + name + " से " + amount + " अतिरिक्त मिले।", mr: when + " " + name + " कडून " + amount + " जादा मिळाले.", kn: when + " " + name + " ಅವರಿಂದ " + amount + " ಹೆಚ್ಚುವರಿ ಸಿಕ್ಕಿದೆ.", ta: when + " " + name + " அவர்களிடமிருந்து " + amount + " கூடுதலாகக் கிடைத்தது.", te: when + " " + name + " గారి నుండి " + amount + " అదనంగా వచ్చింది." }[l];
        return [when, name, labels[fact][l], amount].join(" · ");
      }, language);
      return { label: (matches.length > 1 ? String(matches.indexOf(h) + 1) + ". " : "") + h.display_name, phrase };
    });
    if (fact === "balance" && span.length > 7) return { phrase: message("period") };
    return choices.length === 1 ? choices[0] : { phrase: message("choose"), choices };
  }
  // Preserve existing household payday and attendance recaps for known names / explicitly collective requests.
  if (/kahan|कहाँ|कुठे|कहां|where did/i.test(text)) return null;
  if (/hisaab|हिसाब|हिशोब|kitna hua|कितना हुआ|किती झाल/i.test(text) && (matches.length || /sab|सभी|सबका|सगळ|everyone/i.test(text))) return null;
  let jobs;
  if (period) {
    jobs = await db.services.where("date").between(period, period + "\uffff", true, true).toArray();
  } else if (subject && !aggregate.test(text)) {
    const names = (await db.services.orderBy("name").uniqueKeys()).filter((n): n is string => typeof n === "string" && nameKey(n) === nameKey(subject));
    jobs = await db.services.where("name").anyOf(names).toArray();
  } else {
    jobs = await db.services.toArray();
  }
  const named = jobs.filter(j => subject ? nameKey(subject) === nameKey(j.name) : mentions(text, j.name));
  // Only a generic service-total request may sum unnamed jobs. Never turn an unknown name into everyone's total.
  const generic = aggregate.test(text) && (/\b(service[s]?|jobs?|repairs?)\b|कामों|सेवा|कामांचा|दुरुस्ती/i.test(text) || !!period) &&
    normalize(text.replace(/\d{4}-\d{2}(?:-\d{2})?/g, "")).split(" ").every(w => /^(what|was|is|the|my|all|for|in|on|s|today|today.s|yesterday|service[s]?|jobs?|repairs?|total|received|paid|charged|price|how|much|last|this|month|aaj|ka|ke|kul|kitna|hua|आज|आजचा|आजचे|आजच्या|का|के|सभी|कामों|सेवा|कामांचा|एकूण|एकंदर|किती|झाला|मिळाले|कुल|कितना|हुआ|दुरुस्ती|पैसे|पैसा|बताओ|है|रकम|रुपये|\d+)$/.test(w) || Object.values(MONTH_NAMES).flat().some(m => m.toLowerCase() === w));
  const found = named.length ? named : generic ? jobs : [];
  if (!found.length) return { phrase: message("missing") };
  const fact = balance.test(text) ? "balance" : moneyKind(text) === "charged" ? "charged" : "received";
  const result = (rows: typeof jobs, span: string) => localized((l, s) => {
    const values = rows.map(r => fact === "balance" ? (r.charged === null || r.received === null ? null : r.charged - r.received) : r[fact]);
    const label = named.length ? rows[0].name : { en: "Service total", hi: "सेवा का कुल", mr: "सेवेची एकूण रक्कम", kn: "ಸೇವೆಯ ಒಟ್ಟು", ta: "சேவை மொத்தம்", te: "సేవ మొత్తం" }[l];
    const when = periodText(span, today, l);
    const unknown = values.filter(v => v === null).length;
    if (unknown === values.length || (unknown && fact === "balance")) return [when, label, labels[fact][l], messages.unknown[l]].join(" · ");
    const amount = money(values.reduce<number>((a, v) => a + (v ?? 0), 0), l, s);
    if (unknown) return [when, label, labels[fact][l], amount, { en: "Amount unrecorded for " + unknown + " jobs.", hi: unknown + " कामों की रकम दर्ज नहीं है।", mr: unknown + " कामांची रक्कम नोंदलेली नाही.", kn: unknown + " ಕೆಲಸಗಳ ಮೊತ್ತ ಬರೆದಿಲ್ಲ.", ta: unknown + " வேலைகளின் தொகை பதியவில்லை.", te: unknown + " పనుల మొత్తం రాయలేదు." }[l]].join(" · ");
    if (fact === "received") return { en: when + ", " + label + ": received " + amount + ".", hi: when + " · " + label + " के लिए " + amount + " मिले।", mr: when + " · " + label + " साठी " + amount + " मिळाले.", kn: when + " · " + label + " ಗೆ " + amount + " ಸಿಕ್ಕಿದೆ.", ta: when + " · " + label + " க்கு " + amount + " கிடைத்தது.", te: when + " · " + label + " కి " + amount + " వచ్చింది." }[l];
    return [when, label, labels[fact][l], amount].join(" · ");
  }, language);
  if ((!aggregate.test(text) || new Set(named.map(j => nameKey(j.name))).size > 1) && found.length > 1) {
    const choices = found.map((r, i) => ({ label: (i + 1) + ". " + r.name + " · " + r.date, phrase: result([r], r.date) }));
    return { phrase: localized(l => messages.choose[l] + " " + choices.map(c => c.label).join("; "), language), choices };
  }
  return { phrase: result(found, period || (found.length === 1 ? found[0].date : "")) };
}
