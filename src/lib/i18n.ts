// On-screen labels. Three independent language settings exist in the app:
//   screen language   (this file): English, Hinglish (Hindi in Latin script, as workers type on WhatsApp) or Marathi
//   spoken language   (Worker.language): what she speaks and what the voice replies in (hi / mr)
//   employer language (Household.employer_language): the WhatsApp summary
// Changing one never changes the others.
import type { Lang, ScreenLang } from "./types";

const KEY = "mera-hisaab-ui";

/** Reads the cached screen language. Old installs stored "en" or "native" (= the spoken language). */
function readCached(): ScreenLang | "native" | null {
  try {
    const v = localStorage.getItem(KEY);
    return v === "en" || v === "hi" || v === "mr" || v === "native" ? v : null;
  } catch {
    return null;
  }
}

let ui: ScreenLang = (() => {
  const v = readCached();
  return v === "hi" || v === "mr" ? v : "en";
})();

/** Settles the screen language once the worker record is known (keeps what older installs showed). */
export function resolveScreenLang(saved: ScreenLang | undefined, spoken: Lang): ScreenLang {
  if (saved) return saved;
  const v = readCached();
  if (v === "native") return spoken;
  return v ?? "en"; // v1 default was English
}

export function getUi(): ScreenLang {
  return ui;
}

export function setUi(v: ScreenLang) {
  ui = v;
  try { localStorage.setItem(KEY, v); } catch { /* private mode */ }
  if (typeof document !== "undefined") document.documentElement.lang = v === "en" ? "en" : v;
}

export const SCREEN_LANG_LABEL: Record<ScreenLang, string> = { en: "English", hi: "Hinglish", mr: "मराठी" };
/** Longer names for pickers: "Hinglish" alone does not say it is Hindi written in English letters. */
export const SCREEN_LANG_LONG: Record<ScreenLang, string> = { en: "English", hi: "Hinglish (Hindi in English letters)", mr: "मराठी (Marathi)" };

/** "Screen ki bhasha · Language": the switch stays findable for someone who cannot read the current language. */
export function screenLangLabel(): string {
  return ui === "en" ? "Screen language" : `${S.screenLang[ui]} · Language`;
}

export const SPOKEN_LANG_LABEL: Record<Lang, string> = { hi: "हिंदी / Hinglish", mr: "मराठी" };

