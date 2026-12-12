// plan.md Phase 3 — voice commands, so every interaction works by speech alone.
// Confirm / correct / cancel stay in the conversation (they depend on the open draft). These commands are
// whole short utterances, so "phir se" inside a longer sentence is never mistaken for "repeat".
import { normalize } from "./normalize";
import type { Household, ScreenLang } from "./types";
import { findParty } from "./assistant";

export type Destination = "assistant" | "records" | "people" | "overview" | "settings" | "profiles" | "work" | "language" | "account" | "pod" | "menu";

export type Command =
  | { kind: "replay" }
  | { kind: "detail" }
  | { kind: "mute" }
  | { kind: "unmute" }
  | { kind: "end" } // "bas": end the hands-free session (a draft on screen is kept)
  | { kind: "pause" } // "ruko", "ek minute": someone needs her; stop listening, keep everything
  | { kind: "continue" } // "aur ek": keep the session open for the next entry
  | { kind: "help" }
  | { kind: "greeting"; thanks: boolean } // "hello", "kaise ho", "thank you": a friendly answer, never a lookup
  | { kind: "language"; lang: ScreenLang }
  | { kind: "navigate"; to: Destination; partyId?: string; partyName?: string }
  | { kind: "xray"; on: boolean } // "x-ray chalu" / "x-ray band": show how each sentence was checked
  | { kind: "add_profile" } // "naya profile banao": a new profile for another kind of work
  | { kind: "undo" } // "undo", "galat hai", "hata do": take back the last save
  | { kind: "delete_all" }; // "sab delete kar do": never done by voice

