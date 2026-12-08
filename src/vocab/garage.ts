// Future persona (PRD "Ravi, garage mechanic") - proves the vocabulary swap.
// Not wired into the MVP UI; the parser accepts any Vocabulary, and
// src/lib/parser.test.ts runs a garage sentence through the same code.
import type { Vocabulary } from "./domestic";

export const GARAGE: Vocabulary = {
  persona: "garage",
  tasks: [
    { id: "service", icon: "🔧", label: { en: "Service", hi: "सर्विस", mr: "सर्व्हिस", kn: "ಸರ್ವೀಸ್", ta: "சர்வீஸ்", te: "సర్వీస్", roman: "service" }, words: ["service", "servicing", "सर्विस", "सर्व्हिस"] },
    { id: "puncture", icon: "🛞", label: { en: "Puncture", hi: "पंचर", mr: "पंक्चर", kn: "ಪಂಕ್ಚರ್", ta: "பஞ்சர்", te: "పంక్చర్", roman: "puncture" }, words: ["puncture", "panchar", "पंचर", "पंक्चर"] },
    { id: "oil", icon: "🛢️", label: { en: "Oil change", hi: "ऑयल", mr: "ऑईल", kn: "ಆಯಿಲ್ ಬದಲಾವಣೆ", ta: "ஆயில் மாற்றம்", te: "ఆయిల్ మార్పు", roman: "oil" }, words: ["oil", "ऑयल", "ऑईल", "तेल", "tel"] },
    { id: "brake", icon: "🛑", label: { en: "Brakes", hi: "ब्रेक", mr: "ब्रेक", kn: "ಬ್ರೇಕ್", ta: "பிரேக்", te: "బ్రేకులు", roman: "brake" }, words: ["brake", "break", "ब्रेक"] },
  ],
};
