// What the assistant says for the credit book (udhaar: customers who owe her) and for the agent's other
// actions. Same rules as replies/index.ts: person and amount first, direction as a verb ("se lene baaki",
// "ne udhaar liya"), digits on screen, words in speech, one short question at the end of a read-back.
// Machine-written for kn/ta/te/mr: needs a native-speaker review like the rest.
import type { PhraseFn } from "../phrases";
import type { ScreenLang } from "../types";
import { nameFor, reply, rs, sumNote, type Who } from "./index";
import { itemsText, type LineItem } from "../items";


type L = ScreenLang;

export const credit = {
  /** "Ramesh ne ₹500 udhaar liya — likh doon?" / "Rushikesh ne 2 bun maska aur 1 chai li, ₹70 udhaar — likh doon?" */
  took(name: string, amount: number, items: LineItem[] | undefined, lang: L, mismatch?: number): PhraseFn {
    if (items?.length) return reply((l, sp) => {
      const a = rs(amount, l, sp), list = itemsText(items, l, sp), note = sumNote(mismatch, l, sp);
      return { en: `${name} took ${list} on credit, ${a}${note} — shall I save it?`, hi: sp ? `${name} ने ${list} लिए, ${a} उधार${note}, लिख दूँ?` : `${name} ne ${list} liye, ${a} udhaar${note} — likh doon?`, mr: `${name} यांनी ${list} उधार घेतले, ${a}${note}, लिहू का?`, kn: `${name} ${list} ಸಾಲ ತೆಗೆದುಕೊಂಡರು, ${a}${note}, ಬರೆಯಲಾ?`, ta: `${name} ${list} கடன் வாங்கினார், ${a}${note}, எழுதட்டுமா?`, te: `${name} ${list} అప్పు తీసుకున్నారు, ${a}${note}, రాయనా?` }[l];
    }, lang);
    return reply((l, sp) => {
      const a = rs(amount, l, sp);
      return { en: `${name} took ${a} on credit — shall I save it?`, hi: sp ? `${name} ने ${a} उधार लिए, लिख दूँ?` : `${name} ne ${a} udhaar liya — likh doon?`, mr: `${name} यांनी ${a} उधार घेतले, लिहू का?`, kn: `${name} ${a} ಸಾಲ ತೆಗೆದುಕೊಂಡರು, ಬರೆಯಲಾ?`, ta: `${name} ${a} கடன் வாங்கினார், எழுதட்டுமா?`, te: `${name} ${a} అప్పు తీసుకున్నారు, రాయనా?` }[l];
    }, lang);
  },
  /** "Ramesh se ₹200 mile — likh doon?" (a customer paying, or paying back) */
  paid(name: string, amount: number, lang: L): PhraseFn {
    return reply((l, sp) => {
      const a = rs(amount, l, sp);
      return { en: `${name} paid you ${a} — shall I save it?`, hi: sp ? `${name} से ${a} मिले, लिख दूँ?` : `${name} se ${a} mile — likh doon?`, mr: `${name} यांच्याकडून ${a} मिळाले, लिहू का?`, kn: `${name} ಅವರಿಂದ ${a} ಸಿಕ್ಕಿತು, ಬರೆಯಲಾ?`, ta: `${name} இடமிருந்து ${a} கிடைத்தது, எழுதட்டுமா?`, te: `${name} నుండి ${a} వచ్చింది, రాయనా?` }[l];
    }, lang);
  },
  /** "Rushikesh ne 2 bun maska aur 1 chai li, ₹70 diye — likh doon?" A sale paid now (in full or in part). */
  sold(name: string, items: LineItem[], price: number, got: number, lang: L, mismatch?: number): PhraseFn {
    return reply((l, sp) => {
      const list = itemsText(items, l, sp), a = rs(price, l, sp), g = rs(got, l, sp), note = sumNote(mismatch, l, sp);
      if (got >= price) return { en: `${name} bought ${list} and paid ${a}${note} — shall I save it?`, hi: sp ? `${name} ने ${list} लिए, ${a} दिए${note}, लिख दूँ?` : `${name} ne ${list} liye, ${a} diye${note} — likh doon?`, mr: `${name} यांनी ${list} घेतले, ${a} दिले${note}, लिहू का?`, kn: `${name} ${list} ಕೊಂಡರು, ${a} ಕೊಟ್ಟರು${note}, ಬರೆಯಲಾ?`, ta: `${name} ${list} வாங்கினார், ${a} கொடுத்தார்${note}, எழுதட்டுமா?`, te: `${name} ${list} కొన్నారు, ${a} ఇచ్చారు${note}, రాయనా?` }[l];
      const left = rs(price - got, l, sp);
      return { en: `${name} bought ${list} for ${a}, paid ${g}, ${left} still to come${note} — shall I save it?`, hi: sp ? `${name} ने ${list} लिए, ${a} के, ${g} दिए, ${left} बाकी${note}, लिख दूँ?` : `${name} ne ${list} liye, ${a} ke, ${g} diye, ${left} baaki${note} — likh doon?`, mr: `${name} यांनी ${list} घेतले, ${a}, ${g} दिले, ${left} बाकी${note}, लिहू का?`, kn: `${name} ${list} ಕೊಂಡರು, ${a}, ${g} ಕೊಟ್ಟರು, ${left} ಬಾಕಿ${note}, ಬರೆಯಲಾ?`, ta: `${name} ${list} வாங்கினார், ${a}, ${g} கொடுத்தார், ${left} பாக்கி${note}, எழுதட்டுமா?`, te: `${name} ${list} కొన్నారు, ${a}, ${g} ఇచ్చారు, ${left} బాకీ${note}, రాయనా?` }[l];
    }, lang);
  },
  /** "Total kitna hua?" — items were named but no total. */
  total(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "What was the total?", hi: sp ? "टोटल कितना हुआ?" : "Total kitna hua?", mr: "एकूण किती झाले?", kn: "ಒಟ್ಟು ಎಷ್ಟಾಯಿತು?", ta: "மொத்தம் எவ்வளவு?", te: "మొత్తం ఎంత అయింది?" }[l]), lang);
  },
  /** "Kisne liya?" */
  who(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Who took it?", hi: sp ? "किसने लिया?" : "Kisne liya?", mr: "कोणी घेतले?", kn: "ಯಾರು ತೆಗೆದುಕೊಂಡರು?", ta: "யார் வாங்கினார்?", te: "ఎవరు తీసుకున్నారు?" }[l]), lang);
  },
  /** "Ramesh ne kitne liye?" */
  howMuch(name: string | null, lang: L): PhraseFn {
    return reply((l, sp) => name
      ? { en: `How much did ${name} take?`, hi: sp ? `${name} ने कितने लिए?` : `${name} ne kitne liye?`, mr: `${name} यांनी किती घेतले?`, kn: `${name} ಎಷ್ಟು ತೆಗೆದುಕೊಂಡರು?`, ta: `${name} எவ்வளவு வாங்கினார்?`, te: `${name} ఎంత తీసుకున్నారు?` }[l]
      : { en: "How much?", hi: sp ? "कितने रुपये?" : "Kitne rupaye?", mr: "किती रुपये?", kn: "ಎಷ್ಟು ರೂಪಾಯಿ?", ta: "எத்தனை ரூபாய்?", te: "ఎన్ని రూపాయలు?" }[l], lang);
  },
  /** After saving: "Likh liya. Ramesh se ab ₹800 lene baaki." */
  saved(name: string, left: number, lang: L): PhraseFn {
    return reply((l, sp) => {
      if (left <= 0) return { en: `Saved. ${name} owes you nothing now.`, hi: sp ? `लिख लिया। ${name} से अब कुछ लेना बाकी नहीं।` : `Likh liya. ${name} se ab kuch lena baaki nahi.`, mr: `लिहून ठेवलं. ${name} यांच्याकडून आता काही घेणे बाकी नाही.`, kn: `ಬರೆದುಕೊಂಡೆ. ${name} ಅವರಿಂದ ಈಗ ಏನೂ ಬರಬೇಕಿಲ್ಲ.`, ta: `எழுதிக்கொண்டேன். ${name} இடமிருந்து இப்போது எதுவும் வர வேண்டியதில்லை.`, te: `రాసుకున్నాను. ${name} నుండి ఇప్పుడు ఏమీ రావాల్సిన పని లేదు.` }[l];
      const a = rs(left, l, sp);
      return { en: `Saved. ${name} now owes you ${a}.`, hi: sp ? `लिख लिया। ${name} से अब ${a} लेने बाकी।` : `Likh liya. ${name} se ab ${a} lene baaki.`, mr: `लिहून ठेवलं. ${name} यांच्याकडून आता ${a} घेणे बाकी.`, kn: `ಬರೆದುಕೊಂಡೆ. ${name} ಅವರಿಂದ ಈಗ ${a} ಬರಬೇಕು.`, ta: `எழுதிக்கொண்டேன். ${name} இடமிருந்து இப்போது ${a} வர வேண்டும்.`, te: `రాసుకున్నాను. ${name} నుండి ఇప్పుడు ${a} రావాలి.` }[l];
    }, lang);
  },
  /** "Ramesh se ₹800 lene baaki — udhaar ₹1,000, wapas ₹200." */
  owes(name: string, given: number, paid: number, lang: L): PhraseFn {
    const left = Math.max(0, given - paid);
    return reply((l, sp) => {
      if (!given && !paid) return { en: `Nothing recorded for ${name} yet.`, hi: sp ? `${name} का अभी कुछ लिखा नहीं है।` : `${name} ka abhi kuch likha nahi hai.`, mr: `${name} यांचे अजून काही लिहिलेले नाही.`, kn: `${name} ಅವರದು ಇನ್ನೂ ಏನೂ ಬರೆದಿಲ್ಲ.`, ta: `${name} பற்றி இன்னும் எதுவும் எழுதவில்லை.`, te: `${name} గురించి ఇంకా ఏమీ రాయలేదు.` }[l];
      const a = rs(left, l, sp), g = rs(given, l, sp), p = rs(paid, l, sp);
      if (!left) return { en: `${name} has paid everything: ${g} taken, ${p} paid.`, hi: sp ? `${name} ने सब चुका दिया। उधार ${g}, वापस ${p}।` : `${name} ne sab chuka diya — udhaar ${g}, wapas ${p}.`, mr: `${name} यांनी सगळे चुकते केले. उधार ${g}, परत ${p}.`, kn: `${name} ಎಲ್ಲಾ ತೀರಿಸಿದ್ದಾರೆ. ಸಾಲ ${g}, ವಾಪಸ್ ${p}.`, ta: `${name} எல்லாம் திருப்பிக் கொடுத்துவிட்டார். கடன் ${g}, திருப்பி ${p}.`, te: `${name} అంతా తీర్చేశారు. అప్పు ${g}, తిరిగి ${p}.` }[l];
      const rest = paid ? { en: ` (took ${g}, paid ${p})`, hi: sp ? `। उधार ${g}, वापस ${p}` : ` — udhaar ${g}, wapas ${p}`, mr: `. उधार ${g}, परत ${p}`, kn: `. ಸಾಲ ${g}, ವಾಪಸ್ ${p}`, ta: `. கடன் ${g}, திருப்பி ${p}`, te: `. అప్పు ${g}, తిరిగి ${p}` }[l] : "";
      return { en: `${name} owes you ${a}${rest}.`, hi: sp ? `${name} से ${a} लेने बाकी${rest}।` : `${name} se ${a} lene baaki${rest}.`, mr: `${name} यांच्याकडून ${a} घेणे बाकी${rest}.`, kn: `${name} ಅವರಿಂದ ${a} ಬರಬೇಕು${rest}.`, ta: `${name} இடமிருந்து ${a} வர வேண்டும்${rest}.`, te: `${name} నుండి ${a} రావాలి${rest}.` }[l];
    }, lang);
  },
  /** "3 logon se ₹2,300 lene baaki: Vijay ₹1,200, Ramesh ₹800, Anil ₹300." */
  list(rows: { name: string; left: number }[], lang: L): PhraseFn {
    const open = rows.filter((r) => r.left > 0);
    const total = open.reduce((a, r) => a + r.left, 0);
    return reply((l, sp) => {
      if (!open.length) return { en: "Nobody owes you anything right now.", hi: sp ? "अभी किसी से कुछ लेना बाकी नहीं।" : "Abhi kisi se kuch lena baaki nahi.", mr: "आत्ता कोणाकडूनही काही घेणे बाकी नाही.", kn: "ಈಗ ಯಾರಿಂದಲೂ ಏನೂ ಬರಬೇಕಿಲ್ಲ.", ta: "இப்போது யாரிடமிருந்தும் எதுவும் வர வேண்டியதில்லை.", te: "ఇప్పుడు ఎవరి నుండీ ఏమీ రావాల్సింది లేదు." }[l];
      const t = rs(total, l, sp), n = open.length;
      const names = open.slice(0, 5).map((r) => `${r.name} ${rs(r.left, l, sp)}`).join(", ") + (open.length > 5 ? (l === "en" ? ", …" : ", …") : "");
      return { en: `${n} ${n === 1 ? "person owes" : "people owe"} you ${t}: ${names}.`, hi: sp ? `${n} लोगों से ${t} लेने बाकी: ${names}।` : `${n} logon se ${t} lene baaki: ${names}.`, mr: `${n} जणांकडून ${t} घेणे बाकी: ${names}.`, kn: `${n} ಜನರಿಂದ ${t} ಬರಬೇಕು: ${names}.`, ta: `${n} பேரிடமிருந்து ${t} வர வேண்டும்: ${names}.`, te: `${n} మంది నుండి ${t} రావాలి: ${names}.` }[l];
    }, lang);
  },
};

