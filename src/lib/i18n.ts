// On-screen labels. The core flow needs no reading (icons + sounds); labels are a help, not a requirement.
import type { Lang } from "./types";

const S = {
  appName: { hi: "मेरा हिसाब", mr: "मेरा हिशोब" },
  tagline: { hi: "Bolo, hisaab likh jayega", mr: "बोला, हिशोब लिहिला जाईल" },
  privacy: { hi: "🔒 Entries aapke phone par save hoti hain", mr: "🔒 नोंदी तुमच्या फोनवर जतन होतात" },
  tapToSpeak: { hi: "Dabaiye aur boliye", mr: "दाबा आणि बोला" },
  listening: { hi: "Sun rahi hoon…", mr: "ऐकते आहे…" },
  thinking: { hi: "Samajh rahi hoon…", mr: "समजून घेते…" },
  speaking: { hi: "Bol rahi hoon…", mr: "बोलते आहे…" },
  typeInstead: { hi: "⌨️ Likh kar", mr: "⌨️ टाइप करा" },
  typePlaceholder: { hi: "jaise: Sharma ji, jhaadu-bartan ho gaya", mr: "जसं: शर्मा जी, झाडू-भांडी झाली" },
  send: { hi: "Bhejo", mr: "पाठवा" },
  yes: { hi: "Haan, sahi", mr: "हो, बरोबर" },
  no: { hi: "Nahi, badlo", mr: "नाही, बदला" },
  cancel: { hi: "Chhodo", mr: "रद्द" },
  households: { hi: "Mere ghar", mr: "माझी घरं" },
  thisMonth: { hi: "Is mahine", mr: "या महिन्यात" },
  due: { hi: "Baaki", mr: "देय" },
  days: { hi: "din", mr: "दिवस" },
  leave: { hi: "chutti", mr: "सुट्टी" },
  advance: { hi: "advance", mr: "उचल" },
  extra: { hi: "extra", mr: "एक्स्ट्रा" },
  hearTotal: { hi: "🔊 Kitna hua?", mr: "🔊 किती झाले?" },
  share: { hi: "📤 Share (WhatsApp)", mr: "📤 शेअर (WhatsApp)" },
  history: { hi: "Sab entries", mr: "सर्व नोंदी" },
  unconfirmed: { hi: "Pakki nahi hui entries", mr: "पक्क्या न झालेल्या नोंदी" },
  confirm: { hi: "✓ Pakka", mr: "✓ पक्कं" },
  edit: { hi: "✏️ Badlo", mr: "✏️ बदला" },
  delete: { hi: "🗑️ Hatao", mr: "🗑️ काढा" },
  restore: { hi: "↩️ Wapas", mr: "↩️ परत" },
  save: { hi: "Save", mr: "जतन" },
  back: { hi: "← Wapas", mr: "← मागे" },
  settings: { hi: "Settings", mr: "सेटिंग्ज" },
  trySaying: { hi: "Aise boliye (dabakar sun bhi sakte hain):", mr: "असं बोला (दाबून ऐकूही शकता):" },
  noEntries: { hi: "Abhi koi entry nahi.", mr: "अजून नोंद नाही." },
  whatWasSaid: { hi: "Jo bola gaya", mr: "जे बोलले" },
  yourRecord: { hi: "Yeh aapka record hai, kanooni hisaab nahi.", mr: "हा तुमचा रेकॉर्ड आहे, कायदेशीर हिशोब नाही." },
  monthlyPay: { hi: "Mahina", mr: "महिना" },
  deduction: { hi: "Chutti katauti", mr: "सुट्टी कपात" },
  employerLang: { hi: "Malik ki bhasha", mr: "मालकांची भाषा" },
};

export type StrKey = keyof typeof S;
export function t(key: StrKey, lang: Lang): string {
  return S[key][lang];
}
