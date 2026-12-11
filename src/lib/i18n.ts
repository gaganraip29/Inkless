// On-screen labels. Three independent language settings exist in the app:
//   screen language   (this file): English, Hinglish (Hindi in Latin script, as workers type on WhatsApp) or Marathi
//   spoken language   (Worker.language): what she speaks and what the voice replies in (hi / mr)
//   employer language (Household.employer_language): the WhatsApp summary
// Changing one never changes the others.
// A fourth, screen-only layer: Bengali, Gujarati, Punjabi, Malayalam and Odia (extraLang.ts). Picking one sets
// the screen language to English underneath, and every label below is looked up in that language's dictionary first.
import type { Lang, ScreenLang, UiChoice } from "./types";
import { baseOf, isUiChoice } from "./langs";
import { extraText, getExtra, isExtraLang, loadExtra, setExtra } from "./extraLang";

const KEY = "mera-hisaab-ui";

/** Reads the cached screen language. Old installs stored "en" or "native" (= the spoken language). */
function readCached(): UiChoice | "native" | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "native" || isUiChoice(v) ? v : null;
  } catch {
    return null;
  }
}

let ui: ScreenLang = (() => {
  const v = readCached();
  return v && v !== "native" ? baseOf(v) : "en";
})();

/** Before the first paint: a screen-only language picked earlier needs its dictionary loaded. */
export async function initUi(): Promise<void> {
  const v = readCached();
  if (isExtraLang(v)) {
    try { await loadExtra(v); setExtra(v); } catch { setExtra(null); }
  }
}

/** Settles the screen language once the worker record is known (keeps what older installs showed). */
export function resolveScreenLang(saved: ScreenLang | undefined, spoken: Lang): ScreenLang {
  if (saved) return saved;
  const v = readCached();
  if (v === "native") return spoken;
  return v ? baseOf(v) : "en"; // v1 default was English
}

export function getUi(): ScreenLang {
  return ui;
}

/** What the language picker shows as chosen: a screen-only language when one is active. */
export function getUiChoice(): UiChoice {
  return getExtra() ?? ui;
}

export function setUi(v: ScreenLang) {
  ui = v;
  setExtra(null);
  remember(v);
}

/** Any picker choice. A screen-only language loads its dictionary first (so nothing shows half-translated). */
export async function setUiChoice(c: UiChoice): Promise<void> {
  if (isExtraLang(c)) {
    await loadExtra(c);
    ui = "en";
    setExtra(c);
    remember(c);
  } else setUi(c);
}

function remember(c: UiChoice) {
  try { localStorage.setItem(KEY, c); } catch { /* private mode */ }
  if (typeof document !== "undefined") document.documentElement.lang = c;
}

export const SCREEN_LANG_LABEL: Record<ScreenLang, string> = { en: "English", hi: "Hinglish", mr: "मराठी", kn: "ಕನ್ನಡ", ta: "தமிழ்", te: "తెలుగు" };
/** Longer names for pickers: "Hinglish" alone does not say it is Hindi written in English letters. */
export const SCREEN_LANG_LONG: Record<ScreenLang, string> = { en: "English", hi: "Hinglish (Hindi in English letters)", mr: "मराठी (Marathi)", kn: "ಕನ್ನಡ (Kannada)", ta: "தமிழ் (Tamil)", te: "తెలుగు (Telugu)" };

/** "Screen ki bhasha · Language": the switch stays findable for someone who cannot read the current language. */
export function screenLangLabel(): string {
  const x = extraText(S.screenLang.en);
  if (x) return `${x} · Language`;
  return ui === "en" ? "Screen language" : `${S.screenLang[ui]} · Language`;
}

export const SPOKEN_LANG_LABEL: Record<Lang, string> = { hi: "हिंदी / Hinglish", mr: "मराठी", kn: "ಕನ್ನಡ", ta: "தமிழ்", te: "తెలుగు" };

