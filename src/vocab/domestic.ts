// Persona vocabulary: DOMESTIC WORKER.
// The PRD's extensibility promise: "a garage or tailor persona can be added by
// swapping the task vocabulary, not the code". Everything persona-specific
// (task words, icons, labels) lives in this one file; see ./garage.ts for a
// second persona built on the same shape.

export interface TaskDef {
  id: string;
  icon: string;
  label: { en: string; hi: string; mr: string; roman: string };
  /** Spoken forms in Latin and Devanagari script, lower-case. Multi-word allowed. */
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
      label: { en: "Sweeping", hi: "झाड़ू", mr: "झाडू", roman: "jhaadu" },
      words: ["jhaadu", "jhadu", "jhaddu", "jharu", "jhaaru", "jhaad", "jhad", "jhaarhu", "झाड़ू", "झाडू", "झाड़ु", "झाडु", "झाड", "sweeping", "sweep", "safai", "सफाई", "saaf", "साफ"],
    },
    {
      id: "pocha",
      icon: "🪣",
      label: { en: "Mopping", hi: "पोछा", mr: "फरशी", roman: "pocha" },
      words: ["pocha", "pochha", "pochaa", "ponchha", "poncha", "पोछा", "पोंछा", "पोचा", "फरशी", "farshi", "pharshi", "laadi", "लादी", "mopping", "mop"],
    },
    {
      id: "bartan",
      icon: "🍽️",
      label: { en: "Dishes", hi: "बर्तन", mr: "भांडी", roman: "bartan" },
      words: ["bartan", "bartun", "bartaan", "bartn", "बर्तन", "बरतन", "bhandi", "bhaandi", "bhande", "भांडी", "भांडे", "भांड्या", "dishes", "utensils", "bhaande"],
    },
    {
      id: "khana",
      icon: "🍳",
      label: { en: "Cooking", hi: "खाना", mr: "जेवण", roman: "khana" },
      words: ["khana", "khaana", "khaanaa", "खाना", "रसोई", "rasoi", "jevan", "jewan", "जेवण", "स्वयंपाक", "swayampak", "cooking", "cook", "roti", "रोटी", "chapati", "चपाती", "पोळ्या", "polya", "nashta", "नाश्ता"],
    },
    {
      id: "kapde",
      icon: "👕",
      label: { en: "Laundry", hi: "कपड़े", mr: "कपडे", roman: "kapde" },
      words: ["kapde", "kapda", "kapre", "kapdey", "कपड़े", "कपडे", "कपड़ा", "कपडा", "dhulai", "धुलाई", "laundry", "clothes", "istri", "इस्त्री", "press"],
    },
    {
      id: "party",
      icon: "🎉",
      label: { en: "Party work", hi: "पार्टी", mr: "पार्टी", roman: "party" },
      words: ["party", "parti", "paarti", "पार्टी", "पार्टि", "function", "फंक्शन", "shaadi", "शादी", "puja", "pooja", "पूजा"],
    },
    {
      id: "mehmaan",
      icon: "🧑‍🤝‍🧑",
      label: { en: "Guests", hi: "मेहमान", mr: "पाहुणे", roman: "mehmaan" },
      words: ["mehmaan", "mehman", "mehmaan", "मेहमान", "pahune", "paahune", "पाहुणे", "guests", "guest"],
    },
    {
      id: "deep_clean",
      icon: "✨",
      label: { en: "Deep cleaning", hi: "पूरी सफाई", mr: "साफसफाई", roman: "deep cleaning" },
      words: ["deep cleaning", "deep clean", "deep", "डीप", "पूरी सफाई", "poori safai", "saaf safai", "साफसफाई", "साफ-सफाई", "jaale", "जाले", "diwali safai", "दिवाली सफाई"],
    },
    {
      id: "bachche",
      icon: "🧒",
      label: { en: "Childcare", hi: "बच्चे", mr: "मुलं", roman: "bachche" },
      words: ["bachche", "bacche", "baccha", "बच्चे", "बच्चा", "मुलं", "मुले", "mula", "childcare", "babysitting"],
    },
  ],
};