const P = (s: string) => s.split("|").map((w) => normalize(w)).filter(Boolean);
const REPLAY = P("phir se bolo|phir se|phir bolo|dobara bolo|dobara|ek baar aur|repeat|say again|again|say that again|pardon|फिर से बोलो|फिर से|दोबारा|दोबारा बोलो|पुन्हा सांग|पुन्हा सांगा|पुन्हा बोला|परत सांगा|ಮತ್ತೆ ಹೇಳಿ|ಇನ್ನೊಮ್ಮೆ ಹೇಳಿ|ಇನ್ನೊಮ್ಮೆ|மறுபடி சொல்லு|மறுபடியும் சொல்லுங்க|மறுபடியும்|மళ్ళీ చెప్పు|మళ్ళీ చెప్పండి|ఇంకోసారి");
const DETAIL = P("aur batao|aur bataiye|aur bolo|detail|details|sab batao|poora batao|pura batao|vistaar se|tell me more|more detail|more details|breakdown|और बताओ|और बताइए|पूरा बताओ|विस्तार से|आणखी सांगा|सविस्तर सांगा|तपशील|ಇನ್ನಷ್ಟು ಹೇಳಿ|ವಿವರ|ವಿವರವಾಗಿ|இன்னும் சொல்லுங்க|விவரம்|விவரமா|ఇంకా చెప్పండి|వివరాలు|వివరంగా");
const MUTE = P("chup|chup raho|chup ho jao|awaaz band|awaaz band karo|aawaz band|mute|stop talking|be quiet|quiet|चुप|चुप रहो|आवाज़ बंद|आवाज बंद|आवाज बंद कर|गप्प बस|शांत|ಧ್ವನಿ ಆಫ್|ಸುಮ್ಮನಿರು|ಮಾತು ನಿಲ್ಲಿಸು|குரல் ஆஃப்|பேசாதே|அமைதி|గొంతు ఆఫ్|మాట్లాడకు|నిశ్శబ్దం");
const UNMUTE = P("awaaz chalu|awaaz chalu karo|aawaz chalu|bolo|unmute|speak again|turn voice on|voice on|आवाज़ चालू|आवाज चालू|आवाज चालू कर|बोला|ಧ್ವನಿ ಆನ್|ಮಾತಾಡು|குரல் ஆன்|பேசு|గొంతు ఆన్|మాట్లాడు");
const END = P("bas|bas karo|bas itna|bas ho gaya|band karo|that's all|thats all|that is all|stop listening|done for now|बस|बस करो|बस इतना|बंद करो|पुरे|पुरे झाले|संपले|थांब|ಸಾಕು|ಸಾಕು ನಿಲ್ಲಿಸು|ಮುಗೀತು|போதும்|போதும் நிறுத்து|முடிஞ்சது|చాలు|చాలు ఆపు|అయిపోయింది");
const PAUSE = P("ruko|ruk jao|ruko zara|zara ruko|thoda ruko|ek minute|ek min|ek second|ek sec|ek minute ruko|do minute|baad mein|baad me|abhi nahi|wait|wait a minute|hold on|one minute|one second|रुको|रुक जाओ|ज़रा रुको|जरा रुको|थोड़ा रुको|एक मिनट|एक सेकंड|बाद में|अभी नहीं|थांबा|जरा थांबा|थांब जरा|एक मिनिट|नंतर|ಸ್ವಲ್ಪ ನಿಲ್ಲಿ|ಒಂದು ನಿಮಿಷ|ತಾಳಿ|ಇರಿ|கொஞ்சம் இருங்க|ஒரு நிமிஷம்|இருங்க|ఒక్క నిమిషం|ఆగండి|కాసేపు ఆగు");
const CONTINUE = P("aur ek|ek aur entry|aur likhna hai|haan aur ek|next|one more entry|और एक|एक और एंट्री|आणखी एक नोंद|ಇನ್ನೊಂದು|ಇನ್ನೊಂದು ನಮೂದು|இன்னொன்று|இன்னொரு பதிவு|ఇంకొకటి|ఇంకో నమోదు");
const HELP = P("help|madad|madad karo|kya bolu|kya bol sakti hoon|kya bol sakta hoon|kya bolna hai|what can i say|how does this work|मदद|क्या बोलूं|क्या बोल सकती हूँ|मदत|काय बोलू|काय बोलू शकते|ಸಹಾಯ|ಏನು ಹೇಳಲಿ|ಹೆಲ್ಪ್|உதவி|என்ன சொல்லணும்|ஹெல்ப்|సహాయం|ఏం చెప్పాలి|హెల్ప్");
// A greeting is a short sentence made only of these words, with at least one GREET_CORE word in it.
const GREET_CORE = new Set(P("good morning|good evening|good afternoon|good night|suprabhat|सुप्रभात|hi|hii|hello|helo|hallo|hey|namaste|namastey|namaskar|namaskaar|namaskara|namaskaram|vanakkam|salaam|salam|kaise|kaisi|kaisa|haal|how|thank|thanks|thankyou|shukriya|dhanyavaad|dhanyavad|dhanyawad|dhanyawaad|नमस्ते|नमस्कार|हेलो|हैलो|हाय|कैसे|कैसी|हाल|धन्यवाद|शुक्रिया|थैंक्यू|ಹಲೋ|ನಮಸ್ಕಾರ|ಹೇಗಿದ್ದೀರಾ|ಹೇಗಿದ್ದೀರಿ|ಧನ್ಯವಾದ|ಧನ್ಯವಾದಗಳು|வணக்கம்|ஹலோ|எப்படி|நன்றி|నమస్కారం|నమస్తే|హలో|ఎలా|ధన్యవాదాలు|థాంక్స్").flatMap((w) => w.split(" ")).filter((w) => w !== "good"));
const GREET_WORDS = new Set([...GREET_CORE, ...P("ji|jee|didi|bhaiya|bhai|madam|sir|aap|ap|tum|tu|ho|hain|hai|hoon|ho aap|kya|kaa|chal|raha|rahi|rahe|theek|thik|are|you|u|doing|good|morning|evening|afternoon|night|very|much|so|ok|okay|bahut|bohot|jai|shri|ram|krishna|hare|sab|badhiya|बढ़िया|जी|दीदी|भैया|आप|तुम|हो|हैं|है|क्या|चल|रहा|रही|ठीक|बहुत|सब|सुप्रभात|ಹೇಗಿದ್ದೀರ|ಚೆನ್ನಾಗಿದ್ದೀರಾ|ಹೇಗೆ|ಇದ್ದೀರಾ|ಅಕ್ಕ|ಅಣ್ಣ|ಇருக்கீங்க|இருக்கீங்களா|எப்படி|அக்கா|அண்ணா|ఉన్నారు|ఎలా ఉన్నారు|బాగున్నారా|అక్క|అన్న|గారు").flatMap((w) => w.split(" "))]);
const THANKS = new Set(P("thank|thanks|thankyou|shukriya|dhanyavaad|dhanyavad|dhanyawad|dhanyawaad|धन्यवाद|शुक्रिया|थैंक्यू|ಧನ್ಯವಾದ|ಧನ್ಯವಾದಗಳು|நன்றி|ధన్యవాదాలు|థాంక్స్"));
export function greetingOf(text: string): { thanks: boolean } | null {
  const tokens = normalize(text).split(" ").filter(Boolean);
  if (!tokens.length || tokens.length > 7) return null;
  if (!tokens.every((t) => GREET_WORDS.has(t)) || !tokens.some((t) => GREET_CORE.has(t))) return null;
  if (tokens.includes("how") && !tokens.includes("you") && !tokens.includes("u")) return null; // "how" alone is a question
  return { thanks: tokens.some((t) => THANKS.has(t)) };
}
const LANG: [ScreenLang, string[]][] = [
  ["mr", P("marathi mein bolo|marathi me bolo|marathi mein|marathi me|marathi please|speak marathi|in marathi|मराठी में बोलो|मराठी में|मराठीत बोला|मराठीत|मराठी बोला")],
  ["hi", P("hindi mein bolo|hindi me bolo|hindi mein|hindi me|hindi please|speak hindi|in hindi|हिंदी में बोलो|हिंदी में|हिंदीत बोला|हिंदीत")],
  ["kn", P("kannada mein bolo|kannada me bolo|kannada please|speak kannada|in kannada|kannadalli maatadi|kannadalli maatadu|ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡಿ|ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ|ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡು|ಕನ್ನಡದಲ್ಲಿ ಹೇಳು|ಕನ್ನಡದಲ್ಲಿ|ಕನ್ನಡ|कन्नड़ में बोलो|कन्नड़ में")],
  ["ta", P("tamil mein bolo|tamil me bolo|tamil please|speak tamil|in tamil|tamil la pesu|tamil le pesu|tamilil pesu|தமிழில் பேசு|தமிழில் பேசுங்கள்|தமிழ்ல பேசுங்க|தமிழ்ல பேசு|தமிழில் பேசுங்க|தமிழ்ல|தமிழில்|தமிழ்|तमिल में बोलो|तमिल में")],
  ["te", P("telugu mein bolo|telugu me bolo|telugu please|speak telugu|in telugu|telugulo matladu|telugu lo matladu|తెలుగులో మాట్లాడండి|తెలుగులో మాట్లాడు|తెలుగులో చెప్పు|తెలుగులో|తెలుగు|तेलुगु में बोलो|तेलुगु में")],
  ["en", P("english mein bolo|english me bolo|english mein|english me|english please|speak english|in english|इंग्लिश में|अंग्रेज़ी में|इंग्रजीत बोला|इंग्रजीत|ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ|ಇಂಗ್ಲಿಷ್ ನಲ್ಲಿ|ஆங்கிலத்தில்|இங்கிலீஷ்ல|ఇంగ్లీష్‌లో|ఇంగ్లీషులో")],
];
const NAV: [Destination, string[]][] = [
  ["records", P("records dikhao|record dikhao|records kholo|entries dikhao|sab entries|show records|open records|records|नोंदी दाखवा|नोंदी उघडा|रिकॉर्ड दिखाओ|रिकॉर्ड्स दिखाओ|एंट्री दिखाओ|ದಾಖಲೆ ತೋರಿಸು|ದಾಖಲೆಗಳು|ದಾಖಲೆ|பதிவுகளைக் காட்டு|பதிவுகள்|பதிவு காட்டு|రికార్డులు చూపించు|రికార్డులు|రికార్డు")],
  ["overview", P("overview|overview dikhao|saransh|saransh dikhao|show overview|open overview|summary dikhao|आढावा|आढावा दाखवा|सारांश|सारांश दिखाओ|ಸಾರಾಂಶ|ಸಾರಾಂಶ ತೋರಿಸು|சுருக்கம்|சுருக்கம் காட்டு|సారాంశం|సారాంశం చూపించు")],
  ["people", P("log dikhao|logon ko dikhao|ghar dikhao|sab ghar|people|show people|people and jobs|log aur kaam|लोक दाखवा|घर दिखाओ|लोग दिखाओ|ಮನೆಗಳು|ಜನರು|ಮನೆಗಳನ್ನು ತೋರಿಸು|வீடுகள்|ஆட்கள்|வீடுகளைக் காட்டு|ఇళ్ళు|వ్యక్తులు|ఇళ్ళు చూపించు")],
  ["settings", P("settings|settings kholo|open settings|सेटिंग्ज|सेटिंग्स|सेटिंग्ज उघडा|ಸೆಟ್ಟಿಂಗ್|ಸೆಟ್ಟಿಂಗ್‌ಗಳು|ಸೆಟ್ಟಿಂಗ್ಸ್|அமைப்புகள்|செட்டிங்ஸ்|సెట్టింగ్‌లు|సెట్టింగ్స్")],
  ["profiles", P("profile badlo|profile badal do|profile change karo|profiles dikhao|profile dikhao|profiles kholo|profile kholo|switch profile|change profile|profiles|profile|प्रोफाइल बदलो|प्रोफ़ाइल बदलो|प्रोफाइल दिखाओ|प्रोफ़ाइल दिखाओ|प्रोफाइल बदला|प्रोफाइल दाखवा|ಪ್ರೊಫೈಲ್ ಬದಲಿಸಿ|ಪ್ರೊಫೈಲ್ ತೋರಿಸು|ಪ್ರೊಫೈಲ್|சுயவிவரம் மாற்று|சுயவிவரம்|ప్రొఫైల్ మార్చు|ప్రొఫైల్")],
  ["work", P("mera kaam|mera kaam dikhao|kaam badlo|my work|change work|मेरा काम|मेरा काम दिखाओ|माझे काम|ನನ್ನ ಕೆಲಸ|என் வேலை|నా పని")],
  ["language", P("bhasha badlo|language badlo|change language|screen language|bhasha|भाषा बदलो|भाषा बदला|ಭಾಷೆ ಬದಲಿಸಿ|மொழி மாற்று|భాష మార్చు")],
  ["account", P("account|account kholo|my account|login|log in|online copy|अकाउंट|अकाउंट खोलो|खाते उघडा|ಖಾತೆ ತೆರೆ|கணக்கைத் திற|ఖాతా తెరువు")],
  ["pod", P("echo pod|pod|pod kholo|bluetooth mic|पॉड|इको पॉड|ಪಾಡ್|பாட்|పాడ్")],
  ["menu", P("menu|menu kholo|more options|aur options|मेन्यू|मेनू|ಮೆನು|மெனு|మెనూ")],
  ["assistant", P("home|ghar wapas|wapas jao|go back home|assistant|main screen|सहाय्यक|होम|वापस जाओ|मागे जा|ಮುಖಪುಟ|ಹಿಂದೆ ಹೋಗು|முகப்பு|பின்னால் போ|హోమ్|వెనక్కి వెళ్ళు")],
];
const UNDO = P("undo|undo karo|undo kar do|undo kijiye|galat hai|galat ho gaya|galat likha|galat likh diya|wo galat hai|woh galat hai|wapas lo|wapas le lo|hata do|hatao|pichla hatao|pichli entry hatao|last wala hatao|last entry hatao|cancel last|remove last|delete last|undo last|that's wrong|thats wrong|that is wrong|गलत है|गलत हो गया|गलत लिखा|गलत लिख दिया|वापस लो|हटा दो|हटाओ|पिछला हटाओ|पिछली एंट्री हटाओ|चूक आहे|चुकले|चुकीचे आहे|काढून टाका|शेवटची नोंद काढा|ರದ್ದು|ರದ್ದು ಮಾಡಿ|ತಪ್ಪಾಗಿದೆ|ತಪ್ಪು|ತೆಗೆದುಹಾಕಿ|ಕೊನೆಯದು ತೆಗೆ|செயல்தவிர்|தப்பு|தவறு|தப்பா போச்சு|நீக்கு|கடைசியை நீக்கு|రద్దు|రద్దు చేయి|తప్పు|తప్పైంది|తీసేయి|చివరిది తీసేయి");
const DELETE_ALL = P("sab delete kar do|sab delete karo|sab kuch delete kar do|sab mita do|sab kuch mita do|sab hata do|saara data delete karo|saari entry delete karo|delete everything|delete all|erase everything|delete all data|सब डिलीट कर दो|सब कुछ डिलीट कर दो|सब मिटा दो|सब कुछ मिटा दो|सब हटा दो|सगळे डिलीट करा|सगळे पुसा|सगळे काढा|ಎಲ್ಲಾ ಅಳಿಸು|ಎಲ್ಲಾ ಡಿಲೀಟ್ ಮಾಡಿ|ಎಲ್ಲವನ್ನೂ ಅಳಿಸಿ|எல்லாம் அழி|எல்லாவற்றையும் நீக்கு|எல்லாம் டெலீட் பண்ணு|అన్నీ తొలగించు|అన్నీ డిలీట్ చేయి|మొత్తం తీసేయి");
const XRAY_ON = P("xray on|x ray on|xray chalu|x ray chalu|xray chalu karo|x ray chalu karo|show xray|xray dikhao|x ray dikhao|एक्सरे चालू|एक्स रे चालू|ಎಕ್ಸ್ ರೇ ಆನ್|எக்ஸ் ரே ஆன்|ఎక్స్ రే ఆన్");
const XRAY_OFF = P("xray off|x ray off|xray band|x ray band|xray band karo|x ray band karo|hide xray|एक्सरे बंद|एक्स रे बंद|ಎಕ್ಸ್ ರೇ ಆಫ್|எக்ஸ் ரே ஆஃப்|ఎక్స్ రే ఆఫ్");
const ADD_PROFILE = P("naya profile|naya profile banao|naya profile bana do|new profile|add profile|add a profile|create profile|profile banao|profile bana do|doosra profile banao|नया प्रोफाइल|नया प्रोफ़ाइल|नया प्रोफाइल बनाओ|नया प्रोफ़ाइल बनाओ|प्रोफाइल बनाओ|नवीन प्रोफाइल|ಹೊಸ ಪ್ರೊಫೈಲ್|புதிய சுயவிவரம்|కొత్త ప్రొఫైల్");
const OPEN = P("kholo|khol do|dikhao|open|show|उघडा|दाखवा|खोलो|दिखाओ|ತೆರೆ|ತೆರೆಯಿರಿ|ತೋರಿಸು|ತೋರಿಸಿ|திற|திறங்க|காட்டு|காட்டுங்க|తెరువు|తెరవండి|చూపించు|చూపించండి");