export const agentSay = {
  /** "Sharma ji se ₹3,000 tankhwah mili — likh doon?" / "Mehta ji se ₹6,000 kiraya mila — likh doon?" */
  moneyIn(who: Who, amount: number, rent: boolean, lang: L): PhraseFn {
    return reply((l, sp) => {
      const n = nameFor(who, l, sp), a = rs(amount, l, sp);
      return rent
        ? { en: `${n} paid ${a} rent/fee — shall I save it?`, hi: sp ? `${n} से ${a} किराया/फीस मिली, लिख दूँ?` : `${n} se ${a} kiraya/fees mili — likh doon?`, mr: `${n} यांच्याकडून ${a} भाडे/फी मिळाली, लिहू का?`, kn: `${n} ಅವರಿಂದ ${a} ಬಾಡಿಗೆ/ಫೀಸ್ ಸಿಕ್ಕಿತು, ಬರೆಯಲಾ?`, ta: `${n} இடமிருந்து ${a} வாடகை/கட்டணம் கிடைத்தது, எழுதட்டுமா?`, te: `${n} నుండి ${a} అద్దె/ఫీజు వచ్చింది, రాయనా?` }[l]
        : { en: `${n} paid you ${a} salary — shall I save it?`, hi: sp ? `${n} से ${a} तनख्वाह मिली, लिख दूँ?` : `${n} se ${a} tankhwah mili — likh doon?`, mr: `${n} यांच्याकडून ${a} पगार मिळाला, लिहू का?`, kn: `${n} ಅವರಿಂದ ${a} ಸಂಬಳ ಸಿಕ್ಕಿತು, ಬರೆಯಲಾ?`, ta: `${n} இடமிருந்து ${a} சம்பளம் கிடைத்தது, எழுதட்டுமா?`, te: `${n} నుండి ${a} జీతం వచ్చింది, రాయనా?` }[l];
    }, lang);
  },
  /** "Sharma ji ke liye WhatsApp khol rahi hoon." */
  whatsapp(name: string, lang: L): PhraseFn {
    return reply((l, sp) => ({ en: `Opening WhatsApp for ${name}.`, hi: sp ? `${name} के लिए व्हाट्सऐप खोल रही हूँ।` : `${name} ke liye WhatsApp khol rahi hoon.`, mr: `${name} यांच्यासाठी व्हॉट्सॲप उघडते.`, kn: `${name} ಅವರಿಗೆ ವಾಟ್ಸಾಪ್ ತೆರೆಯುತ್ತಿದ್ದೇನೆ.`, ta: `${name} அவர்களுக்கு வாட்ஸ்அப் திறக்கிறேன்.`, te: `${name} గారికి వాట్సాప్ తెరుస్తున్నాను.` }[l]), lang);
  },
  /** "Kiska? Naam boliye." — a name was needed and none was said. */
  whose(lang: L): PhraseFn {
    return reply((l, sp) => ({ en: "Whose? Please say the name.", hi: sp ? "किसका? नाम बोलिए।" : "Kiska? Naam boliye.", mr: "कोणाचे? नाव सांगा.", kn: "ಯಾರದು? ಹೆಸರು ಹೇಳಿ.", ta: "யாருடையது? பெயரைச் சொல்லுங்கள்.", te: "ఎవరిది? పేరు చెప్పండి." }[l]), lang);
  },
};
