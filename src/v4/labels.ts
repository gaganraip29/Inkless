// One name per destination (blueprint §16.1 #7): the bottom bar and the page title read from here, so they never
// use two different words for the same place.
import type { ScreenLang, Worker } from "../lib/types";
import { categoriesOf, categoryOf, PARTY } from "../lib/categories";

type Tr = Record<ScreenLang, string>;

export const TODAY: Tr = { en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" };
export const MONEY: Tr = { en: "Hisaab", hi: "Hisaab", mr: "हिशोब", kn: "ಲೆಕ್ಕ", ta: "கணக்கு", te: "లెక్క" };
export const REPORTS: Tr = { en: "Reports", hi: "Reports", mr: "अहवाल", kn: "ವರದಿ", ta: "அறிக்கை", te: "నివేదిక" };
export const MORE: Tr = { en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" };
/** People in general, when her work has more than one kind (customers and expenses, houses and tenants). */
export const PEOPLE: Tr = { en: "People", hi: "Log", mr: "लोक", kn: "ಜನರು", ta: "நபர்கள்", te: "వ్యక్తులు" };

/** The people tab, named for her work: Houses, Tenants, Customers… or People when she does more than one kind. */
export function peopleLabel(w: Pick<Worker, "categories"> | null | undefined): Tr {
  const kinds = [...new Set(categoriesOf(w).map((c) => categoryOf(c).party))];
  return kinds.length === 1 ? PARTY[kinds[0]].many : PEOPLE;
}