function whole(n: string, words: string[]): boolean {
  return words.includes(n);
}

/** A whole-utterance command, or null. `parties` lets "Sharma ji kholo" open that person. */
export function parseCommand(text: string, parties: Household[] = []): Command | null {
  const n = normalize(text);
  if (!n) return null;
  const tokens = n.split(" ");
  if (tokens.length > 5) return null; // commands are short; longer sentences are requests
  if (whole(n, REPLAY)) return { kind: "replay" };
  if (whole(n, DETAIL)) return { kind: "detail" };
  if (whole(n, MUTE)) return { kind: "mute" };
  if (whole(n, UNMUTE)) return { kind: "unmute" };
  if (whole(n, PAUSE)) return { kind: "pause" };
  if (whole(n, END)) return { kind: "end" };
  if (whole(n, CONTINUE)) return { kind: "continue" };
  if (whole(n, HELP)) return { kind: "help" };
  if (whole(n, UNDO)) return { kind: "undo" };
  if (whole(n, XRAY_ON)) return { kind: "xray", on: true };
  if (whole(n, XRAY_OFF)) return { kind: "xray", on: false };
  if (whole(n, DELETE_ALL)) return { kind: "delete_all" };
  if (whole(n, ADD_PROFILE)) return { kind: "add_profile" };
  const greet = greetingOf(text);
  if (greet) return { kind: "greeting", thanks: greet.thanks };
  for (const [lang, words] of LANG) if (whole(n, words)) return { kind: "language", lang };
  for (const [to, words] of NAV) if (whole(n, words)) return { kind: "navigate", to };
  // "Sharma ji kholo", "open Ramesh bhai", "रमेश भाऊ दाखवा"
  if (tokens.some((t) => OPEN.includes(t))) {
    const filler = new Set([...OPEN, ...P("ka|ki|ke|page|ko|ka page|का|की|के|चा|ची|चे|पेज")]);
    const rest = text.split(/\s+/).filter((w) => !filler.has(normalize(w))).join(" ").trim();
    const hit = rest ? findParty(rest, parties) : null;
    if (hit) return { kind: "navigate", to: "people", partyId: hit.id, partyName: hit.name };
  }
  return null;
}
