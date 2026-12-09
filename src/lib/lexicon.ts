// Lexicon: Hindi/Hinglish and Marathi (both scripts), English, Kannada, Tamil and Telugu.
// Words are matched after normalize() so nukta/chandrabindu variants collapse.
import { normalize, tokenSays } from "./normalize";

const n = (words: string[]) => [...new Set(words.map((w) => normalize(w)))];

export const LEX = {
  confirm: n([
    "haan", "han", "ha", "haa", "haaan", "haanji", "haan ji", "ji haan", "ho", "hoy", "hau", "sahi", "sahee", "sahi hai",
    "theek", "thik", "theek hai", "barobar", "barabar", "ok", "okay", "okk", "yes", "yeah", "yep", "accha", "achha", "acha",
    "chalega", "chalel", "done", "save", "pakka", "correct", "right", "thats right", "that is right", "sure", "yup",
    "हाँ", "हां", "हा", "हो", "होय", "हाँ जी", "जी हाँ", "सही", "सही है", "ठीक", "ठीक है", "बरोबर", "बराबर", "ओके", "अच्छा", "चलेगा", "चालेल", "पक्का", "येस",
    "likh", "likho", "likh do", "likh de", "likh dijiye", "likh lo", "likh lijiye", "likh lena", "likh dena", "likh diya",
    "save it", "save karo", "save kar", "save kar do", "save kar lo", "save this", "save that", "note karo", "note kar lo", "note it",
    "write it", "write it down", "go ahead", "confirm", "haan likh do", "haan save karo",
    "लिख", "लिखो", "लिख दो", "लिख दे", "लिख दीजिए", "लिख लो", "लिख लीजिए", "लिख लेना", "लिख देना", "सेव", "सेव इट", "सेव करो", "सेव कर दो", "सेव कर लो", "नोट करो", "नोट कर लो",
    "lihi", "liha", "lihun ghe", "lihun ghya", "लिही", "लिहा", "लिहून घे", "लिहून घ्या", "सेव्ह", "सेव्ह कर", "सेव्ह करा",
    "ಬರಿ", "ಬರೆ", "ಬರ್ಕೊ", "ಬರೆದುಕೊ", "ಬರೆದುಕೊಳ್ಳಿ", "ಸೇವ್", "ಸೇವ್ ಮಾಡು", "ಸೇವ್ ಮಾಡಿ", "எழுதிக்கோ", "எழுதிக்கொள்", "சேவ்", "சேவ் பண்ணு", "சேவ் பண்ணுங்க", "రాసుకో", "రాసుకోండి", "సేవ్ చెయ్", "సేవ్ చేయి", "సేవ్ చేయండి",
    "ಹೌದು", "ಹೂಂ", "ಸರಿ", "ಸರಿ ಇದೆ", "ಸರಿಯಾಗಿದೆ", "ಓಕೆ", "ಆಯ್ತು", "ಬರೆಯಿರಿ", "ಉಳಿಸಿ", "ஆமா", "ஆமாம்", "ஆம்", "ஆமாங்க", "சரி", "சரிதான்", "ஓகே", "எழுது", "எழுதுங்க", "சேமி", "అవును", "ఔను", "అవునండి", "సరే", "సరి", "ఓకే", "రాయి", "రాయండి", "సేవ్",
  ]),
  deny: n([
    "nahi", "nahin", "nahee", "nai", "naa", "na", "no", "nope", "not right", "incorrect", "nako", "naahi", "nahi ji", "galat", "chuk", "chook", "wrong",
    "नहीं", "नही", "ना", "नई", "नको", "नाही", "गलत", "चूक", "नो",
    "ಇಲ್ಲ", "ಅಲ್ಲ", "ತಪ್ಪು", "ಸರಿ ಇಲ್ಲ", "இல்லை", "இல்ல", "இல்லீங்க", "தப்பு", "தவறு", "சரியில்லை", "కాదు", "లేదు", "కాదండి", "తప్పు",
  ]),
  cancel: n(["mat likho", "mat likh", "mat likhna", "nahi likhna", "save mat karo", "dont save", "don t save", "do not save", "don t write", "dont write",
    "मत लिखो", "मत लिख", "मत लिखना", "नहीं लिखना", "सेव मत करो", "नको लिहू", "लिहू नको",
    "cancel", "never mind", "forget it", "rehne do", "chhodo", "chodo", "jaane do", "radd", "राहू दे", "रहने दो", "छोड़ो", "छोडो", "कैंसल", "रद्द",
    "ಬೇಡ", "ರದ್ದು", "ಬಿಡಿ", "ಬಿಟ್ಟುಬಿಡಿ", "ಕ್ಯಾನ್ಸಲ್", "வேண்டாம்", "ரத்து", "விடுங்க", "கேன்சல்", "వద్దు", "రద్దు", "వదిలేయి", "వదిలేయండి", "క్యాన్సిల్",
  ]),
  leave: n([
    "chutti", "chhutti", "chuti", "chhuti", "chutty", "chhutty", "sutti", "suti", "raja", "leave", "absent", "naga", "khada", "day off", "off", "holiday", "didnt go", "did not go", "on leave",
    "nahi gayi", "nahi gai", "nahi gaya", "gayi nahi", "nahi gayee", "geli nahi", "gele nahi", "nahi aayi", "nahi gya",
    "छुट्टी", "छुट्टि", "छुटटी", "छुट्टी", "सुट्टी", "सुट्टि", "सुटी", "रजा", "नागा", "खाडा",
    "नहीं गई", "नही गई", "नहीं गयी", "नहीं गया", "गई नहीं", "गेली नाही", "गेले नाही", "नाही गेली", "नहीं आई",
    "ರಜೆ", "ರಜಾ", "ಲೀವ್", "ಹೋಗಿಲ್ಲ", "ಹೋಗಲಿಲ್ಲ", "ಬಂದಿಲ್ಲ", "லீவு", "லீவ்", "விடுமுறை", "போகலை", "போகவில்லை", "போகல்ல", "సెలవు", "లీవ్", "వెళ్ళలేదు", "వెళ్లలేదు", "పోలేదు",
  ]),
  advanceStrong: n([
    "advance", "advans", "advanse", "adwance", "edvance", "advaans", "borrowed", "loan", "udhaar", "udhar", "udhaari", "uchal", "peshgi", "advance mein",
    "एडवांस", "एडवान्स", "ऐडवांस", "एडवांस", "ॲडव्हान्स", "अॅडव्हान्स", "अडवांस", "एडव्हान्स", "अडव्हान्स", "उधार", "उधारी", "उचल", "पेशगी",
    "ಅಡ್ವಾನ್ಸ್", "ಅಡ್ವಾನ್ಸು", "ಮುಂಗಡ", "ಉದ್ರಿ", "அட்வான்ஸ்", "அட்வான்சு", "அட்வான்ஸா", "முன்பணம்", "கடன்", "అడ్వాన్స్", "అడ్వాన్సు", "అప్పు", "ముందస్తు",
  ]),
  advanceWeak: n([
    "took", "got", "received", "taken", "liya", "lia", "liye", "li", "mila", "mile", "mili", "milaa", "diya", "diye", "diye hain", "ghetle", "ghetla", "ghetli", "milale", "milali", "dile", "dila",
    "लिया", "लिए", "लिये", "ली", "मिला", "मिले", "मिली", "दिया", "दिए", "दिये", "घेतले", "घेतला", "घेतली", "मिळाले", "मिळाला", "मिळाली", "दिले", "दिला",
    "ಕೊಟ್ಟರು", "ಕೊಟ್ರು", "ಕೊಟ್ಟಿದ್ದಾರೆ", "ಕೊಟ್ಟರ", "ತೆಗೆದುಕೊಂಡೆ", "ತಗೊಂಡೆ", "ಸಿಕ್ಕಿತು", "ಸಿಕ್ತು", "ಸಿಕ್ಕಿದೆ", "ಬಂತು", "கொடுத்தாங்க", "கொடுத்தார்", "குடுத்தாங்க", "குடுத்தாங்", "வாங்கினேன்", "வாங்குனேன்", "கிடைத்தது", "கிடைச்சது", "ఇచ్చారు", "ఇచ్చింది", "ఇచ్చాడు", "తీసుకున్నాను", "తీసుకున్నా", "వచ్చింది", "దొరికింది",
  ]),
  extra: n([
    "extra", "ekstra", "xtra", "exstra", "additional", "tip", "jyada", "zyada", "jada", "jaada", "jaast", "jast", "alag se", "alag", "bonus", "inam", "inaam", "baksheesh",
    "एक्स्ट्रा", "एक्सट्रा", "एक्स्ट्र", "इक्स्ट्रा", "ज्यादा", "ज़्यादा", "जादा", "जास्त", "अलग से", "बोनस", "इनाम", "बख्शीश",
    "ಹೆಚ್ಚುವರಿ", "ಎಕ್ಸ್ಟ್ರಾ", "ಜಾಸ್ತಿ", "ಟಿಪ್", "ಬೋನಸ್", "ಇನಾಮು", "கூடுதல்", "எக்ஸ்ட்ரா", "அதிகம்", "டிப்ஸ்", "போனஸ்", "అదనం", "అదనపు", "ఎక్స్ట్రా", "ఎక్కువ", "టిప్", "బోనస్",
  ]),
  work: n([
    "ho gaya", "ho gya", "ho gayi", "ho gai", "ho gaye", "kiya", "kia", "kar diya", "kar liya", "kaam", "kam", "jhala", "jhale", "jhali", "jhal", "zala", "zale",
    "kela", "kele", "kelay", "kelaa", "done", "finished", "completed", "work", "worked", "did", "cleaned", "washed", "cooked", "khatam", "pura", "poora", "gayi thi", "gai thi",
    "हो गया", "हो गई", "हो गयी", "हो गए", "किया", "कर दिया", "कर लिया", "काम", "झाला", "झाले", "झाली", "झालं", "केला", "केले", "केलं", "केली", "खतम", "ख़तम", "पूरा", "गई थी",
    "ಆಯ್ತು", "ಆಯಿತು", "ಮಾಡಿದೆ", "ಮಾಡಿದ್ದೇನೆ", "ಮುಗಿಯಿತು", "ಮುಗೀತು", "ಕೆಲಸ", "முடிஞ்சது", "முடிந்தது", "முடிச்சேன்", "செஞ்சேன்", "செய்தேன்", "ஆச்சு", "வேலை", "అయింది", "అయ్యాయి", "అయిపోయింది", "చేశాను", "చేసాను", "చేశా", "పూర్తయింది", "పని",
  ]),
  total: n([
    "kitna", "kitne", "kitni", "kitana", "kitnaa", "kiti", "hisaab", "hisab", "hishob", "hisob", "total", "baaki", "baki", "kya bana", "pagaar", "pagar", "salary", "tankhwah", "payday", "how much", "owe", "owed", "owes", "due", "balance", "earned",
    "कितना", "कितने", "कितनी", "किती", "हिसाब", "हिशोब", "हिशेब", "टोटल", "बाकी", "पगार", "तनख्वाह", "सैलरी",
    "ಎಷ್ಟು", "ಎಷ್ಟಾಯ್ತು", "ಲೆಕ್ಕ", "ಬಾಕಿ", "ಸಂಬಳ", "ಒಟ್ಟು", "எவ்வளவு", "எவ்ளோ", "கணக்கு", "பாக்கி", "மீதி", "சம்பளம்", "மொத்தம்", "ఎంత", "ఎంతైంది", "లెక్క", "బాకీ", "జీతం", "మొత్తం",
  ]),
  today: n([
    "kahan", "kahaan", "kaha", "kuthe", "kidhar", "where", "where did i work", "what did i do today", "kis ghar", "kaun se ghar", "konsa ghar", "aaj ka kaam", "aaj kya", "recap",
    "कहाँ", "कहां", "कुठे", "किधर", "किस घर", "कौन से घर", "आज का काम", "आज क्या", "कुठे काम",
    "ಎಲ್ಲಿ", "ಯಾವ ಮನೆ", "எங்கே", "எங்க", "எந்த வீடு", "ఎక్కడ", "ఏ ఇల్లు",
  ]),
  addHousehold: n([
    "naya ghar", "nayi ghar", "naya kaam", "nayaa ghar", "naveen ghar", "navin ghar", "new house", "new household", "new home", "new employer", "naya household", "naya ghar jodo",
    "नया घर", "नए घर", "नवीन घर", "नवा घर", "नया काम",
    "ಹೊಸ ಮನೆ", "ಹೊಸ ಮನೆಯವರು", "புது வீடு", "புதிய வீடு", "కొత్త ఇల్లు", "కొత్త ఇంటి",
  ]),
  month: n(["mahina", "mahine", "mahinaa", "maheena", "mahinya", "month", "monthly", "a month", "per month", "महीना", "महीने", "महिना", "महिने", "महिन्याला", "महिन्याचे", "मासिक",
    "ತಿಂಗಳು", "ತಿಂಗಳಿಗೆ", "ತಿಂಗಳ", "மாதம்", "மாசம்", "மாதத்துக்கு", "மாசத்துக்கு", "నెల", "నెలకు", "నెలకి",
  ]),
  prevMonth: n([
    "pichhle mahine", "pichle mahine", "pichhla mahina", "pichla mahina", "last month", "previous month", "gaya mahina", "magil mahina", "magchya mahinyat",
    "पिछले महीने", "पिछला महीना", "मागील महिन्यात", "मागच्या महिन्यात", "मागील महिना", "गेल्या महिन्यात",
    "ಹಿಂದಿನ ತಿಂಗಳು", "ಕಳೆದ ತಿಂಗಳು", "ಹೋದ ತಿಂಗಳು", "போன மாசம்", "போன மாதம்", "கடந்த மாதம்", "పోయిన నెల", "గత నెల", "పోయిన నెలలో",
  ]),
  honorific: n([
    "ji", "jee", "didi", "kaku", "kaki", "madam", "maidam", "mam", "aunty", "aunti", "bhabhi", "sahab", "saheb", "saab", "tai", "sir", "mausi", "bai", "uncle", "seth", "mavshi", "bhaiya",
    "जी", "दीदी", "काकू", "काकी", "मैडम", "मॅडम", "आंटी", "भाभी", "साहब", "साहेब", "ताई", "सर", "मौसी", "बाई", "अंकल", "सेठ", "मावशी", "भैया",
    "ಅವರ", "ಅವರು", "ಅವರಿಗೆ", "ಅವರಿಂದ", "ಮೇಡಂ", "ಅಕ್ಕ", "ಅಮ್ಮ", "ಸಾರ್", "ಆಂಟಿ", "அவர்கள்", "அவங்க", "மேடம்", "அக்கா", "அம்மா", "சார்", "ஆன்ட்டி", "గారు", "గారి", "గారికి", "మేడం", "అక్క", "అమ్మ", "సార్", "ఆంటీ",
  ]),
  // Words that are never a household name (helps the unclear-household guess).
  filler: n([
    "ke", "ka", "ki", "ko", "se", "ne", "me", "mein", "yahan", "yahaan", "yaha", "pe", "par", "ghar", "aur", "bhi", "to", "toh", "hai", "tha", "thi", "hua", "hui",
    "aaj", "aj", "kal", "parson", "parso", "rupaye", "rupay", "rupees", "rs", "₹", "ani", "aani", "la", "cha", "chya", "kade", "madhe", "aahe", "ahe", "mi", "main", "maine", "mujhe", "ho", "gaya",
    "के", "का", "की", "को", "से", "ने", "में", "यहाँ", "यहां", "पे", "पर", "घर", "और", "भी", "तो", "है", "था", "थी", "हुआ", "हुई", "आज", "कल", "परसों", "रुपये", "रुपए", "रुपया", "आणि",
    "ला", "चा", "च्या", "कडे", "मध्ये", "आहे", "मी", "मैं", "मैंने", "मुझे", "हो", "गया", "काल", "परवा", "sahi", "hai", "please",
    "at", "for", "the", "a", "an", "and", "i", "my", "of", "in", "on", "from", "house", "home", "is", "was", "it", "today", "yesterday", "rupees", "ka", "with", "s",
    "ಮನೆ", "ಮನೆಯಲ್ಲಿ", "ಮನೇಲಿ", "ಮನೆಗೆ", "ಇವತ್ತು", "ಇಂದು", "ನಿನ್ನೆ", "ಮತ್ತು", "ನಾನು", "ನನಗೆ", "ರೂಪಾಯಿ", "வீடு", "வீட்டில்", "வீட்டுல", "இன்று", "இன்னைக்கு", "நேத்து", "நேற்று", "மற்றும்", "நான்", "எனக்கு", "ரூபாய்", "ఇల్లు", "ఇంట్లో", "ఇంటి", "ఈరోజు", "నిన్న", "మరియు", "నేను", "నాకు", "రూపాయలు",
  ]),
};

/** Pad with spaces so phrase lookup respects word boundaries. */
export function hasAny(normText: string, words: string[]): boolean {
  const padded = ` ${normText} `;
  if (words.some((w) => padded.includes(` ${w} `))) return true;
  // Kannada / Tamil / Telugu: a word may carry a case ending ("ರಜೆಯಲ್ಲಿ"); phrases match their last word that way
  const tokens = normText.split(" ");
  return words.some((w) => {
    const parts = w.split(" ");
    if (!/[஀-೿]/.test(w)) return false;
    for (let i = 0; i + parts.length <= tokens.length; i++) {
      if (parts.every((p, j) => (j === parts.length - 1 ? tokenSays(tokens[i + j], p) : tokens[i + j] === p))) return true;
    }
    return false;
  });
}

export function firstIndexOfAny(tokens: string[], words: string[]): number {
  const single = words.filter((w) => !w.includes(" "));
  return tokens.findIndex((t) => single.some((w) => tokenSays(t, w)));
}
