// On-screen labels. The core flow needs no reading (icons + sounds); labels are a help, not a requirement.
// The interface language ("en" or "native") is separate from the worker's SPEAKING language (hi / mr):
// someone who doesn't read Hindi can use the app in English while the voice loop stays Hindi/Marathi.
import type { Lang } from "./types";

export type UiLang = "en" | "native";

const KEY = "mera-hisaab-ui";
let ui: UiLang = (() => {
  try {
    const v = localStorage.getItem(KEY);
    return v === "native" ? "native" : "en";
  } catch {
    return "en";
  }
})();

export function getUi(): UiLang {
  return ui;
}

export function setUi(v: UiLang) {
  ui = v;
  try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
}

const S = {
  appName: { hi: "मेरा हिसाब", mr: "मेरा हिशोब", en: "Mera Hisaab" },
  tagline: { hi: "Bolo, hisaab likh jayega", mr: "बोला, हिशोब लिहिला जाईल", en: "Speak, and your record writes itself" },
  privacy: { hi: "🔒 Entries aapke phone par save hoti hain", mr: "🔒 नोंदी तुमच्या फोनवर जतन होतात", en: "🔒 Entries are saved on your phone" },
  tapToSpeak: { hi: "Dabaiye aur boliye", mr: "दाबा आणि बोला", en: "Tap and speak" },
  listening: { hi: "Sun rahi hoon…", mr: "ऐकते आहे…", en: "Listening…" },
  thinking: { hi: "Samajh rahi hoon…", mr: "समजून घेते…", en: "Understanding…" },
  speaking: { hi: "Bol rahi hoon…", mr: "बोलते आहे…", en: "Speaking…" },
  typeInstead: { hi: "⌨️ Likh kar", mr: "⌨️ टाइप करा", en: "⌨️ Type instead" },
  typePlaceholder: { hi: "jaise: Sharma ji, jhaadu-bartan ho gaya", mr: "जसं: शर्मा जी, झाडू-भांडी झाली", en: "e.g. Sharma ji, sweeping and dishes done" },
  send: { hi: "Bhejo", mr: "पाठवा", en: "Send" },
  yes: { hi: "Haan, sahi", mr: "हो, बरोबर", en: "Yes, correct" },
  no: { hi: "Nahi, badlo", mr: "नाही, बदला", en: "No, change" },
  cancel: { hi: "Chhodo", mr: "रद्द", en: "Cancel" },
  households: { hi: "Mere ghar", mr: "माझी घरं", en: "My households" },
  thisMonth: { hi: "Is mahine", mr: "या महिन्यात", en: "This month" },
  due: { hi: "Baaki", mr: "देय", en: "Due" },
  days: { hi: "din", mr: "दिवस", en: "days" },
  leave: { hi: "chutti", mr: "सुट्टी", en: "leave" },
  advance: { hi: "advance", mr: "उचल", en: "advance" },
  extra: { hi: "extra", mr: "एक्स्ट्रा", en: "extra" },
  hearTotal: { hi: "🔊 Kitna hua?", mr: "🔊 किती झाले?", en: "🔊 Hear the total" },
  share: { hi: "📤 Share (WhatsApp)", mr: "📤 शेअर (WhatsApp)", en: "📤 Share (WhatsApp)" },
  history: { hi: "Sab entries", mr: "सर्व नोंदी", en: "All entries" },
  unconfirmed: { hi: "Pakki nahi hui entries", mr: "पक्क्या न झालेल्या नोंदी", en: "Unconfirmed entries" },
  confirm: { hi: "✓ Pakka", mr: "✓ पक्कं", en: "✓ Confirm" },
  edit: { hi: "✏️ Badlo", mr: "✏️ बदला", en: "✏️ Edit" },
  delete: { hi: "🗑️ Hatao", mr: "🗑️ काढा", en: "🗑️ Delete" },
  restore: { hi: "↩️ Wapas", mr: "↩️ परत", en: "↩️ Restore" },
  save: { hi: "Save", mr: "जतन", en: "Save" },
  back: { hi: "← Wapas", mr: "← मागे", en: "← Back" },
  settings: { hi: "Settings", mr: "सेटिंग्ज", en: "Settings" },
  trySaying: { hi: "Aise boliye (dabakar sun bhi sakte hain):", mr: "असं बोला (दाबून ऐकूही शकता):", en: "Try saying (or tap one to run it):" },
  noEntries: { hi: "Abhi koi entry nahi.", mr: "अजून नोंद नाही.", en: "No entries yet." },
  whatWasSaid: { hi: "Jo bola gaya", mr: "जे बोलले", en: "What was said" },
  yourRecord: { hi: "Yeh aapka record hai, kanooni hisaab nahi.", mr: "हा तुमचा रेकॉर्ड आहे, कायदेशीर हिशोब नाही.", en: "This is your record, not a legal calculation." },
  monthlyPay: { hi: "Mahina", mr: "महिना", en: "Monthly pay" },
  deduction: { hi: "Chutti katauti", mr: "सुट्टी कपात", en: "Leave deduction" },
  employerLang: { hi: "Malik ki bhasha", mr: "मालकांची भाषा", en: "Employer's language" },
  speakIn: { hi: "Bolne ki bhasha", mr: "बोलण्याची भाषा", en: "You speak in" },
};

export type StrKey = keyof typeof S;
export function t(key: StrKey, lang: Lang): string {
  return ui === "en" ? S[key].en : S[key][lang];
}