type Tr = Record<ScreenLang, string>;
const S = {
  appName: { en: "Mera Hisaab", hi: "Mera Hisaab", mr: "माझा हिशोब", kn: "ನನ್ನ ಲೆಕ್ಕ", ta: "என் கணக்கு", te: "నా లెక్క" },
  tagline: { en: "Speak, and your record writes itself", hi: "Bolo, hisaab likh jayega", mr: "बोला, हिशोब लिहिला जाईल", kn: "ಮಾತಾಡಿ, ನಿಮ್ಮ ಲೆಕ್ಕ ತಾನೇ ಬರೆಯುತ್ತದೆ", ta: "பேசுங்கள், உங்கள் கணக்கு தானாக எழுதப்படும்", te: "మాట్లాడండి, మీ లెక్క దానంతట అదే రాయబడుతుంది" },
  privacy: { en: "🔒 Entries are saved on your phone", hi: "🔒 Entries aapke phone par save hoti hain", mr: "🔒 नोंदी तुमच्या फोनवर जतन होतात", kn: "🔒 ನಮೂದುಗಳು ನಿಮ್ಮ ಫೋನಿನಲ್ಲೇ ಉಳಿಯುತ್ತವೆ", ta: "🔒 பதிவுகள் உங்கள் போனிலேயே சேமிக்கப்படும்", te: "🔒 నమోదులు మీ ఫోన్‌లోనే సేవ్ అవుతాయి" },
  back: { en: "← Back", hi: "← Wapas", mr: "← मागे", kn: "← ಹಿಂದೆ", ta: "← பின்", te: "← వెనుకకు" },
  settings: { en: "Settings", hi: "Settings", mr: "सेटिंग्ज", kn: "ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "அமைப்புகள்", te: "సెట్టింగ్‌లు" },
  mute: { en: "Mute voice", hi: "Awaaz band", mr: "आवाज बंद", kn: "ಧ್ವನಿ ಆಫ್ ಮಾಡಿ", ta: "குரலை அணை", te: "గొంతు ఆపు" },
  unmute: { en: "Turn voice on", hi: "Awaaz chalu", mr: "आवाज चालू", kn: "ಧ್ವನಿ ಆನ್ ಮಾಡಿ", ta: "குரலை இயக்கு", te: "గొంతు ఆన్ చేయి" },
  muted: { en: "Muted", hi: "Awaaz band", mr: "आवाज बंद", kn: "ಧ್ವನಿ ಆಫ್", ta: "குரல் அணைந்தது", te: "గొంతు ఆఫ్" },
  screenLang: { en: "Screen language", hi: "Screen ki bhasha", mr: "स्क्रीनची भाषा", kn: "ಪರದೆಯ ಭಾಷೆ", ta: "திரை மொழி", te: "స్క్రీన్ భాష" },
  spokenLang: { en: "You speak in", hi: "Bolne ki bhasha", mr: "बोलण्याची भाषा", kn: "ನೀವು ಮಾತಾಡುವ ಭಾಷೆ", ta: "நீங்கள் பேசும் மொழி", te: "మీరు మాట్లాడే భాష" },

  // ---- speak button
  tapToSpeak: { en: "Speak", hi: "Boliye", mr: "बोला", kn: "ಮಾತಾಡಿ", ta: "பேசுங்கள்", te: "మాట్లాడండి" },
  tapToSpeakHint: { en: "Tap, then say the house and what happened", hi: "Dabaiye, phir ghar aur kaam boliye", mr: "दाबा, मग घर आणि काम सांगा", kn: "ಒತ್ತಿ, ನಂತರ ಮನೆ ಮತ್ತು ಏನಾಯ್ತು ಎಂದು ಹೇಳಿ", ta: "தொடுங்கள், பிறகு வீட்டையும் நடந்ததையும் சொல்லுங்கள்", te: "నొక్కండి, తర్వాత ఇల్లు, ఏమైందో చెప్పండి" },
  listening: { en: "Listening… tap to stop", hi: "Sun rahi hoon… rokne ke liye dabaiye", mr: "ऐकते आहे… थांबवण्यासाठी दाबा", kn: "ಕೇಳುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ", ta: "கேட்கிறது… நிறுத்தத் தொடுங்கள்", te: "వింటోంది… ఆపడానికి నొక్కండి" },
  thinking: { en: "Understanding…", hi: "Samajh rahi hoon…", mr: "समजून घेते…", kn: "ಅರ್ಥ ಮಾಡಿಕೊಳ್ಳುತ್ತಿದೆ…", ta: "புரிந்துகொள்கிறது…", te: "అర్థం చేసుకుంటోంది…" },
  speaking: { en: "Speaking… tap to stop", hi: "Bol rahi hoon… rokne ke liye dabaiye", mr: "बोलते आहे… थांबवण्यासाठी दाबा", kn: "ಮಾತಾಡುತ್ತಿದೆ… ನಿಲ್ಲಿಸಲು ಒತ್ತಿ", ta: "பேசுகிறது… நிறுத்தத் தொடுங்கள்", te: "మాట్లాడుతోంది… ఆపడానికి నొక్కండి" },
  typeInstead: { en: "⌨️ Type instead", hi: "⌨️ Likh kar", mr: "⌨️ टाइप करा", kn: "⌨️ ಟೈಪ್ ಮಾಡಿ", ta: "⌨️ டைப் செய்யுங்கள்", te: "⌨️ టైప్ చేయండి" },
  typePlaceholder: { en: "e.g. Sharma ji, jhaadu-bartan ho gaya", hi: "jaise: Sharma ji, jhaadu-bartan ho gaya", mr: "जसं: शर्मा जी, झाडू-भांडी झाली", kn: "ಉದಾ. ಶರ್ಮಾ ಮನೆ, ಕಸ ಪಾತ್ರೆ ಆಯ್ತು", ta: "எ.கா. சர்மா வீட்டில் பெருக்கல் பாத்திரம் முடிந்தது", te: "ఉదా. శర్మ ఇంట్లో ఊడ్చడం గిన్నెలు అయ్యాయి" },
  send: { en: "Send", hi: "Bhejo", mr: "पाठवा", kn: "ಕಳುಹಿಸಿ", ta: "அனுப்பு", te: "పంపు" },
  trySaying: { en: "Try saying (or tap one to run it):", hi: "Aise boliye (dabakar bhi chala sakte hain):", mr: "असं बोला (दाबूनही चालवू शकता):", kn: "ಹೀಗೆ ಹೇಳಿ ನೋಡಿ (ಅಥವಾ ಒಂದನ್ನು ಒತ್ತಿ):", ta: "இப்படிச் சொல்லிப் பாருங்கள் (அல்லது ஒன்றைத் தொடுங்கள்):", te: "ఇలా చెప్పి చూడండి (లేదా ఒకదాన్ని నొక్కండి):" },
  conversation: { en: "Conversation", hi: "Baatcheet", mr: "संवाद", kn: "ಸಂಭಾಷಣೆ", ta: "உரையாடல்", te: "సంభాషణ" },

  // ---- households & money actions
  households: { en: "My households", hi: "Mere ghar", mr: "माझी घरं", kn: "ನನ್ನ ಮನೆಗಳು", ta: "என் வீடுகள்", te: "నా ఇళ్ళు" },
  thisMonth: { en: "This month", hi: "Is mahine", mr: "या महिन्यात", kn: "ಈ ತಿಂಗಳು", ta: "இந்த மாதம்", te: "ఈ నెల" },
  due: { en: "Due", hi: "Banta hai", mr: "देय", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" },
  received: { en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" },
  balance: { en: "Balance", hi: "Baaki", mr: "बाकी", kn: "ಬಾಕಿ", ta: "நிலுவை", te: "బాకీ" },
  stillToGet: { en: "Still to get", hi: "Abhi milna baaki", mr: "अजून मिळायचे", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" },
  paidExtra: { en: "Received more than due", hi: "Banta se zyada mila", mr: "देयपेक्षा जास्त मिळाले", kn: "ಬರಬೇಕಾದ್ದಕ್ಕಿಂತ ಹೆಚ್ಚು ಸಿಕ್ಕಿದೆ", ta: "வர வேண்டியதைவிட அதிகம் கிடைத்தது", te: "రావాల్సిన దానికంటే ఎక్కువ వచ్చింది" },
  fullyPaid: { en: "Fully paid", hi: "Poora mil gaya", mr: "पूर्ण मिळाले", kn: "ಪೂರ್ತಿ ಸಿಕ್ಕಿದೆ", ta: "முழுதும் கிடைத்தது", te: "పూర్తిగా వచ్చింది" },
  worked: { en: "Worked", hi: "Kaam kiya", mr: "काम केलं", kn: "ಕೆಲಸ ಮಾಡಿದ್ದು", ta: "வேலை செய்தது", te: "పని చేసింది" },
  leave: { en: "Leave", hi: "Chutti", mr: "सुट्टी", kn: "ರಜೆ", ta: "லீவு", te: "సెలవు" },
  advance: { en: "Advance", hi: "Advance", mr: "उचल", kn: "ಅಡ್ವಾನ್ಸ್", ta: "அட்வான்ஸ்", te: "అడ్వాన్స్" },
  extra: { en: "Extra", hi: "Extra", mr: "एक्स्ट्रा", kn: "ಹೆಚ್ಚುವರಿ", ta: "கூடுதல்", te: "అదనం" },
  days: { en: "days", hi: "din", mr: "दिवस", kn: "ದಿನ", ta: "நாட்கள்", te: "రోజులు" },
  amountFor: { en: "Amount (₹)", hi: "Kitne rupaye (₹)", mr: "किती रुपये (₹)", kn: "ಮೊತ್ತ (₹)", ta: "தொகை (₹)", te: "మొత్తం (₹)" },
  next: { en: "Next", hi: "Aage", mr: "पुढे", kn: "ಮುಂದೆ", ta: "அடுத்து", te: "తర్వాత" },
  cancel: { en: "Cancel", hi: "Chhodo", mr: "रद्द", kn: "ರದ್ದು ಮಾಡಿ", ta: "ரத்து செய்", te: "రద్దు చేయి" },
  demo: { en: "DEMO", hi: "DEMO", mr: "डेमो", kn: "ಡೆಮೊ", ta: "டெமோ", te: "డెమో" },
  demoNote: { en: "Sample data, not counted with your real households.", hi: "Sample data — asli gharon ke hisaab mein nahi juda.", mr: "नमुना माहिती — खऱ्या घरांच्या हिशोबात धरलेली नाही.", kn: "ಮಾದರಿ ಮಾಹಿತಿ, ನಿಮ್ಮ ನಿಜವಾದ ಮನೆಗಳ ಜೊತೆ ಎಣಿಸುವುದಿಲ್ಲ.", ta: "மாதிரித் தகவல், உங்கள் உண்மையான வீடுகளுடன் கணக்கில் வராது.", te: "నమూనా సమాచారం, మీ అసలు ఇళ్ళతో లెక్కించబడదు." },
  removeDemo: { en: "Remove demo", hi: "Demo hatao", mr: "डेमो काढा", kn: "ಡೆಮೊ ತೆಗೆದುಹಾಕಿ", ta: "டெமோவை நீக்கு", te: "డెమో తీసివేయి" },
  tryDemo: { en: "Try a demo", hi: "Demo dekho", mr: "डेमो पाहा", kn: "ಡೆಮೊ ನೋಡಿ", ta: "டெமோ பாருங்கள்", te: "డెమో చూడండి" },
  firstTitle: { en: "Add the first house you work at", hi: "Pehla ghar jodiye jahan aap kaam karti hain", mr: "तुम्ही काम करता ते पहिलं घर जोडा", kn: "ನೀವು ಕೆಲಸ ಮಾಡುವ ಮೊದಲ ಮನೆ ಸೇರಿಸಿ", ta: "நீங்கள் வேலை செய்யும் முதல் வீட்டைச் சேருங்கள்", te: "మీరు పని చేసే మొదటి ఇల్లు చేర్చండి" },
  firstSay: { en: "Tap Speak and say: “Naya ghar, Mehta ji, chaar hazaar mahina”", hi: "Boliye dabakar kahiye: “Naya ghar, Mehta ji, chaar hazaar mahina”", mr: "बोला दाबून सांगा: “नवीन घर, मेहता जी, चार हजार महिना”", kn: "ಮಾತಾಡಿ ಒತ್ತಿ ಹೀಗೆ ಹೇಳಿ: “ಹೊಸ ಮನೆ, ಮೆಹ್ತಾ, ತಿಂಗಳಿಗೆ ನಾಲ್ಕು ಸಾವಿರ”", ta: "பேசுங்கள் தொட்டு இப்படிச் சொல்லுங்கள்: “புது வீடு, மேத்தா, மாதம் நாலாயிரம்”", te: "మాట్లాడండి నొక్కి ఇలా చెప్పండి: “కొత్త ఇల్లు, మెహతా, నెలకు నాలుగు వేలు”" },
  orByHand: { en: "Or add it by hand:", hi: "Ya haath se likhiye:", mr: "किंवा हाताने लिहा:", kn: "ಅಥವಾ ಕೈಯಿಂದ ಸೇರಿಸಿ:", ta: "அல்லது கையால் சேருங்கள்:", te: "లేదా చేతితో చేర్చండి:" },
  houseName: { en: "Name (e.g. Mehta ji)", hi: "Naam (jaise Mehta ji)", mr: "नाव (जसं मेहता जी)", kn: "ಹೆಸರು (ಉದಾ. ಮೆಹ್ತಾ)", ta: "பெயர் (எ.கா. மேத்தா)", te: "పేరు (ఉదా. మెహతా)" },
  monthlyPay: { en: "Monthly pay (₹)", hi: "Mahine ki tankhwah (₹)", mr: "महिन्याचा पगार (₹)", kn: "ತಿಂಗಳ ಸಂಬಳ (₹)", ta: "மாதச் சம்பளம் (₹)", te: "నెల జీతం (₹)" },
  addHouse: { en: "＋ Add house", hi: "＋ Ghar jodo", mr: "＋ घर जोडा", kn: "＋ ಮನೆ ಸೇರಿಸಿ", ta: "＋ வீட்டைச் சேர்", te: "＋ ఇల్లు చేర్చు" },
  unconfirmed: { en: "Not confirmed yet (not counted)", hi: "Abhi pakki nahi (hisaab mein nahi)", mr: "अजून पक्की नाही (हिशोबात नाही)", kn: "ಇನ್ನೂ ಖಚಿತಪಡಿಸಿಲ್ಲ (ಎಣಿಸಿಲ್ಲ)", ta: "இன்னும் உறுதி செய்யவில்லை (கணக்கில் இல்லை)", te: "ఇంకా నిర్ధారించలేదు (లెక్కలో లేదు)" },
  confirm: { en: "✓ Confirm", hi: "✓ Pakka", mr: "✓ पक्कं", kn: "✓ ಖಚಿತಪಡಿಸಿ", ta: "✓ உறுதி செய்", te: "✓ నిర్ధారించు" },

  // ---- confirmation card
  checkEntry: { en: "Check before saving", hi: "Save karne se pehle dekhiye", mr: "जतन करण्याआधी तपासा", kn: "ಉಳಿಸುವ ಮೊದಲು ನೋಡಿ", ta: "சேமிக்கும் முன் பாருங்கள்", te: "సేవ్ చేసే ముందు చూడండి" },
  confirmSave: { en: "✓ Confirm", hi: "✓ Haan, sahi", mr: "✓ हो, बरोबर", kn: "✓ ಖಚಿತಪಡಿಸಿ", ta: "✓ உறுதி செய்", te: "✓ నిర్ధారించు" },
  correct: { en: "✏️ Correct", hi: "✏️ Badlo", mr: "✏️ बदला", kn: "✏️ ಸರಿಪಡಿಸಿ", ta: "✏️ திருத்து", te: "✏️ సరిచేయి" },
  hearAgain: { en: "🔊 Hear again", hi: "🔊 Phir suno", mr: "🔊 पुन्हा ऐका", kn: "🔊 ಮತ್ತೆ ಕೇಳಿ", ta: "🔊 மீண்டும் கேள்", te: "🔊 మళ్ళీ విను" },
  saving: { en: "Saving…", hi: "Save ho raha hai…", mr: "जतन होत आहे…", kn: "ಉಳಿಸುತ್ತಿದೆ…", ta: "சேமிக்கிறது…", te: "సేవ్ అవుతోంది…" },
  savedOk: { en: "Saved", hi: "Save ho gaya", mr: "जतन झालं", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది" },
  saveFailed: { en: "Could not save. Your entry is still here — tap Confirm to try again.", hi: "Save nahi hua. Entry yahin hai — dobara ✓ dabaiye.", mr: "जतन झालं नाही. नोंद इथेच आहे — पुन्हा ✓ दाबा.", kn: "ಉಳಿಸಲು ಆಗಲಿಲ್ಲ. ನಿಮ್ಮ ನಮೂದು ಇಲ್ಲೇ ಇದೆ — ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಲು ಖಚಿತಪಡಿಸಿ ಒತ್ತಿ.", ta: "சேமிக்க முடியவில்லை. உங்கள் பதிவு இங்கேயே உள்ளது — மீண்டும் முயல உறுதி செய் தொடுங்கள்.", te: "సేవ్ కాలేదు. మీ నమోదు ఇక్కడే ఉంది — మళ్ళీ ప్రయత్నించడానికి నిర్ధారించు నొక్కండి." },
  whatYouSaid: { en: "What you said", hi: "Aapne kya bola", mr: "तुम्ही काय बोललात", kn: "ನೀವು ಹೇಳಿದ್ದು", ta: "நீங்கள் சொன்னது", te: "మీరు చెప్పింది" },
  today: { en: "Today", hi: "Aaj", mr: "आज", kn: "ಇವತ್ತು", ta: "இன்று", te: "ఈరోజు" },
  yesterday: { en: "Yesterday", hi: "Kal", mr: "काल", kn: "ನಿನ್ನೆ", ta: "நேற்று", te: "నిన్న" },
  done: { en: "Done", hi: "Ho gaya", mr: "झालं", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" },
  house: { en: "House", hi: "Ghar", mr: "घर", kn: "ಮನೆ", ta: "வீடு", te: "ఇల్లు" },
  date: { en: "Date", hi: "Tareekh", mr: "तारीख", kn: "ದಿನಾಂಕ", ta: "தேதி", te: "తేదీ" },
  type: { en: "What", hi: "Kya", mr: "काय", kn: "ಏನು", ta: "என்ன", te: "ఏమిటి" },
  chooseHouse: { en: "Choose the house", hi: "Ghar chuniye", mr: "घर निवडा", kn: "ಮನೆ ಆರಿಸಿ", ta: "வீட்டைத் தேர்ந்தெடுங்கள்", te: "ఇల్లు ఎంచుకోండి" },
  missingAmount: { en: "Enter the amount", hi: "Rakam likhiye", mr: "रक्कम लिहा", kn: "ಮೊತ್ತ ಬರೆಯಿರಿ", ta: "தொகையை உள்ளிடுங்கள்", te: "మొత్తం రాయండి" },
  sayCorrection: { en: "🎤 Say the correction", hi: "🎤 Bolkar badlo", mr: "🎤 बोलून बदला", kn: "🎤 ತಿದ್ದುಪಡಿ ಹೇಳಿ", ta: "🎤 திருத்தத்தைச் சொல்லுங்கள்", te: "🎤 సవరణ చెప్పండి" },

  // ---- voice status (always in words, not only colour or sound)
  voicePlaying: { en: "🔊 Reading it out…", hi: "🔊 Padh kar suna rahi hoon…", mr: "🔊 वाचून दाखवते आहे…", kn: "🔊 ಓದಿ ಹೇಳುತ್ತಿದೆ…", ta: "🔊 படித்துச் சொல்கிறது…", te: "🔊 చదివి వినిపిస్తోంది…" },
  voiceFailed: { en: "⚠️ The voice did not play. Check the entry on screen and tap Confirm or Correct.", hi: "⚠️ Awaaz nahi chali. Screen par entry dekhiye aur ✓ ya ✏️ dabaiye.", mr: "⚠️ आवाज वाजला नाही. स्क्रीनवर नोंद पाहा आणि ✓ किंवा ✏️ दाबा.", kn: "⚠️ ಧ್ವನಿ ಬರಲಿಲ್ಲ. ಪರದೆಯ ಮೇಲಿನ ನಮೂದು ನೋಡಿ ಖಚಿತಪಡಿಸಿ ಅಥವಾ ಸರಿಪಡಿಸಿ ಒತ್ತಿ.", ta: "⚠️ குரல் ஒலிக்கவில்லை. திரையில் உள்ள பதிவைப் பார்த்து உறுதி செய் அல்லது திருத்து தொடுங்கள்.", te: "⚠️ గొంతు వినిపించలేదు. స్క్రీన్ మీద నమోదు చూసి నిర్ధారించు లేదా సరిచేయి నొక్కండి." },
  voiceNoVoice: { en: "⚠️ This phone has no voice for your language. Check the entry on screen. (Settings → Test voice has tips.)", hi: "⚠️ Is phone mein aapki bhasha ki awaaz nahi hai. Screen par entry dekhiye.", mr: "⚠️ या फोनमध्ये तुमच्या भाषेचा आवाज नाही. स्क्रीनवर नोंद पाहा.", kn: "⚠️ ಈ ಫೋನಿನಲ್ಲಿ ನಿಮ್ಮ ಭಾಷೆಯ ಧ್ವನಿ ಇಲ್ಲ. ಪರದೆಯ ಮೇಲಿನ ನಮೂದು ನೋಡಿ. (ಸೆಟ್ಟಿಂಗ್‌ಗಳು → ಧ್ವನಿ ಪರೀಕ್ಷೆಯಲ್ಲಿ ಸಲಹೆಗಳಿವೆ.)", ta: "⚠️ இந்த போனில் உங்கள் மொழிக் குரல் இல்லை. திரையில் உள்ள பதிவைப் பாருங்கள். (அமைப்புகள் → குரல் சோதனையில் குறிப்புகள் உள்ளன.)", te: "⚠️ ఈ ఫోన్‌లో మీ భాష గొంతు లేదు. స్క్రీన్ మీద నమోదు చూడండి. (సెట్టింగ్‌లు → గొంతు పరీక్షలో సూచనలు ఉన్నాయి.)" },
  voiceBlocked: { en: "⚠️ The phone blocked the voice. Tap 🔊 Hear again, or check the entry on screen.", hi: "⚠️ Phone ne awaaz rok di. 🔊 Phir suno dabaiye, ya screen par dekhiye.", mr: "⚠️ फोनने आवाज थांबवला. 🔊 पुन्हा ऐका दाबा, किंवा स्क्रीनवर पाहा.", kn: "⚠️ ಫೋನ್ ಧ್ವನಿಯನ್ನು ತಡೆಯಿತು. 🔊 ಮತ್ತೆ ಕೇಳಿ ಒತ್ತಿ, ಅಥವಾ ಪರದೆಯ ಮೇಲಿನ ನಮೂದು ನೋಡಿ.", ta: "⚠️ போன் குரலைத் தடுத்தது. 🔊 மீண்டும் கேள் தொடுங்கள், அல்லது திரையில் உள்ள பதிவைப் பாருங்கள்.", te: "⚠️ ఫోన్ గొంతును ఆపేసింది. 🔊 మళ్ళీ విను నొక్కండి, లేదా స్క్రీన్ మీద నమోదు చూడండి." },
  voiceMuted: { en: "🔇 Voice is off. Check the entry on screen.", hi: "🔇 Awaaz band hai. Screen par entry dekhiye.", mr: "🔇 आवाज बंद आहे. स्क्रीनवर नोंद पाहा.", kn: "🔇 ಧ್ವನಿ ಆಫ್ ಆಗಿದೆ. ಪರದೆಯ ಮೇಲಿನ ನಮೂದು ನೋಡಿ.", ta: "🔇 குரல் அணைக்கப்பட்டுள்ளது. திரையில் உள்ள பதிவைப் பாருங்கள்.", te: "🔇 గొంతు ఆఫ్‌లో ఉంది. స్క్రీన్ మీద నమోదు చూడండి." },
  voiceUnsure: { en: "The phone started the voice but did not say it finished.", hi: "Awaaz shuru hui, khatam hone ki khabar nahi aayi.", mr: "आवाज सुरू झाला, संपल्याची खबर आली नाही.", kn: "ಫೋನ್ ಧ್ವನಿ ಶುರು ಮಾಡಿತು ಆದರೆ ಮುಗಿಯಿತು ಎಂದು ಹೇಳಲಿಲ್ಲ.", ta: "போன் குரலைத் தொடங்கியது, ஆனால் முடிந்தது என்று சொல்லவில்லை.", te: "ఫోన్ గొంతు మొదలుపెట్టింది కానీ అయిపోయిందని చెప్పలేదు." },
  voiceStopped: { en: "Voice stopped.", hi: "Awaaz rok di.", mr: "आवाज थांबवला.", kn: "ಧ್ವನಿ ನಿಂತಿತು.", ta: "குரல் நின்றது.", te: "గొంతు ఆగింది." },

  // ---- microphone problems
  micDenied: { en: "🎤 The microphone is blocked. Allow the microphone for this app (or browser), or type instead.", hi: "🎤 Mic band hai. Is app (ya browser) ko mic ki anumati dijiye, ya likh kar bataiye.", mr: "🎤 माइक बंद आहे. या ॲपला (किंवा ब्राउझरला) माइकची परवानगी द्या, किंवा लिहून सांगा.", kn: "🎤 ಮೈಕ್ರೊಫೋನ್ ತಡೆಯಲಾಗಿದೆ. ಈ ಆ್ಯಪ್ (ಅಥವಾ ಬ್ರೌಸರ್) ಗೆ ಮೈಕ್ ಅನುಮತಿ ಕೊಡಿ, ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.", ta: "🎤 மைக் தடுக்கப்பட்டுள்ளது. இந்த ஆப்புக்கு (அல்லது பிரவுசருக்கு) மைக் அனுமதி கொடுங்கள், அல்லது டைப் செய்யுங்கள்.", te: "🎤 మైక్ ఆపబడింది. ఈ యాప్ (లేదా బ్రౌజర్) కి మైక్ అనుమతి ఇవ్వండి, లేదా టైప్ చేయండి." },
  micNetwork: { en: "📶 Speaking needs internet right now. Use the house buttons below — anything you entered is kept.", hi: "📶 Bolne ke liye abhi internet chahiye. Neeche ghar ke button use kijiye — jo likha hai woh bacha hai.", mr: "📶 बोलण्यासाठी आत्ता इंटरनेट लागतं. खालची घराची बटणं वापरा — लिहिलेलं जपलं आहे.", kn: "📶 ಈಗ ಮಾತಾಡಲು ಇಂಟರ್ನೆಟ್ ಬೇಕು. ಕೆಳಗಿನ ಮನೆ ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ — ನೀವು ಬರೆದದ್ದು ಉಳಿಯುತ್ತದೆ.", ta: "📶 இப்போது பேச இணையம் தேவை. கீழே உள்ள வீட்டுப் பட்டன்களைப் பயன்படுத்துங்கள் — நீங்கள் உள்ளிட்டது இருக்கும்.", te: "📶 ఇప్పుడు మాట్లాడడానికి ఇంటర్నెట్ కావాలి. కింద ఇంటి బటన్లు వాడండి — మీరు రాసింది ఉంటుంది." },
  micNone: { en: "🎤 Voice input is not available in this browser. Use the buttons or type.", hi: "🎤 Is browser mein bolkar likhna nahi chalta. Button ya type use kijiye.", mr: "🎤 या ब्राउझरमध्ये बोलून लिहिता येत नाही. बटणं किंवा टाइप वापरा.", kn: "🎤 ಈ ಬ್ರೌಸರ್‌ನಲ್ಲಿ ಧ್ವನಿ ನಮೂದು ಇಲ್ಲ. ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.", ta: "🎤 இந்த பிரவுசரில் குரல் உள்ளீடு இல்லை. பட்டன்களைப் பயன்படுத்துங்கள் அல்லது டைப் செய்யுங்கள்.", te: "🎤 ఈ బ్రౌజర్‌లో మాట ద్వారా నమోదు లేదు. బటన్లు వాడండి లేదా టైప్ చేయండి." },
  micNoDevice: { en: "🎤 No microphone found. Use the buttons or type.", hi: "🎤 Mic nahi mila. Button ya type use kijiye.", mr: "🎤 माइक सापडला नाही. बटणं किंवा टाइप वापरा.", kn: "🎤 ಮೈಕ್ರೊಫೋನ್ ಸಿಗಲಿಲ್ಲ. ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ ಅಥವಾ ಟೈಪ್ ಮಾಡಿ.", ta: "🎤 மைக் கிடைக்கவில்லை. பட்டன்களைப் பயன்படுத்துங்கள் அல்லது டைப் செய்யுங்கள்.", te: "🎤 మైక్ దొరకలేదు. బటన్లు వాడండి లేదా టైప్ చేయండి." },
  micOfflinePack: { en: "🎤 To listen without internet, this phone needs its offline speech pack for your language. Tap Download (free, once), or turn on the internet.", hi: "🎤 Bina internet sunne ke liye phone mein aapki bhasha ka offline speech pack chahiye. Download dabaiye (muft, ek baar), ya internet chalu kijiye.", mr: "🎤 इंटरनेटशिवाय ऐकण्यासाठी फोनमध्ये तुमच्या भाषेचा ऑफलाइन स्पीच पॅक हवा. डाउनलोड दाबा (मोफत, एकदाच), किंवा इंटरनेट चालू करा.", kn: "🎤 ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಕೇಳಲು, ಈ ಫೋನಿಗೆ ನಿಮ್ಮ ಭಾಷೆಯ ಆಫ್‌ಲೈನ್ ಸ್ಪೀಚ್ ಪ್ಯಾಕ್ ಬೇಕು. ಡೌನ್‌ಲೋಡ್ ಒತ್ತಿ (ಉಚಿತ, ಒಮ್ಮೆ ಮಾತ್ರ), ಅಥವಾ ಇಂಟರ್ನೆಟ್ ಆನ್ ಮಾಡಿ.", ta: "🎤 இணையம் இல்லாமல் கேட்க, இந்த போனுக்கு உங்கள் மொழியின் ஆஃப்லைன் பேச்சு பேக் தேவை. பதிவிறக்கு அழுத்துங்கள் (இலவசம், ஒருமுறை), அல்லது இணையத்தை இயக்குங்கள்.", te: "🎤 ఇంటర్నెట్ లేకుండా వినడానికి, ఈ ఫోన్‌కి మీ భాష ఆఫ్‌లైన్ స్పీచ్ ప్యాక్ కావాలి. డౌన్‌లోడ్ నొక్కండి (ఉచితం, ఒక్కసారే), లేదా ఇంటర్నెట్ ఆన్ చేయండి." },
  getSpeechPack: { en: "Download", hi: "Download", mr: "डाउनलोड", kn: "ಡೌನ್‌ಲೋಡ್", ta: "பதிவிறக்கு", te: "డౌన్‌లోడ్" },
  cloudLimit: { en: "📶 Today's online voice limit is used up. The phone's own listening is used until midnight — speak again.", hi: "📶 Aaj ki online aawaz ki seema poori ho gayi. Raat 12 baje tak phone ki apni sunne waali aawaz chalegi — phir se boliye.", mr: "📶 आजची ऑनलाइन आवाजाची मर्यादा संपली. मध्यरात्रीपर्यंत फोनचं स्वतःचं ऐकणं वापरलं जाईल — पुन्हा बोला.", kn: "📶 ಇಂದಿನ ಆನ್‌ಲೈನ್ ಧ್ವನಿ ಮಿತಿ ಮುಗಿದಿದೆ. ಮಧ್ಯರಾತ್ರಿವರೆಗೆ ಫೋನಿನ ಸ್ವಂತ ಕೇಳುವಿಕೆ ಬಳಸಲಾಗುತ್ತದೆ — ಮತ್ತೆ ಮಾತಾಡಿ.", ta: "📶 இன்றைய ஆன்லைன் குரல் வரம்பு முடிந்தது. நள்ளிரவு வரை போனின் சொந்தக் கேட்பு பயன்படும் — மீண்டும் பேசுங்கள்.", te: "📶 ఈరోజు ఆన్‌లైన్ గొంతు పరిమితి అయిపోయింది. అర్ధరాత్రి వరకు ఫోన్ సొంత వినికిడి వాడబడుతుంది — మళ్ళీ మాట్లాడండి." },
  cloudSlow: { en: "📶 The voice service is slow. Try again, or use the buttons.", hi: "📶 Awaaz service dheemi hai. Phir koshish kijiye, ya button use kijiye.", mr: "📶 आवाज सेवा हळू आहे. पुन्हा प्रयत्न करा, किंवा बटणं वापरा.", kn: "📶 ಧ್ವನಿ ಸೇವೆ ನಿಧಾನವಾಗಿದೆ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ, ಅಥವಾ ಬಟನ್‌ಗಳನ್ನು ಬಳಸಿ.", ta: "📶 குரல் சேவை மெதுவாக உள்ளது. மீண்டும் முயலுங்கள், அல்லது பட்டன்களைப் பயன்படுத்துங்கள்.", te: "📶 గొంతు సేవ నెమ్మదిగా ఉంది. మళ్ళీ ప్రయత్నించండి, లేదా బటన్లు వాడండి." },
  offline: { en: "Offline — saving still works", hi: "Offline — save phir bhi hota hai", mr: "ऑफलाइन — जतन तरीही होतं", kn: "ಆಫ್‌ಲೈನ್ — ಉಳಿಸುವುದು ಕೆಲಸ ಮಾಡುತ್ತದೆ", ta: "ஆஃப்லைன் — சேமிப்பது வேலை செய்யும்", te: "ఆఫ్‌లైన్ — సేవ్ చేయడం పని చేస్తుంది" },

  // ---- test voice
  testVoice: { en: "🔊 Test voice", hi: "🔊 Awaaz check karo", mr: "🔊 आवाज तपासा", kn: "🔊 ಧ್ವನಿ ಪರೀಕ್ಷೆ", ta: "🔊 குரல் சோதனை", te: "🔊 గొంతు పరీక్ష" },
  testPlaying: { en: "Playing a test line…", hi: "Test line chal rahi hai…", mr: "चाचणी ओळ वाजते आहे…", kn: "ಪರೀಕ್ಷಾ ವಾಕ್ಯ ಕೇಳಿಸುತ್ತಿದೆ…", ta: "சோதனை வாக்கியம் ஒலிக்கிறது…", te: "పరీక్ష వాక్యం వినిపిస్తోంది…" },
  testReported: { en: "The phone says it played the line. Did you hear it?", hi: "Phone keh raha hai line chali. Kya aapne suna?", mr: "फोन म्हणतो ओळ वाजली. तुम्ही ऐकलं का?", kn: "ಫೋನ್ ವಾಕ್ಯ ಕೇಳಿಸಿದೆ ಎನ್ನುತ್ತಿದೆ. ನಿಮಗೆ ಕೇಳಿಸಿತೇ?", ta: "போன் வாக்கியத்தை ஒலித்ததாகச் சொல்கிறது. உங்களுக்குக் கேட்டதா?", te: "ఫోన్ వాక్యం వినిపించిందని చెబుతోంది. మీకు వినిపించిందా?" },
  heardYes: { en: "Yes, I heard it", hi: "Haan, suna", mr: "हो, ऐकलं", kn: "ಹೌದು, ಕೇಳಿಸಿತು", ta: "ஆமா, கேட்டது", te: "అవును, వినిపించింది" },
  heardNo: { en: "No", hi: "Nahi", mr: "नाही", kn: "ಇಲ್ಲ", ta: "இல்லை", te: "లేదు" },
  heardThanks: { en: "Good — replies will be read out.", hi: "Theek hai — jawab padh kar sunaye jayenge.", mr: "छान — उत्तरं वाचून दाखवली जातील.", kn: "ಒಳ್ಳೆಯದು — ಉತ್ತರಗಳನ್ನು ಓದಿ ಹೇಳಲಾಗುತ್ತದೆ.", ta: "நல்லது — பதில்கள் படித்துச் சொல்லப்படும்.", te: "మంచిది — జవాబులు చదివి వినిపిస్తాయి." },
  voiceTips: { en: "Turn up the media volume, check silent mode, or install a Hindi voice (Android: Settings → Text-to-speech → Google → Install voice data → Hindi). Entries still work from the screen.", hi: "Media volume badhaiye, silent mode dekhiye, ya Hindi awaaz install kijiye (Android: Settings → Text-to-speech → Google → Hindi). Screen se entry phir bhi chalti hai.", mr: "मीडिया आवाज वाढवा, सायलेंट मोड तपासा, किंवा हिंदी/मराठी आवाज इन्स्टॉल करा (Android: Settings → Text-to-speech → Google). स्क्रीनवरून नोंद तरीही चालते.", kn: "ಮೀಡಿಯಾ ವಾಲ್ಯೂಮ್ ಹೆಚ್ಚಿಸಿ, ಸೈಲೆಂಟ್ ಮೋಡ್ ನೋಡಿ, ಅಥವಾ ಕನ್ನಡ ಧ್ವನಿ ಇನ್‌ಸ್ಟಾಲ್ ಮಾಡಿ (Android: ಸೆಟ್ಟಿಂಗ್‌ಗಳು → Text-to-speech → Google → Install voice data → ಕನ್ನಡ). ನಮೂದುಗಳು ಪರದೆಯಿಂದಲೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ.", ta: "மீடியா ஒலியளவைக் கூட்டுங்கள், சைலன்ட் முறையைப் பாருங்கள், அல்லது தமிழ் குரலை நிறுவுங்கள் (Android: அமைப்புகள் → Text-to-speech → Google → Install voice data → தமிழ்). பதிவுகள் திரையிலிருந்தும் வேலை செய்யும்.", te: "మీడియా వాల్యూమ్ పెంచండి, సైలెంట్ మోడ్ చూడండి, లేదా తెలుగు గొంతు ఇన్‌స్టాల్ చేయండి (Android: సెట్టింగ్‌లు → Text-to-speech → Google → Install voice data → తెలుగు). నమోదులు స్క్రీన్ నుండి కూడా పని చేస్తాయి." },

  // ---- household page
  dueThisMonth: { en: "Due for the month", hi: "Mahine ka banta hai", mr: "महिन्याचे देय", kn: "ಈ ತಿಂಗಳು ಬರಬೇಕಾದ್ದು", ta: "இந்த மாதம் வர வேண்டியது", te: "ఈ నెల రావాల్సింది" },
  howCalculated: { en: "How this is calculated", hi: "Hisaab kaise bana", mr: "हिशोब कसा झाला", kn: "ಇದನ್ನು ಹೇಗೆ ಲೆಕ್ಕ ಹಾಕಲಾಗಿದೆ", ta: "இது எப்படிக் கணக்கிடப்பட்டது", te: "ఇది ఎలా లెక్కించబడింది" },
  addPayment: { en: "＋ Salary received", hi: "＋ Tankhwah mili", mr: "＋ पगार मिळाला", kn: "＋ ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "＋ சம்பளம் கிடைத்தது", te: "＋ జీతం వచ్చింది" },
  paymentFor: { en: "Salary for", hi: "Kis mahine ki tankhwah", mr: "कोणत्या महिन्याचा पगार", kn: "ಯಾವ ತಿಂಗಳ ಸಂಬಳ", ta: "எந்த மாதச் சம்பளம்", te: "ఏ నెల జీతం" },
  receivedOn: { en: "Received on", hi: "Kab mili", mr: "कधी मिळाला", kn: "ಸಿಕ್ಕಿದ ದಿನ", ta: "கிடைத்த நாள்", te: "వచ్చిన రోజు" },
  note: { en: "Note (optional)", hi: "Note (zaroori nahi)", mr: "टीप (ऐच्छिक)", kn: "ಟಿಪ್ಪಣಿ (ಬೇಕಾದರೆ)", ta: "குறிப்பு (விருப்பம்)", te: "గమనిక (ఐచ్ఛికం)" },
  payments: { en: "Salary received", hi: "Mili tankhwah", mr: "मिळालेला पगार", kn: "ಸಂಬಳ ಸಿಕ್ಕಿತು", ta: "சம்பளம் கிடைத்தது", te: "జీతం వచ్చింది" },
  noPayments: { en: "No salary recorded for this month yet.", hi: "Is mahine ki tankhwah abhi likhi nahi.", mr: "या महिन्याचा पगार अजून लिहिला नाही.", kn: "ಈ ತಿಂಗಳ ಸಂಬಳ ಇನ್ನೂ ಬರೆದಿಲ್ಲ.", ta: "இந்த மாதச் சம்பளம் இன்னும் பதியவில்லை.", te: "ఈ నెల జీతం ఇంకా రాయలేదు." },
  paymentNotAdvance: { en: "A salary payment settles the month. An advance is money taken early and lowers what is due.", hi: "Tankhwah mahina chukati hai. Advance pehle liya paisa hai, woh banta kam karta hai.", mr: "पगार महिना चुकता करतो. उचल म्हणजे आधी घेतलेले पैसे, ते देय कमी करतात.", kn: "ಸಂಬಳ ಸಿಕ್ಕರೆ ತಿಂಗಳು ಮುಗಿಯುತ್ತದೆ. ಅಡ್ವಾನ್ಸ್ ಎಂದರೆ ಮೊದಲೇ ತೆಗೆದುಕೊಂಡ ಹಣ, ಅದು ಬರಬೇಕಾದ್ದನ್ನು ಕಡಿಮೆ ಮಾಡುತ್ತದೆ.", ta: "சம்பளம் கிடைத்தால் மாதம் முடியும். அட்வான்ஸ் என்பது முன்பே வாங்கிய பணம், அது வர வேண்டியதைக் குறைக்கும்.", te: "జీతం వస్తే నెల పూర్తవుతుంది. అడ్వాన్స్ అంటే ముందే తీసుకున్న డబ్బు, అది రావాల్సిన దాన్ని తగ్గిస్తుంది." },
  save: { en: "💾 Save", hi: "💾 Save", mr: "💾 जतन", kn: "💾 ಉಳಿಸಿ", ta: "💾 சேமி", te: "💾 సేవ్ చేయి" },
  edit: { en: "✏️ Edit", hi: "✏️ Badlo", mr: "✏️ बदला", kn: "✏️ ಬದಲಿಸಿ", ta: "✏️ மாற்று", te: "✏️ మార్చు" },
  delete: { en: "🗑️ Delete", hi: "🗑️ Hatao", mr: "🗑️ काढा", kn: "🗑️ ಅಳಿಸಿ", ta: "🗑️ நீக்கு", te: "🗑️ తొలగించు" },
  restore: { en: "↩️ Restore", hi: "↩️ Wapas", mr: "↩️ परत", kn: "↩️ ಮರಳಿ ತನ್ನಿ", ta: "↩️ மீட்டெடு", te: "↩️ తిరిగి తెచ్చు" },
  hearTotal: { en: "🔊 Hear the total", hi: "🔊 Kitna hua? suno", mr: "🔊 किती झाले? ऐका", kn: "🔊 ಒಟ್ಟು ಕೇಳಿ", ta: "🔊 மொத்தம் கேள்", te: "🔊 మొత్తం విను" },
  share: { en: "📤 Share on WhatsApp", hi: "📤 WhatsApp par bhejo", mr: "📤 WhatsApp वर पाठवा", kn: "📤 WhatsApp ನಲ್ಲಿ ಕಳುಹಿಸಿ", ta: "📤 WhatsApp-இல் அனுப்பு", te: "📤 WhatsApp లో పంపు" },
  copy: { en: "📋 Copy", hi: "📋 Copy", mr: "📋 कॉपी", kn: "📋 ಕಾಪಿ", ta: "📋 நகலெடு", te: "📋 కాపీ" },
  copied: { en: "✓ Copied", hi: "✓ Copy ho gaya", mr: "✓ कॉपी झालं", kn: "✓ ಕಾಪಿ ಆಯ್ತು", ta: "✓ நகலெடுக்கப்பட்டது", te: "✓ కాపీ అయింది" },
  shareCancelled: { en: "Not shared.", hi: "Nahi bheja.", mr: "पाठवलं नाही.", kn: "ಕಳುಹಿಸಿಲ್ಲ.", ta: "அனுப்பவில்லை.", te: "పంపలేదు." },
  employerLang: { en: "Summary language", hi: "Summary ki bhasha", mr: "सारांशाची भाषा", kn: "ಸಾರಾಂಶದ ಭಾಷೆ", ta: "சுருக்க மொழி", te: "సారాంశం భాష" },
  employerSummary: { en: "Summary for the employer", hi: "Malik ke liye summary", mr: "मालकांसाठी सारांश", kn: "ಮನೆಯವರಿಗೆ ಸಾರಾಂಶ", ta: "வீட்டாருக்குச் சுருக்கம்", te: "ఇంటివారికి సారాంశం" },
  history: { en: "Entries", hi: "Entries", mr: "नोंदी", kn: "ನಮೂದುಗಳು", ta: "பதிவுகள்", te: "నమోదులు" },
  addEntry: { en: "＋ Add entry", hi: "＋ Entry jodo", mr: "＋ नोंद जोडा", kn: "＋ ನಮೂದು ಸೇರಿಸಿ", ta: "＋ பதிவைச் சேர்", te: "＋ నమోదు చేర్చు" },
  noEntries: { en: "No entries yet.", hi: "Abhi koi entry nahi.", mr: "अजून नोंद नाही.", kn: "ಇನ್ನೂ ನಮೂದುಗಳಿಲ್ಲ.", ta: "இன்னும் பதிவுகள் இல்லை.", te: "ఇంకా నమోదులు లేవు." },
  yourRecord: { en: "This is your record, not a legal calculation.", hi: "Yeh aapka record hai, kanooni hisaab nahi.", mr: "हा तुमचा रेकॉर्ड आहे, कायदेशीर हिशोब नाही.", kn: "ಇದು ನಿಮ್ಮ ದಾಖಲೆ, ಕಾನೂನು ಲೆಕ್ಕವಲ್ಲ.", ta: "இது உங்கள் பதிவு, சட்டக் கணக்கு அல்ல.", te: "ఇది మీ రికార్డు, చట్టపరమైన లెక్క కాదు." },
  notCounted: { en: "not confirmed — not counted", hi: "pakki nahi — hisaab mein nahi", mr: "पक्की नाही — हिशोबात नाही", kn: "ಖಚಿತಪಡಿಸಿಲ್ಲ — ಎಣಿಸಿಲ್ಲ", ta: "உறுதி செய்யவில்லை — கணக்கில் இல்லை", te: "నిర్ధారించలేదు — లెక్కలో లేదు" },
  leaveDeduction: { en: "Leave deduction", hi: "Chutti katauti", mr: "सुट्टी कपात", kn: "ರಜೆ ಕಡಿತ", ta: "லீவு பிடித்தம்", te: "సెలవు కోత" },
  leaveAllowed: { en: "allowed", hi: "milti hain", mr: "मान्य", kn: "ಅನುಮತಿ", ta: "அனுமதி", te: "అనుమతి" },
  payTerms: { en: "Pay terms for this month", hi: "Is mahine ki shartein", mr: "या महिन्याच्या अटी", kn: "ಈ ತಿಂಗಳ ಸಂಬಳದ ನಿಯಮ", ta: "இந்த மாதச் சம்பள விதிகள்", te: "ఈ నెల జీతం నియమాలు" },
  fromStart: { en: "from the start", hi: "shuru se", mr: "सुरुवातीपासून", kn: "ಮೊದಲಿನಿಂದ", ta: "தொடக்கத்திலிருந்து", te: "మొదటి నుండి" },
  from: { en: "from", hi: "se", mr: "पासून", kn: "ಇಂದ", ta: "முதல்", te: "నుండి" },
  changeTerms: { en: "Change pay or leave terms", hi: "Tankhwah / chutti badlo", mr: "पगार / सुट्टी बदला", kn: "ಸಂಬಳ ಅಥವಾ ರಜೆ ನಿಯಮ ಬದಲಿಸಿ", ta: "சம்பளம் அல்லது லீவு விதிகளை மாற்று", te: "జీతం లేదా సెలవు నియమాలు మార్చు" },
  appliesFrom: { en: "New terms apply from", hi: "Nayi shartein kab se", mr: "नवीन अटी कधीपासून", kn: "ಹೊಸ ನಿಯಮ ಯಾವಾಗಿನಿಂದ", ta: "புதிய விதிகள் எப்போதிருந்து", te: "కొత్త నియమాలు ఎప్పటి నుండి" },
  termsKeepPast: { en: "Months before this keep their old terms and totals.", hi: "Isse pehle ke mahine purani shartein aur hisaab rakhenge.", mr: "याआधीचे महिने जुन्या अटी आणि हिशोब ठेवतील.", kn: "ಇದಕ್ಕಿಂತ ಹಿಂದಿನ ತಿಂಗಳುಗಳು ಹಳೆಯ ನಿಯಮ ಮತ್ತು ಒಟ್ಟನ್ನೇ ಇಟ್ಟುಕೊಳ್ಳುತ್ತವೆ.", ta: "இதற்கு முந்தைய மாதங்கள் பழைய விதிகளையும் மொத்தங்களையும் வைத்திருக்கும்.", te: "దీనికంటే ముందు నెలలు పాత నియమాలు, మొత్తాలనే ఉంచుకుంటాయి." },
  allowedLeave: { en: "Leave days allowed", hi: "Kitni chutti milti hai", mr: "किती सुट्ट्या मान्य", kn: "ಅನುಮತಿಸಿದ ರಜೆ ದಿನಗಳು", ta: "அனுமதிக்கப்பட்ட லீவு நாட்கள்", te: "అనుమతించిన సెలవు రోజులు" },
  workingDays: { en: "Working days per month", hi: "Mahine mein kaam ke din", mr: "महिन्यातील कामाचे दिवस", kn: "ತಿಂಗಳಿಗೆ ಕೆಲಸದ ದಿನಗಳು", ta: "மாதத்திற்கு வேலை நாட்கள்", te: "నెలకు పని రోజులు" },
  deductLeave: { en: "Deduct extra leave from pay", hi: "Zyada chutti ka paisa kaato", mr: "जास्त सुट्टीचे पैसे कापा", kn: "ಹೆಚ್ಚುವರಿ ರಜೆಯನ್ನು ಸಂಬಳದಿಂದ ಕಳೆಯಿರಿ", ta: "கூடுதல் லீவைச் சம்பளத்தில் பிடி", te: "అదనపు సెలవును జీతం నుండి తీసివేయి" },
  leaveShown: { en: "leave shown, not deducted", hi: "chutti dikhai, kaati nahi", mr: "सुट्टी दाखवली, कापली नाही", kn: "ರಜೆ ತೋರಿಸಲಾಗಿದೆ, ಕಳೆದಿಲ್ಲ", ta: "லீவு காட்டப்பட்டது, பிடிக்கவில்லை", te: "సెలవు చూపబడింది, తీసివేయలేదు" },
  leaveDeducted: { en: "extra leave deducted", hi: "zyada chutti kaati", mr: "जास्त सुट्टी कापली", kn: "ಹೆಚ್ಚುವರಿ ರಜೆ ಕಳೆಯಲಾಗಿದೆ", ta: "கூடுதல் லீவு பிடிக்கப்பட்டது", te: "అదనపు సెలవు తీసివేయబడింది" },
  perMonth: { en: "/month", hi: "/mahina", mr: "/महिना", kn: "/ತಿಂಗಳು", ta: "/மாதம்", te: "/నెల" },
  olderMonths: { en: "To see other months, use the arrows beside the month at the top.", hi: "Doosre mahine dekhne ke liye upar mahine ke bagal ke teer dabaiye.", mr: "इतर महिने पाहण्यासाठी वर महिन्याच्या बाजूचे बाण दाबा.", kn: "ಬೇರೆ ತಿಂಗಳು ನೋಡಲು ಮೇಲೆ ತಿಂಗಳ ಪಕ್ಕದ ಬಾಣ ಒತ್ತಿ.", ta: "மற்ற மாதங்களைப் பார்க்க மேலே மாதத்தின் அருகே உள்ள அம்புகளைத் தொடுங்கள்.", te: "ఇతర నెలలు చూడటానికి పైన నెల పక్కన ఉన్న బాణాలు నొక్కండి." },
  notFound: { en: "House not found.", hi: "Ghar nahi mila.", mr: "घर सापडलं नाही.", kn: "ಮನೆ ಸಿಗಲಿಲ್ಲ.", ta: "வீடு கிடைக்கவில்லை.", te: "ఇల్లు దొరకలేదు." },

  // ---- settings
  settingsTitle: { en: "⚙️ Settings", hi: "⚙️ Settings", mr: "⚙️ सेटिंग्ज", kn: "⚙️ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "⚙️ அமைப்புகள்", te: "⚙️ సెట్టింగ్‌లు" },
  language: { en: "🗣️ Language", hi: "🗣️ Bhasha", mr: "🗣️ भाषा", kn: "🗣️ ಭಾಷೆ", ta: "🗣️ மொழி", te: "🗣️ భాష" },
  yourName: { en: "Your name (shown in the employer summary)", hi: "Aapka naam (malik ki summary mein)", mr: "तुमचं नाव (मालकांच्या सारांशात)", kn: "ನಿಮ್ಮ ಹೆಸರು (ಮನೆಯವರ ಸಾರಾಂಶದಲ್ಲಿ ಕಾಣುತ್ತದೆ)", ta: "உங்கள் பெயர் (வீட்டாருக்கான சுருக்கத்தில் தெரியும்)", te: "మీ పేరు (ఇంటివారి సారాంశంలో కనిపిస్తుంది)" },
  voiceCheck: { en: "Voice replies", hi: "Awaaz mein jawab", mr: "आवाजात उत्तर", kn: "ಧ್ವನಿ ಉತ್ತರಗಳು", ta: "குரல் பதில்கள்", te: "గొంతు జవాబులు" },
  householdsTitle: { en: "🏠 Households", hi: "🏠 Ghar", mr: "🏠 घरं", kn: "🏠 ಮನೆಗಳು", ta: "🏠 வீடுகள்", te: "🏠 ఇళ్ళు" },
  aliases: { en: "Other spellings (comma separated)", hi: "Doosri spelling (comma se)", mr: "इतर स्पेलिंग (स्वल्पविरामाने)", kn: "ಬೇರೆ ಕಾಗುಣಿತಗಳು (ಅಲ್ಪವಿರಾಮದಿಂದ ಬೇರ್ಪಡಿಸಿ)", ta: "வேறு எழுத்துக்கூட்டல்கள் (காற்புள்ளியால் பிரிக்கவும்)", te: "వేరే స్పెల్లింగ్‌లు (కామాతో వేరు చేయండి)" },
  removeHouse: { en: "Remove household", hi: "Ghar hatao", mr: "घर काढा", kn: "ಮನೆ ತೆಗೆದುಹಾಕಿ", ta: "வீட்டை நீக்கு", te: "ఇల్లు తీసివేయి" },
  removeHouseAsk: { en: "Remove this household? Its entries stay in the backup file.", hi: "Yeh ghar hatayein? Entries backup file mein rahengi.", mr: "हे घर काढायचं? नोंदी बॅकअप फाइलमध्ये राहतील.", kn: "ಈ ಮನೆ ತೆಗೆದುಹಾಕಬೇಕೇ? ಅದರ ನಮೂದುಗಳು ಬ್ಯಾಕಪ್ ಫೈಲ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತವೆ.", ta: "இந்த வீட்டை நீக்கவா? அதன் பதிவுகள் பேக்கப் கோப்பில் இருக்கும்.", te: "ఈ ఇల్లు తీసివేయాలా? దాని నమోదులు బ్యాకప్ ఫైల్‌లో ఉంటాయి." },
  dataTitle: { en: "🧰 Backup", hi: "🧰 Backup", mr: "🧰 बॅकअप", kn: "🧰 ಬ್ಯಾಕಪ್", ta: "🧰 பேக்கப்", te: "🧰 బ్యాకప్" },
  exportBtn: { en: "⬇️ Export backup", hi: "⬇️ Backup nikalo", mr: "⬇️ बॅकअप घ्या", kn: "⬇️ ಬ್ಯಾಕಪ್ ತೆಗೆಯಿರಿ", ta: "⬇️ பேக்கப் எடு", te: "⬇️ బ్యాకప్ తీసుకో" },
  restoreBtn: { en: "⬆️ Restore backup", hi: "⬆️ Backup wapas lao", mr: "⬆️ बॅकअप परत आणा", kn: "⬆️ ಬ್ಯಾಕಪ್ ಮರಳಿ ಹಾಕಿ", ta: "⬆️ பேக்கப்பை மீட்டெடு", te: "⬆️ బ్యాకప్ తిరిగి పెట్టు" },
  backupExplain: { en: "The backup file holds your households, entries and salary payments. API keys are never included.", hi: "Backup file mein ghar, entries aur tankhwah hoti hai. API keys kabhi nahi.", mr: "बॅकअप फाइलमध्ये घरं, नोंदी आणि पगार असतात. API keys कधीच नसतात.", kn: "ಬ್ಯಾಕಪ್ ಫೈಲ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಮನೆಗಳು, ನಮೂದುಗಳು ಮತ್ತು ಸಂಬಳ ಪಾವತಿಗಳು ಇರುತ್ತವೆ. API keys ಎಂದಿಗೂ ಸೇರುವುದಿಲ್ಲ.", ta: "பேக்கப் கோப்பில் உங்கள் வீடுகள், பதிவுகள், சம்பளப் பணம் இருக்கும். API keys ஒருபோதும் சேர்க்கப்படாது.", te: "బ్యాకప్ ఫైల్‌లో మీ ఇళ్ళు, నమోదులు, జీతం చెల్లింపులు ఉంటాయి. API keys ఎప్పుడూ చేర్చబడవు." },
  restoreWill: { en: "This will add:", hi: "Isse judega:", mr: "यातून जोडलं जाईल:", kn: "ಇದು ಸೇರಿಸುತ್ತದೆ:", ta: "இது சேர்க்கும்:", te: "ఇది చేరుస్తుంది:" },
  restoreKeep: { en: "Records already on this phone stay exactly as they are; nothing is deleted. Restoring the same file again adds nothing.", hi: "Phone par pehle se jo hai woh waisa hi rahega; kuch nahi hatega. Wahi file dobara lane se kuch nahi judega.", mr: "फोनवर आधीपासून असलेलं तसंच राहील; काहीही काढलं जाणार नाही. तीच फाइल पुन्हा आणल्यास काही जोडलं जाणार नाही.", kn: "ಈ ಫೋನಿನಲ್ಲಿ ಈಗಾಗಲೇ ಇರುವ ದಾಖಲೆಗಳು ಹಾಗೇ ಇರುತ್ತವೆ; ಏನೂ ಅಳಿಸುವುದಿಲ್ಲ. ಅದೇ ಫೈಲ್ ಮತ್ತೆ ಹಾಕಿದರೆ ಏನೂ ಸೇರುವುದಿಲ್ಲ.", ta: "இந்த போனில் ஏற்கனவே உள்ள பதிவுகள் அப்படியே இருக்கும்; எதுவும் நீக்கப்படாது. அதே கோப்பை மீண்டும் போட்டால் எதுவும் சேராது.", te: "ఈ ఫోన్‌లో ఇప్పటికే ఉన్న రికార్డులు అలాగే ఉంటాయి; ఏమీ తొలగించబడదు. అదే ఫైల్ మళ్ళీ పెడితే ఏమీ చేరదు." },
  restoreGo: { en: "Add these records", hi: "Yeh jodo", mr: "हे जोडा", kn: "ಈ ದಾಖಲೆಗಳನ್ನು ಸೇರಿಸಿ", ta: "இந்தப் பதிவுகளைச் சேர்", te: "ఈ రికార్డులు చేర్చు" },
  restoreDone: { en: "Backup restored.", hi: "Backup wapas aa gaya.", mr: "बॅकअप परत आला.", kn: "ಬ್ಯಾಕಪ್ ಮರಳಿ ಹಾಕಲಾಗಿದೆ.", ta: "பேக்கப் மீட்டெடுக்கப்பட்டது.", te: "బ్యాకప్ తిరిగి పెట్టబడింది." },
  restoreBad: { en: "This file is not a Mera Hisaab backup (or it is from a newer version). Nothing was changed.", hi: "Yeh Mera Hisaab ki backup file nahi hai (ya nayi version ki hai). Kuch nahi badla.", mr: "ही Mera Hisaab ची बॅकअप फाइल नाही (किंवा नवीन आवृत्तीची आहे). काहीही बदललं नाही.", kn: "ಈ ಫೈಲ್ ನನ್ನ ಲೆಕ್ಕದ ಬ್ಯಾಕಪ್ ಅಲ್ಲ (ಅಥವಾ ಹೊಸ ಆವೃತ್ತಿಯದು). ಏನೂ ಬದಲಾಗಿಲ್ಲ.", ta: "இந்தக் கோப்பு என் கணக்கு பேக்கப் அல்ல (அல்லது புதிய பதிப்பினுடையது). எதுவும் மாறவில்லை.", te: "ఈ ఫైల్ నా లెక్క బ్యాకప్ కాదు (లేదా కొత్త వెర్షన్‌ది). ఏమీ మారలేదు." },
  restoreFailed: { en: "Restore failed. Your diary was not changed.", hi: "Backup nahi aaya. Aapka hisaab nahi badla.", mr: "बॅकअप आला नाही. तुमचा हिशोब बदलला नाही.", kn: "ಮರಳಿ ಹಾಕಲು ಆಗಲಿಲ್ಲ. ನಿಮ್ಮ ಡೈರಿ ಬದಲಾಗಿಲ್ಲ.", ta: "மீட்டெடுக்க முடியவில்லை. உங்கள் டைரி மாறவில்லை.", te: "తిరిగి పెట్టలేకపోయాం. మీ డైరీ మారలేదు." },
  alreadyHere: { en: "already here", hi: "pehle se hain", mr: "आधीपासून आहेत", kn: "ಈಗಾಗಲೇ ಇದೆ", ta: "ஏற்கனவே உள்ளது", te: "ఇప్పటికే ఉంది" },
  housesN: { en: "households", hi: "ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" },
  entriesN: { en: "entries", hi: "entries", mr: "नोंदी", kn: "ನಮೂದುಗಳು", ta: "பதிவுகள்", te: "నమోదులు" },
  paymentsN: { en: "salary payments", hi: "tankhwah", mr: "पगार नोंदी", kn: "ಸಂಬಳ ಪಾವತಿಗಳು", ta: "சம்பளப் பணம்", te: "జీతం చెల్లింపులు" },
  reset: { en: "🗑️ Delete everything", hi: "🗑️ Sab mitao", mr: "🗑️ सगळं पुसा", kn: "🗑️ ಎಲ್ಲವನ್ನೂ ಅಳಿಸಿ", ta: "🗑️ எல்லாவற்றையும் நீக்கு", te: "🗑️ అన్నీ తొలగించు" },
  resetAsk: { en: "Delete ALL entries, payments and households on this phone? Export a backup first.", hi: "Is phone ki SAARI entries, tankhwah aur ghar mitayein? Pehle backup nikaal lijiye.", mr: "या फोनवरील सगळ्या नोंदी, पगार आणि घरं पुसायची? आधी बॅकअप घ्या.", kn: "ಈ ಫೋನಿನ ಎಲ್ಲಾ ನಮೂದುಗಳು, ಪಾವತಿಗಳು ಮತ್ತು ಮನೆಗಳನ್ನು ಅಳಿಸಬೇಕೇ? ಮೊದಲು ಬ್ಯಾಕಪ್ ತೆಗೆಯಿರಿ.", ta: "இந்த போனில் உள்ள எல்லாப் பதிவுகள், பணம், வீடுகளையும் நீக்கவா? முதலில் பேக்கப் எடுங்கள்.", te: "ఈ ఫోన్‌లోని అన్ని నమోదులు, చెల్లింపులు, ఇళ్ళు తొలగించాలా? ముందు బ్యాకప్ తీసుకోండి." },
  advanced: { en: "Advanced (for helpers)", hi: "Advanced (madad karne walon ke liye)", mr: "प्रगत (मदतनीसांसाठी)", kn: "ಹೆಚ್ಚಿನದು (ಸಹಾಯಕರಿಗೆ)", ta: "மேம்பட்டவை (உதவியாளர்களுக்கு)", te: "అధునాతనం (సహాయకులకు)" },
  keysTitle: { en: "Optional cloud speech", hi: "Cloud awaaz (zaroori nahi)", mr: "क्लाउड आवाज (ऐच्छिक)", kn: "ಬೇಕಾದರೆ ಕ್ಲೌಡ್ ಧ್ವನಿ", ta: "விருப்பக் கிளவுட் குரல்", te: "ఐచ్ఛిక క్లౌడ్ గొంతు" },
  keysExplain: {
    en: "The app works fully without these keys. A key you enter is stored only on this phone and is never put in a backup. With a Sarvam key, each spoken turn's audio clip (with your household names, so they are heard correctly) and each reply's text are sent to Sarvam (api.sarvam.ai), and so are sentences the app could not understand (with your household names). Spoken replies are kept on this phone so the same sentence is not fetched again. An Anthropic key is only used when there is no Sarvam key, for those same sentences. Without keys, Chrome's own speech recognition is used, which sends your voice to Google to turn it into text.",
    hi: "App in keys ke bina poori chalti hai. Key sirf is phone par rehti hai, backup mein nahi jaati. Sarvam key se har boli hui baat ki audio (ghar ke naam ke saath, taaki naam sahi sune) aur har jawab ka text Sarvam (api.sarvam.ai) ko jaata hai, aur woh vakya bhi jo app samajh nahi payi (ghar ke naam ke saath). Bole gaye jawab is phone par rakhe jaate hain, taaki wahi vakya dobara na mangana pade. Anthropic key tabhi chalti hai jab Sarvam key na ho. Bina key ke Chrome ki apni awaaz-pehchaan chalti hai, jo awaaz Google ko bhejti hai.",
    mr: "ॲप या keys शिवाय पूर्ण चालतं. Key फक्त या फोनवर राहते, बॅकअपमध्ये जात नाही. Sarvam key ने प्रत्येक बोललेल्या वाक्याचा ऑडिओ (घरांच्या नावांसह, म्हणजे नावं बरोबर ऐकू येतील) आणि प्रत्येक उत्तराचा मजकूर Sarvam (api.sarvam.ai) कडे जातो, आणि ॲपला न समजलेली वाक्यंही (घरांच्या नावांसह). बोललेली उत्तरं या फोनवर ठेवली जातात, म्हणजे तेच वाक्य पुन्हा मागवावं लागत नाही. Anthropic key फक्त Sarvam key नसताना वापरली जाते. Key नसताना Chrome ची आवाज-ओळख वापरली जाते, जी आवाज Google कडे पाठवते.", kn: "ಈ keys ಇಲ್ಲದೆಯೂ ಆ್ಯಪ್ ಪೂರ್ತಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ನೀವು ಹಾಕಿದ key ಈ ಫೋನಿನಲ್ಲೇ ಉಳಿಯುತ್ತದೆ, ಬ್ಯಾಕಪ್‌ಗೆ ಹೋಗುವುದಿಲ್ಲ. Sarvam key ಇದ್ದರೆ, ಪ್ರತಿ ಮಾತಿನ ಆಡಿಯೊ (ಹೆಸರುಗಳು ಸರಿಯಾಗಿ ಕೇಳಲು ಮನೆಗಳ ಹೆಸರಿನೊಂದಿಗೆ) ಮತ್ತು ಪ್ರತಿ ಉತ್ತರದ ಪಠ್ಯ Sarvam (api.sarvam.ai) ಗೆ ಹೋಗುತ್ತದೆ, ಆ್ಯಪ್‌ಗೆ ಅರ್ಥವಾಗದ ವಾಕ್ಯಗಳೂ (ಮನೆಗಳ ಹೆಸರಿನೊಂದಿಗೆ). ಹೇಳಿದ ಉತ್ತರಗಳು ಈ ಫೋನಿನಲ್ಲಿ ಇಡಲಾಗುತ್ತವೆ, ಅದೇ ವಾಕ್ಯ ಮತ್ತೆ ತರಿಸಬೇಕಿಲ್ಲ. Sarvam key ಇಲ್ಲದಿದ್ದಾಗ ಮಾತ್ರ Anthropic key ಬಳಸಲಾಗುತ್ತದೆ. Key ಇಲ್ಲದಿದ್ದರೆ Chrome ನ ಧ್ವನಿ ಗುರುತಿಸುವಿಕೆ ಬಳಸಲಾಗುತ್ತದೆ, ಅದು ನಿಮ್ಮ ಧ್ವನಿಯನ್ನು Google ಗೆ ಕಳುಹಿಸುತ್ತದೆ.", ta: "இந்த keys இல்லாமலும் ஆப் முழுமையாக வேலை செய்யும். நீங்கள் உள்ளிடும் key இந்த போனில் மட்டுமே இருக்கும், பேக்கப்பில் சேராது. Sarvam key இருந்தால், ஒவ்வொரு பேச்சின் ஆடியோவும் (பெயர்கள் சரியாகக் கேட்க வீட்டுப் பெயர்களுடன்) ஒவ்வொரு பதிலின் உரையும் Sarvam (api.sarvam.ai)-க்கு அனுப்பப்படும், ஆப்புக்குப் புரியாத வாக்கியங்களும் (வீட்டுப் பெயர்களுடன்). சொன்ன பதில்கள் இந்த போனில் வைக்கப்படும், அதே வாக்கியத்தை மீண்டும் பெற வேண்டியதில்லை. Sarvam key இல்லாதபோது மட்டுமே Anthropic key பயன்படும். Key இல்லையென்றால் Chrome-இன் குரல் அறிதல் பயன்படும், அது உங்கள் குரலை Google-க்கு அனுப்பும்.", te: "ఈ keys లేకుండా కూడా యాప్ పూర్తిగా పని చేస్తుంది. మీరు పెట్టిన key ఈ ఫోన్‌లోనే ఉంటుంది, బ్యాకప్‌లోకి వెళ్ళదు. Sarvam key ఉంటే, ప్రతి మాట ఆడియో (పేర్లు సరిగ్గా వినిపించడానికి ఇంటి పేర్లతో), ప్రతి జవాబు పాఠం Sarvam (api.sarvam.ai) కి వెళ్తాయి, యాప్‌కి అర్థం కాని వాక్యాలు కూడా (ఇంటి పేర్లతో). చెప్పిన జవాబులు ఈ ఫోన్‌లో ఉంచబడతాయి, అదే వాక్యం మళ్ళీ తెచ్చుకోవాల్సిన పని లేదు. Sarvam key లేనప్పుడు మాత్రమే Anthropic key వాడబడుతుంది. Key లేకపోతే Chrome మాట గుర్తింపు వాడబడుతుంది, అది మీ గొంతును Google కి పంపుతుంది.",
  },
  saveKeys: { en: "Save keys", hi: "Keys save karo", mr: "Keys जतन करा", kn: "Keys ಉಳಿಸಿ", ta: "Keys சேமி", te: "Keys సేవ్ చేయి" },
  saved: { en: "Saved", hi: "Save ho gaya", mr: "जतन झालं", kn: "ಉಳಿಸಲಾಗಿದೆ", ta: "சேமிக்கப்பட்டது", te: "సేవ్ అయింది" },
  diagnostics: { en: "Diagnostics", hi: "Jaanch", mr: "तपासणी", kn: "ಪರಿಶೀಲನೆ", ta: "சோதனை", te: "పరిశీలన" },
  bench: { en: "🧪 Parser test bench", hi: "🧪 Parser test bench", mr: "🧪 Parser test bench", kn: "🧪 Parser test bench", ta: "🧪 Parser test bench", te: "🧪 Parser test bench" },
  demoData: { en: "Demo data", hi: "Demo data", mr: "डेमो माहिती", kn: "ಡೆಮೊ ಮಾಹಿತಿ", ta: "டெமோ தகவல்", te: "డెమో సమాచారం" },

  // ---- onboarding
  chooseSpoken: { en: "Which language will you speak?", hi: "Aap kis bhasha mein bolengi?", mr: "तुम्ही कोणत्या भाषेत बोलणार?", kn: "ನೀವು ಯಾವ ಭಾಷೆಯಲ್ಲಿ ಮಾತಾಡುತ್ತೀರಿ?", ta: "நீங்கள் எந்த மொழியில் பேசுவீர்கள்?", te: "మీరు ఏ భాషలో మాట్లాడతారు?" },
  chooseScreen: { en: "Which language should the screen show?", hi: "Screen par kaunsi bhasha?", mr: "स्क्रीनवर कोणती भाषा?", kn: "ಪರದೆಯ ಮೇಲೆ ಯಾವ ಭಾಷೆ?", ta: "திரையில் எந்த மொழி?", te: "స్క్రీన్ మీద ఏ భాష?" },
  start: { en: "Start", hi: "Shuru karo", mr: "सुरू करा", kn: "ಶುರು ಮಾಡಿ", ta: "தொடங்கு", te: "మొదలుపెట్టు" },
  noAccount: { en: "🚫 No account or login", hi: "🚫 Koi account ya login nahi", mr: "🚫 खाते किंवा लॉगिन नाही", kn: "🚫 ಖಾತೆ ಅಥವಾ ಲಾಗಿನ್ ಇಲ್ಲ", ta: "🚫 கணக்கு அல்லது லாகின் இல்லை", te: "🚫 ఖాతా లేదా లాగిన్ లేదు" },
  needsNet: { en: "🎙️ Speaking needs internet; buttons and saving work offline", hi: "🎙️ Bolne ke liye internet chahiye; button aur save offline bhi chalte hain", mr: "🎙️ बोलण्यासाठी इंटरनेट लागतं; बटणं आणि जतन ऑफलाइनही चालतात", kn: "🎙️ ಮಾತಾಡಲು ಇಂಟರ್ನೆಟ್ ಬೇಕು; ಬಟನ್ ಮತ್ತು ಉಳಿಸುವುದು ಆಫ್‌ಲೈನ್‌ನಲ್ಲೂ ಕೆಲಸ ಮಾಡುತ್ತವೆ", ta: "🎙️ பேச இணையம் தேவை; பட்டன்களும் சேமிப்பும் ஆஃப்லைனிலும் வேலை செய்யும்", te: "🎙️ మాట్లాడడానికి ఇంటర్నెట్ కావాలి; బటన్లు, సేవ్ చేయడం ఆఫ్‌లైన్‌లో కూడా పని చేస్తాయి" },
} satisfies Record<string, Tr>;

export type StrKey = keyof typeof S;
/** Label in the current screen language. (The second argument is accepted for older call sites and ignored.) */
export function t(key: StrKey, _spoken?: Lang): string {
  return extraText(S[key].en) ?? S[key][ui];
}
export function tIn(key: StrKey, l: ScreenLang): string {
  return S[key][l];
}

/** Inline label in the current screen language, for screen-specific strings: tr({ en, hi, mr, kn, ta, te }).
 *  With a screen-only language chosen, its dictionary is tried first (English when a line is not translated yet). */
export function tr(o: Record<ScreenLang, string>): string {
  return extraText(o.en) ?? o[ui];
}

/** Every English source line in the table above (for the translation tooling). */
export const ALL_KEYS_EN = (): string[] => Object.values(S).map((v) => v.en);
