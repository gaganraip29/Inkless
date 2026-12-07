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
import { DOMESTIC } from "../../vocab/domestic";

type L = ScreenLang; // "en" | "hi" | "mr"
type Build = (l: L, speech: boolean) => string;

/** Speech clean-up: no dashes (some voices read them), single spaces, a pause before amounts, a full stop. */
export function prosody(s: string, l: L): string {
  let t = s.replace(/\s*[—–]\s*/g, ", ").replace(/\s+/g, " ").replace(/\s+([,.?।!])/g, "$1").replace(/,\s*,/g, ",").replace(/^,\s*/, "").trim();
  if (!/[.?!।]$/.test(t)) t += l === "en" ? "." : "।";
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
  const deva = h.aliases.find(isDevanagari);
  if (!deva) return h.display_name;
  const hon = HONORIFIC.find(([re]) => re.test(h.display_name));
  return hon ? `${deva} ${hon[1][l]}` : deva;
}

/** "₹2,700" on screen; "दो हजार सात सौ रुपये" / "two thousand seven hundred rupees" in speech. */
export function rs(n: number, l: L, speech: boolean): string {
  if (!speech) return `₹${formatINR(n)}`;
  const unit = l === "en" ? "rupees" : "रुपये";
  return `${spokenNumber(n, l)} ${unit}`;
}

/** Period in two words or fewer. "" = all dates. */
export function when(period: string, today: Date, l: L, speech: boolean): string {
  const W = (en: string, hl: string, hd: string, mr: string) => (l === "en" ? en : l === "mr" ? mr : speech ? hd : hl);
  if (!period) return W("so far", "ab tak", "अब तक", "आतापर्यंत");
  if (period.length === 7) {
    if (period === monthKey(today)) return W("this month", "is mahine", "इस महीने", "या महिन्यात");
    if (period === monthKey(new Date(today.getFullYear(), today.getMonth() - 1, 1))) return W("last month", "pichhle mahine", "पिछले महीने", "मागच्या महिन्यात");
    const m = Number(period.slice(5)) - 1;
    return W(`in ${MONTH_NAMES.en[m]}`, `${MONTH_NAMES.en[m]} mein`, `${MONTH_NAMES.hi[m]} में`, `${MONTH_NAMES.mr[m]}मध्ये`);
  }
  return dayWord(period, today, l, speech);
}

