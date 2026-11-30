// Bilingual lexicon (Hindi/Hinglish + Marathi), every keyword in BOTH scripts.
// Words are matched after normalize() so nukta/chandrabindu variants collapse.
import { normalize } from "./normalize";

const n = (words: string[]) => [...new Set(words.map((w) => normalize(w)))];

export const LEX = {
  confirm: n([
    "haan", "han", "ha", "haa", "haaan", "haanji", "haan ji", "ji haan", "ho", "hoy", "hau", "sahi", "sahee", "sahi hai",
    "theek", "thik", "theek hai", "barobar", "barabar", "ok", "okay", "okk", "yes", "yeah", "yep", "accha", "achha", "acha",
    "chalega", "chalel", "done", "save", "pakka", "correct", "right", "thats right", "that is right", "sure", "yup",
    "हाँ", "हां", "हा", "हो", "होय", "हाँ जी", "जी हाँ", "सही", "सही है", "ठीक", "ठीक है", "बरोबर", "बराबर", "ओके", "अच्छा", "चलेगा", "चालेल", "पक्का", "येस",
  ]),
  deny: n([
    "nahi", "nahin", "nahee", "nai", "naa", "na", "no", "nope", "not right", "incorrect", "nako", "naahi", "nahi ji", "galat", "chuk", "chook", "wrong",
    "नहीं", "नही", "ना", "नई", "नको", "नाही", "गलत", "चूक", "नो",
  ]),
  cancel: n(["cancel", "never mind", "forget it", "rehne do", "chhodo", "chodo", "jaane do", "radd", "राहू दे", "रहने दो", "छोड़ो", "छोडो", "कैंसल", "रद्द"]),
  leave: n([
    "chutti", "chhutti", "chuti", "chhuti", "chutty", "chhutty", "sutti", "suti", "raja", "leave", "absent", "naga", "khada", "day off", "off", "holiday", "didnt go", "did not go", "on leave",
    "nahi gayi", "nahi gai", "nahi gaya", "gayi nahi", "nahi gayee", "geli nahi", "gele nahi", "nahi aayi", "nahi gya",
    "छुट्टी", "छुट्टि", "छुटटी", "छुट्टी", "सुट्टी", "सुट्टि", "सुटी", "रजा", "नागा", "खाडा",
    "नहीं गई", "नही गई", "नहीं गयी", "नहीं गया", "गई नहीं", "गेली नाही", "गेले नाही", "नाही गेली", "नहीं आई",
  ]),
  advanceStrong: n([
    "advance", "advans", "advanse", "adwance", "edvance", "advaans", "borrowed", "loan", "udhaar", "udhar", "udhaari", "uchal", "peshgi", "advance mein",
    "एडवांस", "एडवान्स", "ऐडवांस", "एडवांस", "ॲडव्हान्स", "अॅडव्हान्स", "अडवांस", "एडव्हान्स", "अडव्हान्स", "उधार", "उधारी", "उचल", "पेशगी",
  ]),
  advanceWeak: n([
    "took", "got", "received", "taken", "liya", "lia", "liye", "li", "mila", "mile", "mili", "milaa", "diya", "diye", "diye hain", "ghetle", "ghetla", "ghetli", "milale", "milali", "dile", "dila",
    "लिया", "लिए", "लिये", "ली", "मिला", "मिले", "मिली", "दिया", "दिए", "दिये", "घेतले", "घेतला", "घेतली", "मिळाले", "मिळाला", "मिळाली", "दिले", "दिला",
  ]),
  extra: n([
    "extra", "ekstra", "xtra", "exstra", "additional", "tip", "jyada", "zyada", "jada", "jaada", "jaast", "jast", "alag se", "alag", "bonus", "inam", "inaam", "baksheesh",
    "एक्स्ट्रा", "एक्सट्रा", "एक्स्ट्र", "इक्स्ट्रा", "ज्यादा", "ज़्यादा", "जादा", "जास्त", "अलग से", "बोनस", "इनाम", "बख्शीश",
  ]),
  work: n([
    "ho gaya", "ho gya", "ho gayi", "ho gai", "ho gaye", "kiya", "kia", "kar diya", "kar liya", "kaam", "kam", "jhala", "jhale", "jhali", "jhal", "zala", "zale",
    "kela", "kele", "kelay", "kelaa", "done", "finished", "completed", "work", "worked", "did", "cleaned", "washed", "cooked", "khatam", "pura", "poora", "gayi thi", "gai thi",
    "हो गया", "हो गई", "हो गयी", "हो गए", "किया", "कर दिया", "कर लिया", "काम", "झाला", "झाले", "झाली", "झालं", "केला", "केले", "केलं", "केली", "खतम", "ख़तम", "पूरा", "गई थी",
  ]),
  total: n([
    "kitna", "kitne", "kitni", "kitana", "kitnaa", "kiti", "hisaab", "hisab", "hishob", "hisob", "total", "baaki", "baki", "kya bana", "pagaar", "pagar", "salary", "tankhwah", "payday", "how much", "owe", "owed", "owes", "due", "balance", "earned",
    "कितना", "कितने", "कितनी", "किती", "हिसाब", "हिशोब", "हिशेब", "टोटल", "बाकी", "पगार", "तनख्वाह", "सैलरी",
  ]),
  today: n([
    "kahan", "kahaan", "kaha", "kuthe", "kidhar", "where", "where did i work", "what did i do today", "kis ghar", "kaun se ghar", "konsa ghar", "aaj ka kaam", "aaj kya", "recap",
    "कहाँ", "कहां", "कुठे", "किधर", "किस घर", "कौन से घर", "आज का काम", "आज क्या", "कुठे काम",
  ]),
  addHousehold: n([
    "naya ghar", "nayi ghar", "naya kaam", "nayaa ghar", "naveen ghar", "navin ghar", "new house", "new household", "new home", "new employer", "naya household", "naya ghar jodo",
    "नया घर", "नए घर", "नवीन घर", "नवा घर", "नया काम",
  ]),
  month: n(["mahina", "mahine", "mahinaa", "maheena", "mahinya", "month", "monthly", "a month", "per month", "महीना", "महीने", "महिना", "महिने", "महिन्याला", "महिन्याचे", "मासिक"]),
  prevMonth: n([
    "pichhle mahine", "pichle mahine", "pichhla mahina", "pichla mahina", "last month", "previous month", "gaya mahina", "magil mahina", "magchya mahinyat",
    "पिछले महीने", "पिछला महीना", "मागील महिन्यात", "मागच्या महिन्यात", "मागील महिना", "गेल्या महिन्यात",
  ]),
  honorific: n([
    "ji", "jee", "didi", "kaku", "kaki", "madam", "maidam", "mam", "aunty", "aunti", "bhabhi", "sahab", "saheb", "saab", "tai", "sir", "mausi", "bai", "uncle", "seth", "mavshi", "bhaiya",
    "जी", "दीदी", "काकू", "काकी", "मैडम", "मॅडम", "आंटी", "भाभी", "साहब", "साहेब", "ताई", "सर", "मौसी", "बाई", "अंकल", "सेठ", "मावशी", "भैया",
  ]),
  // Words that are never a household name (helps the unclear-household guess).
  filler: n([
    "ke", "ka", "ki", "ko", "se", "ne", "me", "mein", "yahan", "yahaan", "yaha", "pe", "par", "ghar", "aur", "bhi", "to", "toh", "hai", "tha", "thi", "hua", "hui",
    "aaj", "aj", "kal", "parson", "parso", "rupaye", "rupay", "rupees", "rs", "₹", "ani", "aani", "la", "cha", "chya", "kade", "madhe", "aahe", "ahe", "mi", "main", "maine", "mujhe", "ho", "gaya",
    "के", "का", "की", "को", "से", "ने", "में", "यहाँ", "यहां", "पे", "पर", "घर", "और", "भी", "तो", "है", "था", "थी", "हुआ", "हुई", "आज", "कल", "परसों", "रुपये", "रुपए", "रुपया", "आणि",
    "ला", "चा", "च्या", "कडे", "मध्ये", "आहे", "मी", "मैं", "मैंने", "मुझे", "हो", "गया", "काल", "परवा", "sahi", "hai", "please",
    "at", "for", "the", "a", "an", "and", "i", "my", "of", "in", "on", "from", "house", "home", "is", "was", "it", "today", "yesterday", "rupees", "ka", "with", "s",
  ]),
};

/** Pad with spaces so phrase lookup respects word boundaries. */
export function hasAny(normText: string, words: string[]): boolean {
  const padded = ` ${normText} `;
  return words.some((w) => padded.includes(` ${w} `));
}

export function firstIndexOfAny(tokens: string[], words: string[]): number {
  const single = new Set(words.filter((w) => !w.includes(" ")));
  return tokens.findIndex((t) => single.has(t));
}
