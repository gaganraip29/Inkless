// Persona vocabulary: DOMESTIC WORKER.
// The PRD's extensibility promise: "a garage or tailor persona can be added by
// swapping the task vocabulary, not the code". Everything persona-specific
// (task words, icons, labels) lives in this one file; see ./garage.ts for a
// second persona built on the same shape.

export interface TaskDef {
  id: string;
  icon: string;
  label: { en: string; hi: string; mr: string; kn: string; ta: string; te: string; roman: string };
  /** Spoken forms in Latin, Devanagari, Kannada, Tamil and Telugu script, lower-case. Multi-word allowed.
   *  A Kannada/Tamil/Telugu form also matches with an ending added ("ಗುಡಿಸ" = ಗುಡಿಸಿದೆ, ಗುಡಿಸುವುದು). */
  words: string[];
}

export interface Vocabulary {
  persona: string;
  tasks: TaskDef[];
}

export const DOMESTIC: Vocabulary = {
  persona: "domestic",
  tasks: [
    {
      id: "jhaadu",
      icon: "🧹",
      label: { en: "Sweeping", hi: "झाड़ू", mr: "झाडू", kn: "ಕಸ ಗುಡಿಸುವುದು", ta: "பெருக்குதல்", te: "ఊడ్చడం", roman: "jhaadu" },
      words: ["jhaadu", "jhadu", "jhaddu", "jharu", "jhaaru", "jhaad", "jhad", "jhaarhu", "झाड़ू", "झाडू", "झाड़ु", "झाडु", "झाड", "sweeping", "sweep", "safai", "सफाई", "saaf", "साफ", "ಕಸ", "ಗುಡಿಸ", "ಕಸ ಗುಡಿಸು", "ಕಸಗುಡಿಸ", "பெருக்க", "பெருக்கு", "குப்பை", "ఊడ్చ", "ఊడ్పు", "చీపురు"],
    },
    {
      id: "pocha",
      icon: "🪣",
      label: { en: "Mopping", hi: "पोछा", mr: "फरशी", kn: "ನೆಲ ಒರೆಸುವುದು", ta: "தரை துடைத்தல்", te: "తుడవడం", roman: "pocha" },
      words: ["pocha", "pochha", "pochaa", "ponchha", "poncha", "पोछा", "पोंछा", "पोचा", "फरशी", "farshi", "pharshi", "laadi", "लादी", "mopping", "mop", "ಒರೆಸ", "ನೆಲ ಒರೆಸು", "ಮಾಪ್", "துடை", "தரை துடை", "மாப்", "తుడి", "తుడవ", "మాప్"],
    },
    {
      id: "bartan",
      icon: "🍽️",
      label: { en: "Dishes", hi: "बर्तन", mr: "भांडी", kn: "ಪಾತ್ರೆ", ta: "பாத்திரம்", te: "గిన్నెలు", roman: "bartan" },
      words: ["bartan", "bartun", "bartaan", "bartn", "बर्तन", "बरतन", "bhandi", "bhaandi", "bhande", "भांडी", "भांडे", "भांड्या", "dishes", "utensils", "bhaande", "ಪಾತ್ರೆ", "ಮುಸುರೆ", "பாத்திர", "பாத்ரம்", "గిన్నె", "అంట్లు"],
    },
    {
      id: "khana",
      icon: "🍳",
      label: { en: "Cooking", hi: "खाना", mr: "जेवण", kn: "ಅಡುಗೆ", ta: "சமையல்", te: "వంట", roman: "khana" },
      words: ["khana", "khaana", "khaanaa", "खाना", "रसोई", "rasoi", "jevan", "jewan", "जेवण", "स्वयंपाक", "swayampak", "cooking", "cook", "roti", "रोटी", "chapati", "चपाती", "पोळ्या", "polya", "nashta", "नाश्ता", "ಅಡುಗೆ", "ಅಡಿಗೆ", "ಅಡಿಗೆ ಕೆಲಸ", "சமையல்", "சமைச்ச", "சமைத்த", "వంట", "వండ"],
    },
    {
      id: "kapde",
      icon: "👕",
      label: { en: "Laundry", hi: "कपड़े", mr: "कपडे", kn: "ಬಟ್ಟೆ ಒಗೆಯುವುದು", ta: "துணி துவைத்தல்", te: "బట్టలు ఉతకడం", roman: "kapde" },
      words: ["kapde", "kapda", "kapre", "kapdey", "कपड़े", "कपडे", "कपड़ा", "कपडा", "dhulai", "धुलाई", "laundry", "clothes", "istri", "इस्त्री", "press", "ಬಟ್ಟೆ", "ಒಗೆ", "ಇಸ್ತ್ರಿ", "துணி", "துவைச்ச", "துவைத்த", "அயர்ன்", "బట్టలు", "బట్టల", "ఉతికా", "ఇస్త్రీ"],
    },
    {
      id: "party",
      icon: "🎉",
      label: { en: "Party work", hi: "पार्टी", mr: "पार्टी", kn: "ಪಾರ್ಟಿ ಕೆಲಸ", ta: "பார்ட்டி வேலை", te: "పార్టీ పని", roman: "party" },
      words: ["party", "parti", "paarti", "पार्टी", "पार्टि", "function", "फंक्शन", "shaadi", "शादी", "puja", "pooja", "पूजा", "ಪಾರ್ಟಿ", "ಫಂಕ್ಷನ್", "ಪೂಜೆ", "பார்ட்டி", "பங்க்ஷன்", "பூஜை", "పార్టీ", "ఫంక్షన్", "పూజ"],
    },
    {
      id: "mehmaan",
      icon: "🧑‍🤝‍🧑",
      label: { en: "Guests", hi: "मेहमान", mr: "पाहुणे", kn: "ಅತಿಥಿಗಳು", ta: "விருந்தினர்", te: "అతిథులు", roman: "mehmaan" },
      words: ["mehmaan", "mehman", "mehmaan", "मेहमान", "pahune", "paahune", "पाहुणे", "guests", "guest", "ಅತಿಥಿ", "ನೆಂಟರು", "விருந்தினர்", "விருந்தாளி", "கெஸ்ட்", "అతిథులు", "చుట్టాలు"],
    },
    {
      id: "deep_clean",
      icon: "✨",
      label: { en: "Deep cleaning", hi: "पूरी सफाई", mr: "साफसफाई", kn: "ಪೂರ್ತಿ ಸ್ವಚ್ಛತೆ", ta: "முழு சுத்தம்", te: "పూర్తి శుభ్రం", roman: "deep cleaning" },
      words: ["deep cleaning", "deep clean", "deep", "डीप", "पूरी सफाई", "poori safai", "saaf safai", "साफसफाई", "साफ-सफाई", "jaale", "जाले", "diwali safai", "दिवाली सफाई", "ಪೂರ್ತಿ ಸ್ವಚ್ಛ", "ಸ್ವಚ್ಛತೆ", "ಕ್ಲೀನಿಂಗ್", "முழு சுத்தம்", "க்ளீனிங்", "పూర్తి శుభ్రం", "క్లీనింగ్"],
    },
    {
      id: "bachche",
      icon: "🧒",
      label: { en: "Childcare", hi: "बच्चे", mr: "मुलं", kn: "ಮಕ್ಕಳ ಆರೈಕೆ", ta: "குழந்தை பராமரிப்பு", te: "పిల్లల సంరక్షణ", roman: "bachche" },
      words: ["bachche", "bacche", "baccha", "बच्चे", "बच्चा", "मुलं", "मुले", "mula", "childcare", "babysitting", "ಮಕ್ಕಳ", "ಮಗು", "குழந்தை", "பிள்ளை", "పిల్లల", "పిల్లలు"],
    },
  ],
};
