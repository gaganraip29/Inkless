// Money SHE paid out, said in a profile that collects money (Fees & rent): "my son's school fees". It is filed like
// a Personal-expenses entry, under her words, and never pinned on the last person she talked about.
import { spendWhatFrom } from "./categories";
import { purposesOf } from "./purpose";
import { isMoneyIn } from "./moneyIn";
import { mentions } from "./services";
import type { Household } from "./types";

// "I paid …", "Paid college fees", and first-person past verbs in the Indian languages ("they paid" differs).
const HERS = /\bi\b.{0,40}\b(paid|spent)\b|^\s*(paid|spent)\b|(मैंने|maine|मी ).*(दिया|दिए|दिले|भरा|भरी|भरले|भर दी|पे किया|diya|diye|bhara|bhari|pay kiya)|ಕಟ್ಟಿದೆ|ಕಟ್ಟಿದ್ದೇನೆ|ಕಟ್ಟಿದೆನು|ಪೇ ಮಾಡಿದೆ|ಪೇ ಮಾಡಿದ್ದೇನೆ|ಪಾವತಿಸಿದೆ|ಕೊಟ್ಟೆ|ಕೊಟ್ಟಿದ್ದೇನೆ|கட்டினேன்|கட்டிட்டேன்|கொடுத்தேன்|செலுத்தினேன்|பண்ணினேன்|కట్టాను|ఇచ్చాను|చెల్లించాను|చేశాను/iu;
/** "to him / to them": money for a person already being talked about. */
const THEM = /\b(him|her|them|usko|unko|unhe|use)\b|उसे|उसको|उनको|उन्हें|ಅವರಿಗೆ|ಅವನಿಗೆ|ಅವಳಿಗೆ|அவருக்கு|அவனுக்கு|அவளுக்கு|వారికి|అతనికి|ఆమెకు/i;

export const paidByHer = (text: string): boolean => HERS.test(text) && !/\b(got|was|been) paid\b|\bpaid me\b/i.test(text) && !isMoneyIn(text);

/** A "person" whose whole name is a thing ("PG", "School fees") was made from a sentence: it is not somebody. */
const isThing = (name: string): boolean => name.trim().split(/\s+/).every((w) => purposesOf(w).length > 0);

/** Does the sentence name somebody in her diary? */
export const namesPerson = (text: string, households: Household[]): boolean =>
  households.some((h) => !h.id.startsWith("spend-") && [h.display_name, ...h.aliases].some((n) => !isThing(n) && mentions(text, n)));

/**
 * What an outgoing payment was for, when it is hers and not owed to a person: "" = leave it to the usual path.
 * `paidTo` is the person the sentence says it went to ("Ramesh ko"), if any.
 */
export function ownExpense(text: string, households: Household[], paidTo?: string | null): string {
  if (namesPerson(text, households) || THEM.test(text) || (paidTo && !isThing(paidTo))) return "";
  return spendWhatFrom(text);
}