type Tr = { en: string; hi: string; mr: string };
const S = {
  appName: { en: "Mera Hisaab", hi: "Mera Hisaab", mr: "माझा हिशोब" },
  tagline: { en: "Speak, and your record writes itself", hi: "Bolo, hisaab likh jayega", mr: "बोला, हिशोब लिहिला जाईल" },
  privacy: { en: "🔒 Entries are saved on your phone", hi: "🔒 Entries aapke phone par save hoti hain", mr: "🔒 नोंदी तुमच्या फोनवर जतन होतात" },
  back: { en: "← Back", hi: "← Wapas", mr: "← मागे" },
  settings: { en: "Settings", hi: "Settings", mr: "सेटिंग्ज" },
  mute: { en: "Mute voice", hi: "Awaaz band", mr: "आवाज बंद" },
  unmute: { en: "Turn voice on", hi: "Awaaz chalu", mr: "आवाज चालू" },
  muted: { en: "Muted", hi: "Awaaz band", mr: "आवाज बंद" },
  screenLang: { en: "Screen language", hi: "Screen ki bhasha", mr: "स्क्रीनची भाषा" },
  spokenLang: { en: "You speak in", hi: "Bolne ki bhasha", mr: "बोलण्याची भाषा" },

  // ---- speak button
  tapToSpeak: { en: "Speak", hi: "Boliye", mr: "बोला" },
  tapToSpeakHint: { en: "Tap, then say the house and what happened", hi: "Dabaiye, phir ghar aur kaam boliye", mr: "दाबा, मग घर आणि काम सांगा" },
  listening: { en: "Listening… tap to stop", hi: "Sun rahi hoon… rokne ke liye dabaiye", mr: "ऐकते आहे… थांबवण्यासाठी दाबा" },
  thinking: { en: "Understanding…", hi: "Samajh rahi hoon…", mr: "समजून घेते…" },
  speaking: { en: "Speaking… tap to stop", hi: "Bol rahi hoon… rokne ke liye dabaiye", mr: "बोलते आहे… थांबवण्यासाठी दाबा" },
  typeInstead: { en: "⌨️ Type instead", hi: "⌨️ Likh kar", mr: "⌨️ टाइप करा" },
  typePlaceholder: { en: "e.g. Sharma ji, jhaadu-bartan ho gaya", hi: "jaise: Sharma ji, jhaadu-bartan ho gaya", mr: "जसं: शर्मा जी, झाडू-भांडी झाली" },
  send: { en: "Send", hi: "Bhejo", mr: "पाठवा" },
  trySaying: { en: "Try saying (or tap one to run it):", hi: "Aise boliye (dabakar bhi chala sakte hain):", mr: "असं बोला (दाबूनही चालवू शकता):" },
  conversation: { en: "Conversation", hi: "Baatcheet", mr: "संवाद" },

  // ---- households & money actions
  households: { en: "My households", hi: "Mere ghar", mr: "माझी घरं" },
  thisMonth: { en: "This month", hi: "Is mahine", mr: "या महिन्यात" },
  due: { en: "Due", hi: "Banta hai", mr: "देय" },
  received: { en: "Received", hi: "Mila", mr: "मिळाले" },
  balance: { en: "Balance", hi: "Baaki", mr: "बाकी" },
  stillToGet: { en: "Still to get", hi: "Abhi milna baaki", mr: "अजून मिळायचे" },
  paidExtra: { en: "Received more than due", hi: "Banta se zyada mila", mr: "देयपेक्षा जास्त मिळाले" },
  fullyPaid: { en: "Fully paid", hi: "Poora mil gaya", mr: "पूर्ण मिळाले" },
  worked: { en: "Worked", hi: "Kaam kiya", mr: "काम केलं" },
  leave: { en: "Leave", hi: "Chutti", mr: "सुट्टी" },
  advance: { en: "Advance", hi: "Advance", mr: "उचल" },
  extra: { en: "Extra", hi: "Extra", mr: "एक्स्ट्रा" },
  days: { en: "days", hi: "din", mr: "दिवस" },
  amountFor: { en: "Amount (₹)", hi: "Kitne rupaye (₹)", mr: "किती रुपये (₹)" },
  next: { en: "Next", hi: "Aage", mr: "पुढे" },
  cancel: { en: "Cancel", hi: "Chhodo", mr: "रद्द" },
  demo: { en: "DEMO", hi: "DEMO", mr: "डेमो" },
  demoNote: { en: "Sample data, not counted with your real households.", hi: "Sample data — asli gharon ke hisaab mein nahi juda.", mr: "नमुना माहिती — खऱ्या घरांच्या हिशोबात धरलेली नाही." },
  removeDemo: { en: "Remove demo", hi: "Demo hatao", mr: "डेमो काढा" },
  tryDemo: { en: "Try a demo", hi: "Demo dekho", mr: "डेमो पाहा" },
  firstTitle: { en: "Add the first house you work at", hi: "Pehla ghar jodiye jahan aap kaam karti hain", mr: "तुम्ही काम करता ते पहिलं घर जोडा" },
  firstSay: { en: "Tap Speak and say: “Naya ghar, Mehta ji, chaar hazaar mahina”", hi: "Boliye dabakar kahiye: “Naya ghar, Mehta ji, chaar hazaar mahina”", mr: "बोला दाबून सांगा: “नवीन घर, मेहता जी, चार हजार महिना”" },
  orByHand: { en: "Or add it by hand:", hi: "Ya haath se likhiye:", mr: "किंवा हाताने लिहा:" },
  houseName: { en: "Name (e.g. Mehta ji)", hi: "Naam (jaise Mehta ji)", mr: "नाव (जसं मेहता जी)" },
  monthlyPay: { en: "Monthly pay (₹)", hi: "Mahine ki tankhwah (₹)", mr: "महिन्याचा पगार (₹)" },
  addHouse: { en: "＋ Add house", hi: "＋ Ghar jodo", mr: "＋ घर जोडा" },
  unconfirmed: { en: "Not confirmed yet (not counted)", hi: "Abhi pakki nahi (hisaab mein nahi)", mr: "अजून पक्की नाही (हिशोबात नाही)" },
  confirm: { en: "✓ Confirm", hi: "✓ Pakka", mr: "✓ पक्कं" },

  // ---- confirmation card
  checkEntry: { en: "Check before saving", hi: "Save karne se pehle dekhiye", mr: "जतन करण्याआधी तपासा" },
  confirmSave: { en: "✓ Confirm", hi: "✓ Haan, sahi", mr: "✓ हो, बरोबर" },
  correct: { en: "✏️ Correct", hi: "✏️ Badlo", mr: "✏️ बदला" },
  hearAgain: { en: "🔊 Hear again", hi: "🔊 Phir suno", mr: "🔊 पुन्हा ऐका" },
  saving: { en: "Saving…", hi: "Save ho raha hai…", mr: "जतन होत आहे…" },
  savedOk: { en: "Saved", hi: "Save ho gaya", mr: "जतन झालं" },
  saveFailed: { en: "Could not save. Your entry is still here — tap Confirm to try again.", hi: "Save nahi hua. Entry yahin hai — dobara ✓ dabaiye.", mr: "जतन झालं नाही. नोंद इथेच आहे — पुन्हा ✓ दाबा." },
  whatYouSaid: { en: "What you said", hi: "Aapne kya bola", mr: "तुम्ही काय बोललात" },
  today: { en: "Today", hi: "Aaj", mr: "आज" },
  yesterday: { en: "Yesterday", hi: "Kal", mr: "काल" },
  done: { en: "Done", hi: "Ho gaya", mr: "झालं" },
  house: { en: "House", hi: "Ghar", mr: "घर" },
  date: { en: "Date", hi: "Tareekh", mr: "तारीख" },
  type: { en: "What", hi: "Kya", mr: "काय" },
  chooseHouse: { en: "Choose the house", hi: "Ghar chuniye", mr: "घर निवडा" },
  missingAmount: { en: "Enter the amount", hi: "Rakam likhiye", mr: "रक्कम लिहा" },
  sayCorrection: { en: "🎤 Say the correction", hi: "🎤 Bolkar badlo", mr: "🎤 बोलून बदला" },

  // ---- voice status (always in words, not only colour or sound)
  voicePlaying: { en: "🔊 Reading it out…", hi: "🔊 Padh kar suna rahi hoon…", mr: "🔊 वाचून दाखवते आहे…" },
  voiceFailed: { en: "⚠️ The voice did not play. Check the entry on screen and tap Confirm or Correct.", hi: "⚠️ Awaaz nahi chali. Screen par entry dekhiye aur ✓ ya ✏️ dabaiye.", mr: "⚠️ आवाज वाजला नाही. स्क्रीनवर नोंद पाहा आणि ✓ किंवा ✏️ दाबा." },
  voiceNoVoice: { en: "⚠️ This phone has no voice for your language. Check the entry on screen. (Settings → Test voice has tips.)", hi: "⚠️ Is phone mein aapki bhasha ki awaaz nahi hai. Screen par entry dekhiye.", mr: "⚠️ या फोनमध्ये तुमच्या भाषेचा आवाज नाही. स्क्रीनवर नोंद पाहा." },
  voiceBlocked: { en: "⚠️ The phone blocked the voice. Tap 🔊 Hear again, or check the entry on screen.", hi: "⚠️ Phone ne awaaz rok di. 🔊 Phir suno dabaiye, ya screen par dekhiye.", mr: "⚠️ फोनने आवाज थांबवला. 🔊 पुन्हा ऐका दाबा, किंवा स्क्रीनवर पाहा." },
  voiceMuted: { en: "🔇 Voice is off. Check the entry on screen.", hi: "🔇 Awaaz band hai. Screen par entry dekhiye.", mr: "🔇 आवाज बंद आहे. स्क्रीनवर नोंद पाहा." },
  voiceUnsure: { en: "The phone started the voice but did not say it finished.", hi: "Awaaz shuru hui, khatam hone ki khabar nahi aayi.", mr: "आवाज सुरू झाला, संपल्याची खबर आली नाही." },
  voiceStopped: { en: "Voice stopped.", hi: "Awaaz rok di.", mr: "आवाज थांबवला." },

  // ---- microphone problems
  micDenied: { en: "🎤 The microphone is blocked. Allow the microphone for this app (or browser), or type instead.", hi: "🎤 Mic band hai. Is app (ya browser) ko mic ki anumati dijiye, ya likh kar bataiye.", mr: "🎤 माइक बंद आहे. या ॲपला (किंवा ब्राउझरला) माइकची परवानगी द्या, किंवा लिहून सांगा." },
  micNetwork: { en: "📶 Speaking needs internet right now. Use the house buttons below — anything you entered is kept.", hi: "📶 Bolne ke liye abhi internet chahiye. Neeche ghar ke button use kijiye — jo likha hai woh bacha hai.", mr: "📶 बोलण्यासाठी आत्ता इंटरनेट लागतं. खालची घराची बटणं वापरा — लिहिलेलं जपलं आहे." },
  micNone: { en: "🎤 Voice input is not available in this browser. Use the buttons or type.", hi: "🎤 Is browser mein bolkar likhna nahi chalta. Button ya type use kijiye.", mr: "🎤 या ब्राउझरमध्ये बोलून लिहिता येत नाही. बटणं किंवा टाइप वापरा." },
  micNoDevice: { en: "🎤 No microphone found. Use the buttons or type.", hi: "🎤 Mic nahi mila. Button ya type use kijiye.", mr: "🎤 माइक सापडला नाही. बटणं किंवा टाइप वापरा." },
  cloudSlow: { en: "📶 The voice service is slow. Try again, or use the buttons.", hi: "📶 Awaaz service dheemi hai. Phir koshish kijiye, ya button use kijiye.", mr: "📶 आवाज सेवा हळू आहे. पुन्हा प्रयत्न करा, किंवा बटणं वापरा." },
  offline: { en: "Offline — saving still works", hi: "Offline — save phir bhi hota hai", mr: "ऑफलाइन — जतन तरीही होतं" },

  // ---- test voice
  testVoice: { en: "🔊 Test voice", hi: "🔊 Awaaz check karo", mr: "🔊 आवाज तपासा" },
  testPlaying: { en: "Playing a test line…", hi: "Test line chal rahi hai…", mr: "चाचणी ओळ वाजते आहे…" },
  testReported: { en: "The phone says it played the line. Did you hear it?", hi: "Phone keh raha hai line chali. Kya aapne suna?", mr: "फोन म्हणतो ओळ वाजली. तुम्ही ऐकलं का?" },
  heardYes: { en: "Yes, I heard it", hi: "Haan, suna", mr: "हो, ऐकलं" },
  heardNo: { en: "No", hi: "Nahi", mr: "नाही" },
  heardThanks: { en: "Good — replies will be read out.", hi: "Theek hai — jawab padh kar sunaye jayenge.", mr: "छान — उत्तरं वाचून दाखवली जातील." },
  voiceTips: { en: "Turn up the media volume, check silent mode, or install a Hindi voice (Android: Settings → Text-to-speech → Google → Install voice data → Hindi). Entries still work from the screen.", hi: "Media volume badhaiye, silent mode dekhiye, ya Hindi awaaz install kijiye (Android: Settings → Text-to-speech → Google → Hindi). Screen se entry phir bhi chalti hai.", mr: "मीडिया आवाज वाढवा, सायलेंट मोड तपासा, किंवा हिंदी/मराठी आवाज इन्स्टॉल करा (Android: Settings → Text-to-speech → Google). स्क्रीनवरून नोंद तरीही चालते." },

  // ---- household page
  dueThisMonth: { en: "Due for the month", hi: "Mahine ka banta hai", mr: "महिन्याचे देय" },
  howCalculated: { en: "How this is calculated", hi: "Hisaab kaise bana", mr: "हिशोब कसा झाला" },
  addPayment: { en: "＋ Salary received", hi: "＋ Tankhwah mili", mr: "＋ पगार मिळाला" },
  paymentFor: { en: "Salary for", hi: "Kis mahine ki tankhwah", mr: "कोणत्या महिन्याचा पगार" },
  receivedOn: { en: "Received on", hi: "Kab mili", mr: "कधी मिळाला" },
  note: { en: "Note (optional)", hi: "Note (zaroori nahi)", mr: "टीप (ऐच्छिक)" },
  payments: { en: "Salary received", hi: "Mili tankhwah", mr: "मिळालेला पगार" },
  noPayments: { en: "No salary recorded for this month yet.", hi: "Is mahine ki tankhwah abhi likhi nahi.", mr: "या महिन्याचा पगार अजून लिहिला नाही." },
  paymentNotAdvance: { en: "A salary payment settles the month. An advance is money taken early and lowers what is due.", hi: "Tankhwah mahina chukati hai. Advance pehle liya paisa hai, woh banta kam karta hai.", mr: "पगार महिना चुकता करतो. उचल म्हणजे आधी घेतलेले पैसे, ते देय कमी करतात." },
  save: { en: "💾 Save", hi: "💾 Save", mr: "💾 जतन" },
  edit: { en: "✏️ Edit", hi: "✏️ Badlo", mr: "✏️ बदला" },
  delete: { en: "🗑️ Delete", hi: "🗑️ Hatao", mr: "🗑️ काढा" },
  restore: { en: "↩️ Restore", hi: "↩️ Wapas", mr: "↩️ परत" },
  hearTotal: { en: "🔊 Hear the total", hi: "🔊 Kitna hua? suno", mr: "🔊 किती झाले? ऐका" },
  share: { en: "📤 Share on WhatsApp", hi: "📤 WhatsApp par bhejo", mr: "📤 WhatsApp वर पाठवा" },
  copy: { en: "📋 Copy", hi: "📋 Copy", mr: "📋 कॉपी" },
  copied: { en: "✓ Copied", hi: "✓ Copy ho gaya", mr: "✓ कॉपी झालं" },
  shareCancelled: { en: "Not shared.", hi: "Nahi bheja.", mr: "पाठवलं नाही." },
  employerLang: { en: "Summary language", hi: "Summary ki bhasha", mr: "सारांशाची भाषा" },
  employerSummary: { en: "Summary for the employer", hi: "Malik ke liye summary", mr: "मालकांसाठी सारांश" },
  history: { en: "Entries", hi: "Entries", mr: "नोंदी" },
  addEntry: { en: "＋ Add entry", hi: "＋ Entry jodo", mr: "＋ नोंद जोडा" },
  noEntries: { en: "No entries yet.", hi: "Abhi koi entry nahi.", mr: "अजून नोंद नाही." },
  yourRecord: { en: "This is your record, not a legal calculation.", hi: "Yeh aapka record hai, kanooni hisaab nahi.", mr: "हा तुमचा रेकॉर्ड आहे, कायदेशीर हिशोब नाही." },
  notCounted: { en: "not confirmed — not counted", hi: "pakki nahi — hisaab mein nahi", mr: "पक्की नाही — हिशोबात नाही" },
  leaveDeduction: { en: "Leave deduction", hi: "Chutti katauti", mr: "सुट्टी कपात" },
  leaveAllowed: { en: "allowed", hi: "milti hain", mr: "मान्य" },
  payTerms: { en: "Pay terms for this month", hi: "Is mahine ki shartein", mr: "या महिन्याच्या अटी" },
  fromStart: { en: "from the start", hi: "shuru se", mr: "सुरुवातीपासून" },
  from: { en: "from", hi: "se", mr: "पासून" },
  changeTerms: { en: "Change pay or leave terms", hi: "Tankhwah / chutti badlo", mr: "पगार / सुट्टी बदला" },
  appliesFrom: { en: "New terms apply from", hi: "Nayi shartein kab se", mr: "नवीन अटी कधीपासून" },
  termsKeepPast: { en: "Months before this keep their old terms and totals.", hi: "Isse pehle ke mahine purani shartein aur hisaab rakhenge.", mr: "याआधीचे महिने जुन्या अटी आणि हिशोब ठेवतील." },
  allowedLeave: { en: "Leave days allowed", hi: "Kitni chutti milti hai", mr: "किती सुट्ट्या मान्य" },
  workingDays: { en: "Working days per month", hi: "Mahine mein kaam ke din", mr: "महिन्यातील कामाचे दिवस" },
  deductLeave: { en: "Deduct extra leave from pay", hi: "Zyada chutti ka paisa kaato", mr: "जास्त सुट्टीचे पैसे कापा" },
  leaveShown: { en: "leave shown, not deducted", hi: "chutti dikhai, kaati nahi", mr: "सुट्टी दाखवली, कापली नाही" },
  leaveDeducted: { en: "extra leave deducted", hi: "zyada chutti kaati", mr: "जास्त सुट्टी कापली" },
  perMonth: { en: "/month", hi: "/mahina", mr: "/महिना" },
  olderMonths: { en: "Use ◀ ▶ to see other months.", hi: "Doosre mahine ◀ ▶ se dekhiye.", mr: "इतर महिने ◀ ▶ ने पाहा." },
  notFound: { en: "House not found.", hi: "Ghar nahi mila.", mr: "घर सापडलं नाही." },

  // ---- settings
  settingsTitle: { en: "⚙️ Settings", hi: "⚙️ Settings", mr: "⚙️ सेटिंग्ज" },
  language: { en: "🗣️ Language", hi: "🗣️ Bhasha", mr: "🗣️ भाषा" },
  yourName: { en: "Your name (shown in the employer summary)", hi: "Aapka naam (malik ki summary mein)", mr: "तुमचं नाव (मालकांच्या सारांशात)" },
  voiceCheck: { en: "Voice replies", hi: "Awaaz mein jawab", mr: "आवाजात उत्तर" },
  householdsTitle: { en: "🏠 Households", hi: "🏠 Ghar", mr: "🏠 घरं" },
  aliases: { en: "Other spellings (comma separated)", hi: "Doosri spelling (comma se)", mr: "इतर स्पेलिंग (स्वल्पविरामाने)" },
  removeHouse: { en: "Remove household", hi: "Ghar hatao", mr: "घर काढा" },
  removeHouseAsk: { en: "Remove this household? Its entries stay in the backup file.", hi: "Yeh ghar hatayein? Entries backup file mein rahengi.", mr: "हे घर काढायचं? नोंदी बॅकअप फाइलमध्ये राहतील." },
  dataTitle: { en: "🧰 Backup", hi: "🧰 Backup", mr: "🧰 बॅकअप" },
  exportBtn: { en: "⬇️ Export backup", hi: "⬇️ Backup nikalo", mr: "⬇️ बॅकअप घ्या" },
  restoreBtn: { en: "⬆️ Restore backup", hi: "⬆️ Backup wapas lao", mr: "⬆️ बॅकअप परत आणा" },
  backupExplain: { en: "The backup file holds your households, entries and salary payments. API keys are never included.", hi: "Backup file mein ghar, entries aur tankhwah hoti hai. API keys kabhi nahi.", mr: "बॅकअप फाइलमध्ये घरं, नोंदी आणि पगार असतात. API keys कधीच नसतात." },
  restoreWill: { en: "This will add:", hi: "Isse judega:", mr: "यातून जोडलं जाईल:" },
  restoreKeep: { en: "Records already on this phone stay exactly as they are; nothing is deleted. Restoring the same file again adds nothing.", hi: "Phone par pehle se jo hai woh waisa hi rahega; kuch nahi hatega. Wahi file dobara lane se kuch nahi judega.", mr: "फोनवर आधीपासून असलेलं तसंच राहील; काहीही काढलं जाणार नाही. तीच फाइल पुन्हा आणल्यास काही जोडलं जाणार नाही." },
  restoreGo: { en: "Add these records", hi: "Yeh jodo", mr: "हे जोडा" },
  restoreDone: { en: "Backup restored.", hi: "Backup wapas aa gaya.", mr: "बॅकअप परत आला." },
  restoreBad: { en: "This file is not a Mera Hisaab backup (or it is from a newer version). Nothing was changed.", hi: "Yeh Mera Hisaab ki backup file nahi hai (ya nayi version ki hai). Kuch nahi badla.", mr: "ही Mera Hisaab ची बॅकअप फाइल नाही (किंवा नवीन आवृत्तीची आहे). काहीही बदललं नाही." },
  restoreFailed: { en: "Restore failed. Your diary was not changed.", hi: "Backup nahi aaya. Aapka hisaab nahi badla.", mr: "बॅकअप आला नाही. तुमचा हिशोब बदलला नाही." },
  alreadyHere: { en: "already here", hi: "pehle se hain", mr: "आधीपासून आहेत" },
  housesN: { en: "households", hi: "ghar", mr: "घरं" },
  entriesN: { en: "entries", hi: "entries", mr: "नोंदी" },
  paymentsN: { en: "salary payments", hi: "tankhwah", mr: "पगार नोंदी" },
  reset: { en: "🗑️ Delete everything", hi: "🗑️ Sab mitao", mr: "🗑️ सगळं पुसा" },
  resetAsk: { en: "Delete ALL entries, payments and households on this phone? Export a backup first.", hi: "Is phone ki SAARI entries, tankhwah aur ghar mitayein? Pehle backup nikaal lijiye.", mr: "या फोनवरील सगळ्या नोंदी, पगार आणि घरं पुसायची? आधी बॅकअप घ्या." },
  advanced: { en: "Advanced (for helpers)", hi: "Advanced (madad karne walon ke liye)", mr: "प्रगत (मदतनीसांसाठी)" },
  keysTitle: { en: "Optional cloud speech", hi: "Cloud awaaz (zaroori nahi)", mr: "क्लाउड आवाज (ऐच्छिक)" },
  keysExplain: {
    en: "The app works fully without these keys. A key you enter is stored only on this phone and is never put in a backup. With a Sarvam key, each spoken turn's audio clip (with your household names, so they are heard correctly) and each reply's text are sent to Sarvam (api.sarvam.ai), and so are sentences the app could not understand (with your household names). Spoken replies are kept on this phone so the same sentence is not fetched again. An Anthropic key is only used when there is no Sarvam key, for those same sentences. Without keys, Chrome's own speech recognition is used, which sends your voice to Google to turn it into text.",
    hi: "App in keys ke bina poori chalti hai. Key sirf is phone par rehti hai, backup mein nahi jaati. Sarvam key se har boli hui baat ki audio (ghar ke naam ke saath, taaki naam sahi sune) aur har jawab ka text Sarvam (api.sarvam.ai) ko jaata hai, aur woh vakya bhi jo app samajh nahi payi (ghar ke naam ke saath). Bole gaye jawab is phone par rakhe jaate hain, taaki wahi vakya dobara na mangana pade. Anthropic key tabhi chalti hai jab Sarvam key na ho. Bina key ke Chrome ki apni awaaz-pehchaan chalti hai, jo awaaz Google ko bhejti hai.",
    mr: "ॲप या keys शिवाय पूर्ण चालतं. Key फक्त या फोनवर राहते, बॅकअपमध्ये जात नाही. Sarvam key ने प्रत्येक बोललेल्या वाक्याचा ऑडिओ (घरांच्या नावांसह, म्हणजे नावं बरोबर ऐकू येतील) आणि प्रत्येक उत्तराचा मजकूर Sarvam (api.sarvam.ai) कडे जातो, आणि ॲपला न समजलेली वाक्यंही (घरांच्या नावांसह). बोललेली उत्तरं या फोनवर ठेवली जातात, म्हणजे तेच वाक्य पुन्हा मागवावं लागत नाही. Anthropic key फक्त Sarvam key नसताना वापरली जाते. Key नसताना Chrome ची आवाज-ओळख वापरली जाते, जी आवाज Google कडे पाठवते.",
  },
  saveKeys: { en: "Save keys", hi: "Keys save karo", mr: "Keys जतन करा" },
  saved: { en: "Saved", hi: "Save ho gaya", mr: "जतन झालं" },
  diagnostics: { en: "Diagnostics", hi: "Jaanch", mr: "तपासणी" },
  bench: { en: "🧪 Parser test bench", hi: "🧪 Parser test bench", mr: "🧪 Parser test bench" },
  demoData: { en: "Demo data", hi: "Demo data", mr: "डेमो माहिती" },

  // ---- onboarding
  chooseSpoken: { en: "Which language will you speak?", hi: "Aap kis bhasha mein bolengi?", mr: "तुम्ही कोणत्या भाषेत बोलणार?" },
  chooseScreen: { en: "Which language should the screen show?", hi: "Screen par kaunsi bhasha?", mr: "स्क्रीनवर कोणती भाषा?" },
  start: { en: "Start", hi: "Shuru karo", mr: "सुरू करा" },
  noAccount: { en: "🚫 No account or login", hi: "🚫 Koi account ya login nahi", mr: "🚫 खाते किंवा लॉगिन नाही" },
  needsNet: { en: "🎙️ Speaking needs internet; buttons and saving work offline", hi: "🎙️ Bolne ke liye internet chahiye; button aur save offline bhi chalte hain", mr: "🎙️ बोलण्यासाठी इंटरनेट लागतं; बटणं आणि जतन ऑफलाइनही चालतात" },
} satisfies Record<string, Tr>;

export type StrKey = keyof typeof S;
/** Label in the current screen language. (The second argument is accepted for older call sites and ignored.) */
export function t(key: StrKey, _spoken?: Lang): string {
  return S[key][ui];
}
export function tIn(key: StrKey, l: ScreenLang): string {
  return S[key][l];
}

/** Inline label in the current screen language, for screen-specific strings: tr({ en, hi, mr }). */
export function tr(o: { en: string; hi: string; mr: string }): string {
  return o[ui];
}
