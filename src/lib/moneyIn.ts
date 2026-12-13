// Personal expenses records money going out; this tells when a sentence is about money coming in instead.
import { spendWhatFrom } from "./categories";

// Latin words are whole words; Indian-script words are matched from their start.
const word = (latin: string, indic: string) => new RegExp(`(?<![\\p{L}\\p{M}])(?:(?:${latin})(?![\\p{L}\\p{M}])|(?:${indic}))`, "iu");

/** She gave it out: never money in, whatever else the sentence says ("paid the maid's salary"). */
const WENT_OUT = word(
  "paid|pay|paying|spent|spend|bought|buy|gave|given to|kharcha|kharch|bhara|bhare|bhari|diya|diye",
  "दिया|भरा|भरे|भरी|खर्च|दिए(?!.*मुझ)|ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|ಕಟ್ಟಿದೆ|ಕಟ್ಟಿದ್ದೇನೆ|ಖರ್ಚ|கொடுத்தேன்|கட்டினேன்|செலவ|ఇచ్చాను|కట్టాను|ఖర్చ",
);
/** Someone handed it to her. */
const TO_HER = /\b(mujhe|mujhko)\b.*\b(diya|diye|di|mila|mile|mili)\b|\b(diya|diye|di)\b.*\bmujhe\b|\bgave me\b|\bpaid me\b|\bsent me\b|मुझे.*(दिए|दिया|मिल)|मला.*(दिले|मिळ)|ನನಗೆ.*ಕೊಟ್ಟ|எனக்கு.*கொடுத்தா|నాకు.*ఇచ్చా/i;
const CAME = word(
  "received|salary|income|credited|refund|refunded|cashback|bonus|pension|earned|kamaya|kamai|mila|mile|mili|milaa|jama",
  "मिला|मिले|मिली|मिळाल|सैलरी|तनख्वाह|पगार|जमा|ಸಿಕ್ಕ|ಬಂತು|ಬಂದಿದೆ|ಸಂಬಳ|கிடைத்த|வந்தது|சம்பளம்|వచ్చింది|వచ్చాయి|జీతం",
);
/** "got" is money only as "got 500 …" or "got … from": "got tablets for 200" is shopping. */
const GOT = /\bgot\s+(rs\.?\s*|₹\s*)?\d|\bgot\b.*\bfrom\b|\b(came)\b/i;

export function isMoneyIn(text: string): boolean {
  if (TO_HER.test(text)) return true;
  if (WENT_OUT.test(text)) return false;
  return CAME.test(text) || GOT.test(text);
}

const ARRIVING = /(?<![\p{L}\p{M}])(received|receive|got|came|come|credited|mila|mile|mili|milaa|aaya|aayi|jama|from|se|मिला|मिले|मिली|मिळाले|मिळाला|मिळाली|आया|आई|जमा|मुझे|से|ಬಂತು|ಬಂದಿದೆ|ಸಿಕ್ಕಿತು|ಸಿಕ್ಕಿದೆ|ನನಗೆ|கிடைத்தது|வந்தது|எனக்கு|వచ్చింది|వచ్చాయి|నాకు)(?![\p{L}\p{M}])/giu;

/** What the money was ("Salary", "Refund"), in her words; "" when she did not say. */
export const incomeNameFrom = (text: string): string => spendWhatFrom(text.replace(ARRIVING, " "));