/** "today" / "aaj" / "आज" … for a date. */
export function dayWord(date: string, today: Date, l: L, speech: boolean): string {
  const W = (en: string, hl: string, hd: string, mr: string) => (l === "en" ? en : l === "mr" ? mr : speech ? hd : hl);
  if (date === iso(today)) return W("today", "aaj", "आज", "आज");
  if (date === iso(addDays(today, -1))) return W("yesterday", "kal", "कल", "काल");
  const d = fromIso(date);
  const m = d.getMonth();
  return W(`on ${d.getDate()} ${MONTH_NAMES.en[m].slice(0, 3)}`, `${d.getDate()} ${MONTH_NAMES.en[m].slice(0, 3)} ko`, `${d.getDate()} ${MONTH_NAMES.hi[m]} को`, `${d.getDate()} ${MONTH_NAMES.mr[m]}ला`);
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** English: "for this month", "for last month", "for November", "so far". */
const enFor = (w: string) => (w === "so far" ? w : w.startsWith("in ") ? `for ${w.slice(3)}` : w.startsWith("on ") ? w : `for ${w}`);

function tasksFor(ids: string[], l: L, speech: boolean): string {
  return ids
    .map((id) => DOMESTIC.tasks.find((t) => t.id === id))
    .filter(Boolean)
    .map((t) => (l === "en" ? t!.label.en.toLowerCase() : l === "mr" ? t!.label.mr : speech ? t!.label.hi : t!.label.roman))
    .join(", ");
}

// ---------------------------------------------------------------- answers to questions

type Ctx = { who: Who; period: string; today: Date; lang: L };

export const answers = {
  /** "X का कितना हुआ" for an employer: salary still to receive. */
  balance(c: Ctx, b: { recorded: boolean; amount: number; excess: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!b.recorded) return { en: `Nothing is recorded for ${n} ${enFor(w)}.`, hi: sp ? `${w} ${n} का कुछ लिखा नहीं है।` : `${W} ${n} ka kuch likha nahi hai.`, mr: `${w} ${n} यांची काही नोंद नाही.` }[l];
      if (b.excess > 0) return { en: `${n} paid you ${rs(b.excess, l, sp)} more than due ${enFor(w)}.`, hi: sp ? `${w} ${n} से ${rs(b.excess, l, sp)} ज़्यादा मिला।` : `${W} ${n} se ${rs(b.excess, l, sp)} zyada mila.`, mr: `${w} ${n} यांच्याकडून ${rs(b.excess, l, sp)} जास्त मिळाले.` }[l];
      if (b.amount === 0) return { en: `${n} has paid in full ${enFor(w)} — ${rs(0, l, sp)} left.`, hi: sp ? `${w} ${n} से पूरा मिल गया, ${rs(0, l, sp)} बाकी।` : `${W} ${n} se poora mil gaya — ${rs(0, l, sp)} baaki.`, mr: `${w} ${n} यांच्याकडून पूर्ण मिळाले, ${rs(0, l, sp)} बाकी.` }[l];
      return { en: `${n} still owes you ${rs(b.amount, l, sp)} ${enFor(w)}.`, hi: sp ? `${w} ${n} से ${rs(b.amount, l, sp)} मिलना बाकी है।` : `${W} ${n} se ${rs(b.amount, l, sp)} milna baaki hai.`, mr: `${w} ${n} यांच्याकडून ${rs(b.amount, l, sp)} मिळायचे बाकी आहेत.` }[l];
    }, c.lang);
  },

  advanceIn(c: Ctx, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!a.recorded) return { en: `No advance from ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} से कोई एडवांस लिखा नहीं है।` : `${W} ${n} se koi advance likha nahi hai.`, mr: `${w} ${n} यांच्याकडून कोणतीही उचल नोंदलेली नाही.` }[l];
      return { en: `${W}, you got ${rs(a.total, l, sp)} in advances from ${n}.`, hi: sp ? `${w} ${n} से ${rs(a.total, l, sp)} एडवांस मिला।` : `${W} ${n} se ${rs(a.total, l, sp)} advance mila.`, mr: `${w} ${n} यांच्याकडून ${rs(a.total, l, sp)} उचल मिळाली.` }[l];
    }, c.lang);
  },

  salaryIn(c: Ctx, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp), w = when(c.period, c.today, l, sp), W = cap(w);
      if (!a.recorded) return { en: `No salary from ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} से कोई तनख्वाह लिखी नहीं है।` : `${W} ${n} se koi tankhwah likhi nahi hai.`, mr: `${w} ${n} यांच्याकडून कोणताही पगार नोंदलेला नाही.` }[l];
      return { en: `${W}, ${n} paid you ${rs(a.total, l, sp)} in salary.`, hi: sp ? `${w} ${n} से ${rs(a.total, l, sp)} तनख्वाह मिली।` : `${W} ${n} se ${rs(a.total, l, sp)} tankhwah mili.`, mr: `${w} ${n} यांच्याकडून ${rs(a.total, l, sp)} पगार मिळाला.` }[l];
    }, c.lang);
  },

  /** Money still to pay one person. recorded=false = nothing was ever owed (unknown, not ₹0). */
  toPay(c: Ctx, t: { recorded: boolean; left: number }): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(c.who, l, sp);
      if (!t.recorded) return { en: `Nothing is recorded as owed to ${n}.`, hi: sp ? `${n} को देने का कुछ लिखा नहीं है।` : `${n} ko dene ka kuch likha nahi hai.`, mr: `${n} यांना द्यायचे काही नोंदलेले नाही.` }[l];
      if (t.left === 0) return { en: `Nothing left to pay ${n} — ${rs(0, l, sp)}.`, hi: sp ? `${n} को अब ${rs(0, l, sp)} देने हैं, सब चुक गया।` : `${n} ko ab ${rs(0, l, sp)} dena hai — sab chuk gaya.`, mr: `${n} यांना आता ${rs(0, l, sp)} द्यायचे आहेत, सगळे चुकते.` }[l];
      return { en: `${rs(t.left, l, sp)} left to pay ${n}.`, hi: sp ? `${n} को ${rs(t.left, l, sp)} देना बाकी है।` : `${n} ko ${rs(t.left, l, sp)} dena baaki hai.`, mr: `${n} यांना ${rs(t.left, l, sp)} द्यायचे बाकी आहेत.` }[l];
    }, c.lang);
  },

  /** Money still to pay everyone; names at most three people so the sentence stays short. */
  toPayAll(lang: L, t: { recorded: boolean; left: number; per: { who: Who; left: number }[] }): PhraseFn {
    return reply((l, sp) => {
      if (!t.recorded) return { en: "Nothing is recorded as money you still owe.", hi: sp ? "देने का कोई बकाया लिखा नहीं है।" : "Dene ka koi bakaya likha nahi hai.", mr: "द्यायची कोणतीही बाकी नोंदलेली नाही." }[l];
      if (t.left === 0) return { en: `You owe nothing now — ${rs(0, l, sp)}.`, hi: sp ? `अभी कुछ देना बाकी नहीं, ${rs(0, l, sp)}।` : `Abhi kuch dena baaki nahi — ${rs(0, l, sp)}.`, mr: `आता काही द्यायचे बाकी नाही, ${rs(0, l, sp)}.` }[l];
      const top = t.per.slice(0, 3).map((p) => `${nameFor(p.who, l, sp)} ${rs(p.left, l, sp)}`).join(", ");
      const more = t.per.length > 3 ? { en: " and others", hi: sp ? " और बाकी" : " aur baaki", mr: " आणि इतर" }[l] : "";
      return { en: `You still owe ${rs(t.left, l, sp)} in all: ${top}${more}.`, hi: sp ? `कुल ${rs(t.left, l, sp)} देना बाकी है: ${top}${more}।` : `Kul ${rs(t.left, l, sp)} dena baaki hai: ${top}${more}.`, mr: `एकूण ${rs(t.left, l, sp)} द्यायचे बाकी आहेत: ${top}${more}.` }[l];
    }, lang);
  },

  paidOut(c: Ctx & { anyone?: boolean }, a: { recorded: boolean; total: number }): PhraseFn {
    return reply((l, sp) => {
      const w = when(c.period, c.today, l, sp), W = cap(w);
      if (c.anyone) {
        if (!a.recorded) return { en: `No payment is recorded ${enFor(w)}.`, hi: sp ? `${w} कोई भुगतान लिखा नहीं है।` : `${W} koi bhugtaan likha nahi hai.`, mr: `${w} कोणताही भरणा नोंदलेला नाही.` }[l];
        return { en: `${W}, you paid ${rs(a.total, l, sp)} in all.`, hi: sp ? `${w} कुल ${rs(a.total, l, sp)} दिए।` : `${W} kul ${rs(a.total, l, sp)} diye.`, mr: `${w} एकूण ${rs(a.total, l, sp)} दिले.` }[l];
      }
      const n = nameFor(c.who, l, sp);
      if (!a.recorded) return { en: `No payment to ${n} is recorded ${enFor(w)}.`, hi: sp ? `${w} ${n} को कोई भुगतान लिखा नहीं है।` : `${W} ${n} ko koi bhugtaan likha nahi hai.`, mr: `${w} ${n} यांना कोणताही भरणा नोंदलेला नाही.` }[l];
      return { en: `${W}, you paid ${n} ${rs(a.total, l, sp)}.`, hi: sp ? `${w} ${n} को ${rs(a.total, l, sp)} दिए।` : `${W} ${n} ko ${rs(a.total, l, sp)} diye.`, mr: `${w} ${n} यांना ${rs(a.total, l, sp)} दिले.` }[l];
    }, c.lang);
  },

  notSaved(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `${name} is not in your diary yet.`, hi: sp ? `${name} आपकी डायरी में नहीं हैं।` : `${name} aapki diary mein nahi hain.`, mr: `${name} तुमच्या वहीत नाहीत.` }[l]), lang);
  },

  whose(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Whose account? Say the name.", hi: sp ? "किसका हिसाब? नाम बोलिए।" : "Kiska hisaab? Naam boliye.", mr: "कोणाचा हिशोब? नाव सांगा." }[l]), lang);
  },

  whichOne(names: (l: L, sp: boolean) => string[], lang: L): PhraseFn {
    return reply((l, sp) => {
      const ns = names(l, sp);
      const list = `${ns.slice(0, -1).join(", ")} ${{ en: "or", hi: sp ? "या" : "ya", mr: "की" }[l]} ${ns[ns.length - 1]}`;
      return { en: `Which one — ${list}?`, hi: sp ? `कौन से, ${list}?` : `Kaun se — ${list}?`, mr: `कोणते, ${list}?` }[l];
    }, lang);
  },

  /** The one-line note when a draft is on screen during a question. */
  draftNote(amount: number): Record<L, string> {
    return { en: `Your ₹${formatINR(amount)} draft is not saved yet and is not counted.`, hi: `₹${formatINR(amount)} wali entry abhi save nahi hui, use nahi gina.`, mr: `₹${formatINR(amount)} ची नोंद अजून जतन नाही, म्हणून धरली नाही.` };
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
    const ask = { en: "shall I save it?", hi: sp ? "लिख दूँ?" : "likh doon?", mr: "लिहू का?" }[l];
    const tasks = tasksFor(d.tasks, l, sp);
    const amt = d.amount != null ? rs(d.amount, l, sp) : "";
    switch (d.type) {
      case "advance":
        // "jhaadu-bartan ho gaya, paanch sau advance mila" = work + an incoming advance, both read back.
        if (tasks) return { en: `${cap(tasks)} at ${n} ${day}; they gave you an advance of ${amt} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${tasks} हुआ, और ${amt} एडवांस मिला, ${ask}` : `${D} ${n} ke yahan ${tasks} hua, aur ${amt} advance mila — ${ask}`, mr: `${day} ${n} यांच्याकडे ${tasks} झालं, आणि ${amt} उचल मिळाली, ${ask}` }[l];
        return { en: `${n} gave you an advance of ${amt} ${day} — ${ask}`, hi: sp ? `${day} ${n} से ${amt} एडवांस मिला, ${ask}` : `${D} ${n} se ${amt} advance mila — ${ask}`, mr: `${day} ${n} यांच्याकडून ${amt} उचल मिळाली, ${ask}` }[l];
      case "extra":
        return { en: `${amt} extra for ${tasks || "extra work"} at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${tasks ? `${tasks}, ` : ""}${amt} एक्स्ट्रा, ${ask}` : `${D} ${n} ke yahan ${tasks ? `${tasks}, ` : ""}${amt} extra — ${ask}`, mr: `${day} ${n} यांच्याकडे ${tasks ? `${tasks}, ` : ""}${amt} जादा काम, ${ask}` }[l];
      case "leave":
        return { en: `Leave at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ छुट्टी, ${ask}` : `${D} ${n} ke yahan chutti — ${ask}`, mr: `${day} ${n} यांच्याकडे सुट्टी, ${ask}` }[l];
      default: {
        const what = tasks || { en: "work", hi: sp ? "काम" : "kaam", mr: "काम" }[l];
        return { en: `${cap(what)} done at ${n} ${day} — ${ask}`, hi: sp ? `${day} ${n} के यहाँ ${what} हो गया, ${ask}` : `${D} ${n} ke yahan ${what} ho gaya — ${ask}`, mr: `${day} ${n} यांच्याकडे ${what} झालं, ${ask}` }[l];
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
    const ask = { en: "shall I save it?", hi: sp ? "लिख दूँ?" : "likh doon?", mr: "लिहू का?" }[l];
    const adv = d.label === "advance" ? { en: " advance", hi: sp ? " एडवांस" : " advance", mr: " उचल" }[l] : "";
    const fresh = d.isNew ? { en: " (new name)", hi: sp ? ", नया नाम" : " (naya naam)", mr: ", नवीन नाव" }[l] : "";
    if (d.kind === "obligation") {
      return { en: `You owe ${n} ${amt}${adv}, not paid yet${fresh} — ${ask}`, hi: sp ? `${n} को ${amt}${adv} देना है, अभी दिया नहीं${fresh}, ${ask}` : `${n} ko ${amt}${adv} dena hai, abhi diya nahi${fresh} — ${ask}`, mr: `${n} यांना ${amt}${adv} द्यायचे आहेत, अजून दिले नाहीत${fresh}, ${ask}` }[l];
    }
    const left = leftAfter == null ? "" : leftAfter === 0
      ? { en: "; that settles it", hi: sp ? ", सब चुक जाएगा" : ", sab chuk jayega", mr: ", सगळे चुकते होईल" }[l]
      : { en: `; ${rs(leftAfter, l, sp)} will be left`, hi: sp ? `, ${rs(leftAfter, l, sp)} बाकी रहेंगे` : `, ${rs(leftAfter, l, sp)} baaki rahenge`, mr: `, ${rs(leftAfter, l, sp)} बाकी राहतील` }[l];
    return { en: `You paid ${n} ${amt}${adv} ${day}${left}${fresh} — ${ask}`, hi: sp ? `${day} ${n} को ${amt}${adv} दिए${left}${fresh}, ${ask}` : `${D} ${n} ko ${amt}${adv} diye${left}${fresh} — ${ask}`, mr: `${day} ${n} यांना ${amt}${adv} दिले${left}${fresh}, ${ask}` }[l];
  }, lang);
}

