// What a sentence says the money was for ("PG rent", "ಶಾಲೆ ಫೀಸ್"), as a few kinds that match across the six
// languages. Used to tell "the same money said again" from new money of the same amount: PG rent ₹6,000 and
// school fees ₹6,000 are two different things. Words not listed here count as "not said".

const KINDS: [string, string, string][] = [
  // kind, Latin words (whole words), Indian-script stems (from the start of a word)
  ["rent", "rent|kiraya|kiraaya|kiraye|kiraaye|bhada|bhaada|bhade", "किराय|किराए|भाड|ಬಾಡಿಗೆ|வாடகை|అద్దె"],
  ["fees", "fee|fees", "फीस|फ़ीस|फी|शुल्क|ಫೀಸ್|ಶುಲ್ಕ|கட்டணம்|ஃபீஸ்|ఫీజు"],
  ["school", "school", "स्कूल|शाळ|ಶಾಲೆ|ಶಾಲಾ|ಸ್ಕೂಲ್|பள்ளி|ஸ்கூல்|స్కూల్|బడి"],
  ["college", "college", "कॉलेज|महाविद्यालय|ಕಾಲೇಜ|கல்லூரி|காலேஜ்|కాలేజ"],
  ["tuition", "tuition|tution|coaching", "ट्यूशन|शिकवणी|ಟ್ಯೂಷನ್|டியூஷன்|ట్యూషన్"],
  ["books", "book|books", "किताब|पुस्तक|ಪುಸ್ತಕ|புத்தக|పుస్తక"],
  ["uniform", "uniform", "यूनिफॉर्म|गणवेश|ಸಮವಸ್ತ್ರ|ಯೂನಿಫಾರ್ಮ್|சீருடை|యూనిఫా"],
  ["hostel", "hostel", "हॉस्टल|ಹಾಸ್ಟೆಲ್|விடுதி|హాస్టల్"],
  ["pg", "pg", "पीजी|ಪಿಜಿ|பிஜி|పీజీ"],
  ["house", "house|home|ghar", "घर|ಮನೆ|வீட்டு|வீடு|ఇంటి|ఇల్లు"],
  ["shop", "shop|dukaan|dukan", "दुकान|ಅಂಗಡಿ|கடை|దుకాణ"],
  ["room", "room", "कमर|खोली|ರೂಮ್|ಕೋಣೆ|அறை|గది"],
  ["gym", "gym", "जिम|ಜಿಮ್|ஜிம்|జిమ్"],
  ["van", "van|bus", "वैन|ವ್ಯಾನ್|ಬಸ್|வேன்|பஸ்|వ్యాన్|బస్"],
  ["electricity", "electricity|current|bijli", "बिजली|वीज|ಕರೆಂಟ್|ವಿದ್ಯುತ್|கரண்ட்|மின்|కరెంట్"],
  ["water", "water|paani|pani", "पानी|पाणी|ನೀರ|தண்ணீர்|నీళ్ల|నీరు"],
  ["gas", "gas|cylinder", "गैस|सिलेंडर|ಗ್ಯಾಸ್|கேஸ்|గ్యాస్"],
  ["milk", "milk|doodh", "दूध|ಹಾಲು|ಹಾಲಿನ|பால்|పాల"],
  ["ration", "ration|rashan|grocery|groceries", "राशन|ರೇಷನ್|ದಿನಸಿ|ரேஷன்|மளிகை|రేషన్|కిరాణా"],
  ["medicine", "medicine|medicines|dawai|dawa", "दवा|औषध|ಔಷಧ|மருந்து|మందు"],
  ["travel", "travel|travels|travelling|traveling", "यात्रा|सफ़र|सफर|प्रवास|ಪ್ರಯಾಣ|பயண|ప్రయాణ"],
  ["bills", "bill|bills", "बिल|ಬಿಲ್|பில்|బిల్లు"],
  ["advance", "advance", "एडवांस|उचल|ಅಡ್ವಾನ್ಸ್|அட்வான்ஸ்|అడ్వాన్స్"],
  ["salary", "salary|tankhwah|pagaar", "तनख्वाह|पगार|ಸಂಬಳ|சம்பளம்|జీతం"],
  ["servicing", "servicing|service", "सर्विस|ಸರ್ವೀಸ್|சர்வீஸ்|సర్వీస్"],
  ["plumbing", "plumbing|plumber", "प्लंबिंग|ಪ್ಲಂಬಿಂಗ್|பிளம்பிங்|ప్లంబింగ్"],
  ["painting", "paint|painting", "पेंट|ಪೇಂಟ್|பெயிண்ட்|పెయింట్"],
  ["wiring", "wiring|electrical|fan", "वायरिंग|पंखा|ವೈರಿಂಗ್|ಫ್ಯಾನ್|மின்விசிறி|ఫ్యాన్"],
];

const PATTERNS = KINDS.map(([kind, latin, indic]) => [kind, new RegExp(`(?<![\\p{L}\\p{M}])(?:(?:${latin})(?![\\p{L}\\p{M}])|(?:${indic}))`, "iu")] as const);

/** The kinds of purpose a sentence names; empty when it names none. */
export function purposesOf(text: string): string[] {
  const t = text.normalize("NFC");
  return PATTERNS.filter(([, re]) => re.test(t)).map(([kind]) => kind);
}

/**
 * Could these two be about the same thing? No only when each names something the other does not
 * ("PG rent" / "school fees"). "rent" and "PG rent" are the same, and so is anything when one says nothing.
 */
export function samePurpose(a: string, b: string): boolean {
  const x = purposesOf(a), y = purposesOf(b);
  return x.every((k) => y.includes(k)) || y.every((k) => x.includes(k));
}
