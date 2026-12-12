// Offline voice: the sentences the app says word for word, so they can be fetched once in Sarvam's natural voice
// (while online) and played from the phone when there is no internet. Sentences with a new amount, date or
// name still use the phone's own voice offline; these fixed ones are most of what she hears in a day.
import { P, type PhraseFn } from "./phrases";
import { answers as R, saved as S, voice as V, type Place } from "./replies";
import { isEmployer, type Household, type ScreenLang } from "./types";

/** What speak() receives for this reply in this language: the same rule as useConversation's say(). */
export function spokenText(fn: PhraseFn, lang: ScreenLang): string {
  if (lang === "en") {
    const ph = fn("hi");
    return ph.speechLang ? ph.speech : ph.en ?? ph.display;
  }
  return fn(lang).speech;
}

const PLACES: Place[] = ["assistant", "records", "people", "overview", "settings"];

/** Every fixed sentence in one language (no duplicates, no empty ones). */
export function fixedSentences(lang: ScreenLang, households: Household[]): string[] {
  const name = households.find((h) => isEmployer(h) && !h.demo)?.display_name ?? "Sharma ji";
  const fns: PhraseFn[] = [
    ...Object.keys(P).map((k) => ((x) => P[k][x]) as PhraseFn),
    S.plain(lang),
    R.whose(lang),
    V.ended(lang), V.paused(lang, true), V.paused(lang, false), V.sideTalk(lang), V.goOn(lang),
    V.unmuted(lang), V.muted(lang), V.stillNotUnderstood(lang), V.offline(lang), V.kept(lang), V.keepAgain(lang), V.language(lang),
    V.help(lang, { draft: true, name }), V.help(lang, { draft: false, name }),
    V.notUnderstood(lang, "money", name), V.notUnderstood(lang, "add", name), V.notUnderstood(lang, "general", name),
    ...PLACES.map((p) => V.opened(p, lang)),
  ];
  const out = fns.map((f) => spokenText(f, lang).trim()).filter(Boolean);
  return [...new Set(out)];
}