/** "Mehta House, ₹4,000 mahina — jod doon?" */
export function householdReadBack(name: string, pay: number | null, lang: L): PhraseFn {
  return reply((l, sp) => {
    const ask = { en: "shall I add it?", hi: sp ? "जोड़ दूँ?" : "jod doon?", mr: "जोडू का?" }[l];
    if (!pay) return { en: `${name}, salary to add later — ${ask}`, hi: sp ? `${name}, तनख्वाह बाद में, ${ask}` : `${name}, tankhwah baad mein — ${ask}`, mr: `${name}, पगार नंतर, ${ask}` }[l];
    return { en: `${name}, ${rs(pay, l, sp)} a month — ${ask}`, hi: sp ? `${name}, ${rs(pay, l, sp)} महीना, ${ask}` : `${name}, ${rs(pay, l, sp)} mahina — ${ask}`, mr: `${name}, महिना ${rs(pay, l, sp)}, ${ask}` }[l];
  }, lang);
}

/** "Sharma ji se is mahine ki baaki ₹2,700 tankhwah mili — likh doon?" */
export function salaryReadBack(who: Who, amount: number, lang: L): PhraseFn {
  return reply((l, sp) => {
    const n = nameFor(who, l, sp), a = rs(amount, l, sp);
    return { en: `${n} paid this month's remaining ${a} salary — shall I save it?`, hi: sp ? `${n} से इस महीने की बाकी ${a} तनख्वाह मिली, लिख दूँ?` : `${n} se is mahine ki baaki ${a} tankhwah mili — likh doon?`, mr: `${n} यांच्याकडून या महिन्याचा बाकी ${a} पगार मिळाला, लिहू का?` }[l];
  }, lang);
}

