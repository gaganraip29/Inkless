// "How much did I spend on travel?": which of her expenses the question is about, so the answer is only that.
import { spendWhat, spendWhatFrom } from "./categories";
import { purposesOf } from "./purpose";
import type { LedgerEntry } from "./types";

/** Question words, dates and money words; what is left of the question is the thing she asked about. */
const ASKING = new Set((
  "how much many did do does i we have has had spend spent spending expense expenses expenditure cost total amount my me mine tell show give get got receive received earn earned came come what which where is are was were been be the a an on for of in at to from this that these month months week day today yesterday last all so far till until now money rupees rupee rs paid pay made make about please can you u as and any personal overall " +
  "kitna kitne kitni kharcha kharch kharche kharchaa hua hue hui kiya kiye maine mera meri mere par pe ka ki ke ko se mein is iss mahine mahina aaj kal batao bataiye dikhao mila mile mili aaya aaye gaya lage lagaya kul " +
  "कितना कितने कितनी खर्च खर्चा हुआ हुए हुई किया किए मैंने मेरा मेरी मेरे पर का की के को से में इस महीने महीना आज कल बताओ बताइए दिखाओ मिला मिले आया आए गया कुल किती झाला झाले झाली मी माझा माझी वर या महिन्यात महिना काल सांगा दाखवा मिळाले एकूण " +
  "ಎಷ್ಟು ಎಷ್ಟಾಯ್ತು ಖರ್ಚು ಖರ್ಚಾಯ್ತು ಖರ್ಚಾಗಿದೆ ಆಯ್ತು ಆಗಿದೆ ಮಾಡಿದೆ ಮಾಡಿದ್ದೇನೆ ನಾನು ನನ್ನ ಈ ತಿಂಗಳು ತಿಂಗಳಲ್ಲಿ ಇವತ್ತು ಇಂದು ನಿನ್ನೆ ಹಣ ಒಟ್ಟು ಹೇಳಿ ತೋರಿಸಿ ಸಿಕ್ಕಿತು ಬಂತು " +
  "எவ்வளவு செலவு செய்தேன் ஆனது ஆயிற்று நான் என் இந்த மாதம் மாதத்தில் இன்று நேற்று மொத்தம் பணம் சொல்லு காட்டு கிடைத்தது வந்தது " +
  "ఎంత ఖర్చు అయింది చేశాను నేను నా ఈ నెల నెలలో ఈరోజు నిన్న మొత్తం డబ్బు చెప్పు చూపించు వచ్చింది"
).split(" "));

const BREAKDOWN = /\b(where|category|categories|categorywise|wise|breakdown|break up|breakup|list|each|what all|on what|which things)\b|कहाँ|कहां|किस|कुठे|ಎಲ್ಲಿ|ಯಾವ|எங்கே|என்னென்ன|ఎక్కడ|ఏమేమి/i;
/** Kinds that are also a whole heading: asking for "rent" or "travel" takes everything under it. */
const HEADINGS = new Set(["rent", "travel", "ration", "medicine", "bills"]);

export interface SpendQuestion {
  thing: string; // her words for what she asked about ("school fees"); "" = everything
  breakdown: boolean; // she asked where it went: list the headings
}

export function askedSpend(question: string): SpendQuestion {
  const breakdown = BREAKDOWN.test(question);
  const words = question.split(/[\s,.;:!?？।"“”()₹\/-]+/u)
    .filter((w) => /\p{L}/u.test(w) && !/\d/.test(w) && !ASKING.has(w.toLowerCase().replace(/['’]s?$/, "")) && !BREAKDOWN.test(w));
  return { thing: !breakdown && words.length && words.length <= 4 ? words.join(" ") : "", breakdown };
}

/** The name an expense goes by (older rows kept only their sentence). */
const nameOf = (r: LedgerEntry): string => spendWhat(r) || spendWhatFrom(r.raw_text) || "";
const plain = (s: string) => s.toLowerCase().replace(/s\b/g, "").trim();

/** The rows the question is about. */
export function matchSpend<T extends LedgerEntry>(rows: T[], q: SpendQuestion): T[] {
  if (!q.thing) return rows;
  const kinds = purposesOf(q.thing);
  // "school fees" means school, not every fee; "house rent" means the house, not every rent.
  const asked = kinds.length > 1 ? kinds.filter((k) => k !== "fees" && k !== "rent") : kinds;
  if (asked.length === 1 && HEADINGS.has(asked[0])) {
    return rows.filter((r) => r.party_id === `spend-${asked[0]}` || purposesOf(nameOf(r)).includes(asked[0]));
  }
  if (asked.length) return rows.filter((r) => { const has = purposesOf(nameOf(r) || r.raw_text); return asked.every((k) => has.includes(k)); });
  const t = plain(q.thing);
  return rows.filter((r) => plain(nameOf(r)).includes(t) || plain(r.raw_text).includes(t));
}