// ---------------------------------------------------------------- after saving

export const saved = {
  plain(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Saved.", hi: sp ? "लिख लिया।" : "Likh liya.", mr: "लिहून ठेवलं." }[l]), lang);
  },
  /** "Likh liya. Is mahine ab tak ₹800 advance." */
  advance(monthTotal: number, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `Saved. ${rs(monthTotal, l, sp)} in advances this month.`, hi: sp ? `लिख लिया। इस महीने अब तक ${rs(monthTotal, l, sp)} एडवांस।` : `Likh liya. Is mahine ab tak ${rs(monthTotal, l, sp)} advance.`, mr: `लिहून ठेवलं. या महिन्यात आतापर्यंत ${rs(monthTotal, l, sp)} उचल.` }[l]), lang);
  },
  /** After money to pay / a payment: what is now left to pay that person. */
  ledger(who: Who, left: number, lang: L): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(who, l, sp);
      if (left === 0) return { en: `Saved. Nothing left to pay ${n}.`, hi: sp ? `लिख लिया। ${n} का सब चुक गया।` : `Likh liya. ${n} ka sab chuk gaya.`, mr: `लिहून ठेवलं. ${n} यांचे सगळे चुकते.` }[l];
      return { en: `Saved. ${rs(left, l, sp)} left to pay ${n}.`, hi: sp ? `लिख लिया। ${n} को अब ${rs(left, l, sp)} देना बाकी।` : `Likh liya. ${n} ko ab ${rs(left, l, sp)} dena baaki.`, mr: `लिहून ठेवलं. ${n} यांना आता ${rs(left, l, sp)} द्यायचे बाकी.` }[l];
    }, lang);
  },
  household(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `${name} added.`, hi: sp ? `${name} जुड़ गया।` : `${name} jud gaya.`, mr: `${name} जोडले.` }[l]), lang);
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
    if (!rows.length) return { en: "There is nothing more recorded.", hi: sp ? "इससे ज़्यादा कुछ लिखा नहीं है।" : "Isse zyada kuch likha nahi hai.", mr: "यापेक्षा जास्त काही नोंदलेले नाही." }[l];
    const label = (r: DetailRow) => (l === "hi" && !sp ? r.hl ?? r.label.en : r.label[l]);
    const shown = rows.slice(0, 5).map((r) => `${label(r).replace(/^[−+=]\s*/, "")} ${rs(r.amount, l, sp)}`);
    const more = rows.length > 5 ? { en: `, and ${rows.length - 5} more`, hi: sp ? `, और ${rows.length - 5}` : `, aur ${rows.length - 5}`, mr: `, आणि आणखी ${rows.length - 5}` }[l] : "";
    return `${shown.join(", ")}${more}${l === "hi" && sp ? "।" : "."}`;
  }, lang);
}

/** Words that ask for the detail behind the last answer. */
export const DETAIL_WORDS = /^\s*(aur batao|aur bataiye|aur bolo|detail|details|sab batao|poora batao|pura batao|vistaar se|tell me more|more detail|more details|break ?down|और बताओ|और बताइए|पूरा बताओ|विस्तार से|आणखी सांगा|सविस्तर सांगा|तपशील)(?=\s|$|[?.!।,])/i;

// ---------------------------------------------------------------- voice control (plan.md Phase 3)

export type Place = "assistant" | "records" | "people" | "overview" | "settings";

export const voice = {
  /** Spoken after a voice navigation, so she knows where she is without looking. */
  opened(place: Place, lang: L, partyName?: string): PhraseFn {
    return reply((l, sp) => {
      if (partyName) return { en: `Opened ${partyName}.`, hi: sp ? `${partyName} का पेज खोल दिया।` : `${partyName} ka page khol diya.`, mr: `${partyName} यांचे पान उघडले.` }[l];
      const t: Record<Place, Record<L, [string, string]>> = {
        assistant: { en: ["Back to the assistant.", ""], hi: ["Wapas aa gaye.", "वापस आ गए।"], mr: ["परत आलो.", ""] },
        records: { en: ["Opened your records.", ""], hi: ["Records khol diye.", "रिकॉर्ड खोल दिए।"], mr: ["नोंदी उघडल्या.", ""] },
        people: { en: ["Opened people and jobs.", ""], hi: ["Log aur kaam khol diye.", "लोग और काम खोल दिए।"], mr: ["लोक आणि कामे उघडली.", ""] },
        overview: { en: ["Opened the overview.", ""], hi: ["Saransh khol diya.", "सारांश खोल दिया।"], mr: ["आढावा उघडला.", ""] },
        settings: { en: ["Opened settings.", ""], hi: ["Settings khol di.", "सेटिंग्स खोल दी।"], mr: ["सेटिंग्ज उघडल्या.", ""] },
      };
      const [screen, speech] = t[place][l];
      return sp && speech ? speech : screen;
    }, lang);
  },
  /** "madad": three things she can say right now. */
  help(lang: L, opts: { draft: boolean; name: string }): PhraseFn {
    return reply((l, sp) => {
      const n = opts.name;
      if (opts.draft) return { en: "Say 'yes' to save, 'no, three hundred' to change it, or 'cancel'.", hi: sp ? "सेव के लिए 'हाँ', बदलने के लिए 'नहीं, तीन सौ', हटाने के लिए 'छोड़ो' बोलिए।" : "Save ke liye 'haan', badalne ke liye 'nahi, teen sau', hatane ke liye 'chhodo' boliye.", mr: "जतन करायला 'हो', बदलायला 'नाही, तीनशे', काढायला 'रद्द' सांगा." }[l];
      return { en: `Try: '${n} gave me 500 advance', 'how much does ${n} owe me', or 'show records'.`, hi: sp ? `ऐसे बोलिए: '${n} से पाँच सौ एडवांस मिला', '${n} का कितना हुआ', या 'रिकॉर्ड दिखाओ'।` : `Aise boliye: '${n} se ₹500 advance mila', '${n} ka kitna hua', ya 'records dikhao'.`, mr: `असं सांगा: '${n} कडून पाचशे उचल मिळाली', '${n} चा हिशोब किती झाला', किंवा 'नोंदी दाखवा'.` }[l];
    }, lang);
  },
  ended(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Okay, I'll stop listening.", hi: sp ? "ठीक है, अब नहीं सुनूँगी।" : "Theek hai, ab nahi sunungi.", mr: "ठीक आहे, आता ऐकणं थांबवते." }[l]), lang);
  },
  /** "ruko" / "ek minute": someone needs her. Nothing is lost; the draft stays on screen. */
  paused(lang: L, draft: boolean): PhraseFn {
    return reply((l, sp) => (draft
      ? { en: "Okay, I'll wait. Your entry is still on screen; tap the mic when you're ready.", hi: sp ? "ठीक है, रुकती हूँ। आपकी एंट्री स्क्रीन पर है, तैयार हों तो माइक दबाइए।" : "Theek hai, rukti hoon. Aapki entry screen par hai — taiyaar hon to mic dabaiye.", mr: "ठीक आहे, थांबते. तुमची नोंद स्क्रीनवर आहे, तयार झाल्यावर माइक दाबा." }
      : { en: "Okay, I'll wait. Tap the mic when you're ready.", hi: sp ? "ठीक है, रुकती हूँ। तैयार हों तो माइक दबाइए।" : "Theek hai, rukti hoon. Taiyaar hon to mic dabaiye.", mr: "ठीक आहे, थांबते. तयार झाल्यावर माइक दाबा." })[l], lang);
  },
  /** Her answer to "likh doon?" came mixed with other talk: ask for just yes or no. */
  sideTalk(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "I heard other talk too. If the entry is right, just say yes.", hi: sp ? "बीच में किसी और की बात भी आ गई। एंट्री सही है तो सिर्फ़ हाँ बोलिए।" : "Beech mein kisi aur ki baat bhi aa gayi. Entry sahi hai to sirf haan boliye.", mr: "मध्ये दुसऱ्याचं बोलणंही आलं. नोंद बरोबर असेल तर फक्त हो सांगा." }[l]), lang);
  },
  goOn(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Go ahead.", hi: sp ? "बोलिए।" : "Boliye.", mr: "बोला." }[l]), lang);
  },
  unmuted(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Voice is on.", hi: sp ? "आवाज़ चालू है।" : "Awaaz chalu hai.", mr: "आवाज चालू आहे." }[l]), lang);
  },
  muted(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Voice off. Say 'voice on' to hear me again.", hi: sp ? "आवाज़ बंद। फिर सुनने के लिए 'आवाज़ चालू' बोलिए।" : "Awaaz band. Phir sunne ke liye 'awaaz chalu' boliye.", mr: "आवाज बंद. पुन्हा ऐकायला 'आवाज चालू' सांगा." }[l]), lang);
  },
  /** Confirms the new spoken language, spoken in that language; every screen names the target language. */
  language(target: L): PhraseFn {
    const latin = { en: "English", hi: "Hindi", mr: "Marathi" }[target];
    const deva = { en: "अंग्रेज़ी", hi: "हिंदी", mr: "मराठी" }[target];
    const mrIn = { en: "इंग्रजीत", hi: "हिंदीत", mr: "मराठीत" }[target];
    return reply((l, sp) => ({
      en: `Okay, I'll speak ${latin} now.`,
      hi: sp ? `ठीक है, अब ${deva} में बोलूँगी।` : `Theek hai, ab ${latin} mein bolungi.`,
      mr: `ठीक आहे, आता ${mrIn} बोलते.`,
    }[l]), target);
  },
  /** Not understood the first time: one example relevant to what she seemed to be doing. */
  notUnderstood(lang: L, topic: "money" | "add" | "general", name: string): PhraseFn {
    return reply((l, sp) => {
      const ex = {
        money: { en: `'${name} gave me 500 advance'`, hi: sp ? `'${name} से पाँच सौ एडवांस मिला'` : `'${name} se ₹500 advance mila'`, mr: `'${name} कडून पाचशे उचल मिळाली'` },
        add: { en: "'Add Mehta House, four thousand a month'", hi: sp ? "'नया घर, मेहता हाउस, चार हज़ार महीना'" : "'Naya ghar, Mehta House, chaar hazaar mahina'", mr: "'नवीन घर, मेहता हाऊस, चार हजार महिना'" },
        general: { en: `'how much does ${name} owe me'`, hi: sp ? `'${name} का कितना हुआ'` : `'${name} ka kitna hua'`, mr: `'${name} चा हिशोब किती झाला'` },
      }[topic][l];
      return { en: `I didn't catch that. Try ${ex}.`, hi: sp ? `समझ नहीं आया। ऐसे बोलिए: ${ex}।` : `Samajh nahi aaya. Aise boliye: ${ex}.`, mr: `समजलं नाही. असं सांगा: ${ex}.` }[l];
    }, lang);
  },
  /** Not understood twice in a row: never a dead end. */
  stillNotUnderstood(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Still didn't catch that. Say it again, or say 'help'.", hi: sp ? "अभी भी समझ नहीं आया। फिर से बोलिए, या 'मदद' बोलिए।" : "Abhi bhi samajh nahi aaya. Phir se boliye, ya 'madad' boliye.", mr: "अजूनही समजलं नाही. पुन्हा सांगा, किंवा 'मदत' म्हणा." }[l]), lang);
  },
  /** Recognition needs the network: said aloud (the voice itself may work offline), the draft is kept. */
  offline(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "No internet right now. Use the buttons, or speak again later.", hi: sp ? "अभी इंटरनेट नहीं है। बटन से लिखिए, या बाद में बोलिए।" : "Abhi internet nahi hai. Button se likhiye, ya baad mein boliye.", mr: "आत्ता इंटरनेट नाही. बटणं वापरा, किंवा नंतर बोला." }[l]), lang);
  },
};
