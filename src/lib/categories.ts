// What kind of work she does, picked at sign-up: one of five, each one an engine the app already has (earlier
// versions offered sixteen; those read as the one of the five they were merged into). It changes words, icons and
// what the screens show:
//   salary  monthly pay from one or more places (house help, cook, mechanic, NGO)     Household + Entry + SalaryPayment
//   fees    monthly fees she collects (PG rent, tuition, gym, school van)            the same records, collector words
//   jobs    paid per job (garage, electrician, plumber, laundry)                      ServiceJob
//   credit  credit book / udhaar (kirana, shop, small business)                       ServiceJob, netted per customer
//   spend   income diary                                                              LedgerEntry payment_out
// Older installs have no categories and read as "house_help", so nothing changes for them.
import type { CategoryId, ScreenLang, Worker } from "./types";
import type { ServiceJob } from "./services";
import { nameKey } from "./services";
import { findNumbers } from "./numbers";
import { normalize } from "./normalize";

export type Engine = "salary" | "fees" | "jobs" | "credit" | "spend";
type Tr = Record<ScreenLang, string>;
export type CategoryIcon = "house" | "user" | "wrench" | "heart" | "bed" | "book" | "palette" | "dumbbell" | "bus" | "car" | "bolt" | "shirt" | "shop" | "briefcase" | "receipt" | "calendar";

export interface Category {
  id: CategoryId;
  engine: Engine;
  icon: CategoryIcon;
  name: Tr;
  hint: Tr;
  party: PartyKind;
}

export type PartyKind = "house" | "employer" | "org" | "tenant" | "student" | "member" | "child" | "customer" | "expense" | "payer";

export const PARTY: Record<PartyKind, { one: Tr; many: Tr }> = {
  house: { one: { en: "House", hi: "Ghar", mr: "घर", kn: "ಮನೆ", ta: "வீடு", te: "ఇల్లు" }, many: { en: "Houses", hi: "Ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" } },
  employer: { one: { en: "Employer", hi: "Malik", mr: "मालक", kn: "ಮಾಲೀಕ", ta: "முதலாளி", te: "యజమాని" }, many: { en: "Employers", hi: "Malik", mr: "मालक", kn: "ಮಾಲೀಕರು", ta: "முதலாளிகள்", te: "యజమానులు" } },
  org: { one: { en: "Organisation", hi: "Sanstha", mr: "संस्था", kn: "ಸಂಸ್ಥೆ", ta: "நிறுவனம்", te: "సంస్థ" }, many: { en: "Organisations", hi: "Sansthaayein", mr: "संस्था", kn: "ಸಂಸ್ಥೆಗಳು", ta: "நிறுவனங்கள்", te: "సంస్థలు" } },
  tenant: { one: { en: "Tenant", hi: "Kirayedaar", mr: "भाडेकरू", kn: "ಬಾಡಿಗೆದಾರ", ta: "குடியிருப்பவர்", te: "అద్దెదారు" }, many: { en: "Tenants", hi: "Kirayedaar", mr: "भाडेकरू", kn: "ಬಾಡಿಗೆದಾರರು", ta: "குடியிருப்பவர்கள்", te: "అద్దెదారులు" } },
  student: { one: { en: "Student", hi: "Student", mr: "विद्यार्थी", kn: "ವಿದ್ಯಾರ್ಥಿ", ta: "மாணவர்", te: "విద్యార్థి" }, many: { en: "Students", hi: "Students", mr: "विद्यार्थी", kn: "ವಿದ್ಯಾರ್ಥಿಗಳು", ta: "மாணவர்கள்", te: "విద్యార్థులు" } },
  member: { one: { en: "Member", hi: "Member", mr: "सभासद", kn: "ಸದಸ್ಯ", ta: "உறுப்பினர்", te: "సభ్యుడు" }, many: { en: "Members", hi: "Members", mr: "सभासद", kn: "ಸದಸ್ಯರು", ta: "உறுப்பினர்கள்", te: "సభ్యులు" } },
  child: { one: { en: "Child", hi: "Bachcha", mr: "मूल", kn: "ಮಗು", ta: "குழந்தை", te: "పిల్లవాడు" }, many: { en: "Children", hi: "Bachche", mr: "मुलं", kn: "ಮಕ್ಕಳು", ta: "குழந்தைகள்", te: "పిల్లలు" } },
  customer: { one: { en: "Customer", hi: "Customer", mr: "ग्राहक", kn: "ಗ್ರಾಹಕ", ta: "வாடிக்கையாளர்", te: "కస్టమర్" }, many: { en: "Customers", hi: "Customers", mr: "ग्राहक", kn: "ಗ್ರಾಹಕರು", ta: "வாடிக்கையாளர்கள்", te: "కస్టమర్లు" } },
  payer: { one: { en: "Person", hi: "Vyakti", mr: "व्यक्ती", kn: "ವ್ಯಕ್ತಿ", ta: "நபர்", te: "వ్యక్తి" }, many: { en: "People", hi: "Log", mr: "लोक", kn: "ಜನರು", ta: "நபர்கள்", te: "వ్యక్తులు" } },
  expense: { one: { en: "Expense", hi: "Kharcha", mr: "खर्च", kn: "ಖರ್ಚು", ta: "செலவு", te: "ఖర్చు" }, many: { en: "Expenses", hi: "Kharche", mr: "खर्च", kn: "ಖರ್ಚುಗಳು", ta: "செலவுகள்", te: "ఖర్చులు" } },
};

/** Five kinds of work, one per engine, in the order the user listed them; the picker shows only these. */
export const CATEGORIES: Category[] = [
  { id: "fees", engine: "fees", icon: "calendar", party: "payer",
    name: { en: "Fees & rent", hi: "Fees / kiraya", mr: "फी / भाडे", kn: "ಫೀಸ್ / ಬಾಡಿಗೆ", ta: "கட்டணம் / வாடகை", te: "ఫీజు / అద్దె" },
    hint: { en: "PG, gym, hobby class, tuition, school van", hi: "PG, gym, hobby class, tuition, school van", mr: "PG, जिम, छंद वर्ग, शिकवणी, शाळा व्हॅन", kn: "PG, ಜಿಮ್, ಹವ್ಯಾಸ ತರಗತಿ, ಟ್ಯೂಷನ್, ಶಾಲಾ ವ್ಯಾನ್", ta: "PG, ஜிம், பொழுதுபோக்கு வகுப்பு, டியூஷன், பள்ளி வேன்", te: "PG, జిమ్, హాబీ క్లాస్, ట్యూషన్, స్కూల్ వ్యాన్" } },
  { id: "house_help", engine: "salary", icon: "house", party: "house",
    name: { en: "House work", hi: "Ghar ka kaam", mr: "घरकाम", kn: "ಮನೆಗೆಲಸ", ta: "வீட்டு வேலை", te: "ఇంటి పని" },
    hint: { en: "House help, cook, nanny, driver", hi: "Kaamwali, khana, bachche, driver", mr: "घरकाम, स्वयंपाक, मुलं, ड्रायव्हर", kn: "ಮನೆಗೆಲಸ, ಅಡುಗೆ, ಮಕ್ಕಳು, ಡ್ರೈವರ್", ta: "வீட்டு வேலை, சமையல், குழந்தை, டிரைவர்", te: "ఇంటి పని, వంట, పిల్లలు, డ్రైవర్" } },
  { id: "repairs", engine: "jobs", icon: "wrench", party: "customer",
    name: { en: "Repair work", hi: "Repair ka kaam", mr: "दुरुस्ती काम", kn: "ರಿಪೇರಿ ಕೆಲಸ", ta: "பழுது வேலை", te: "రిపేర్ పని" },
    hint: { en: "Garage, mechanic, electrician, plumber", hi: "Garage, mechanic, bijli, plumber", mr: "गॅरेज, मेकॅनिक, इलेक्ट्रिशियन, प्लंबर", kn: "ಗ್ಯಾರೇಜ್, ಮೆಕ್ಯಾನಿಕ್, ಎಲೆಕ್ಟ್ರಿಷಿಯನ್, ಪ್ಲಂಬರ್", ta: "கேரேஜ், மெக்கானிக், எலக்ட்ரீஷியன், பிளம்பர்", te: "గ్యారేజ్, మెకానిక్, ఎలక్ట్రీషియన్, ప్లంబర్" } },
  { id: "shop", engine: "credit", icon: "shop", party: "customer",
    name: { en: "Shop / business", hi: "Dukaan / business", mr: "दुकान / व्यवसाय", kn: "ಅಂಗಡಿ / ವ್ಯಾಪಾರ", ta: "கடை / தொழில்", te: "దుకాణం / వ్యాపారం" },
    hint: { en: "Kirana, shop, small business · udhaar", hi: "Kirana, dukaan, chhota business · udhaar", mr: "किराणा, दुकान, छोटा व्यवसाय · उधारी", kn: "ಕಿರಾಣಿ, ಅಂಗಡಿ, ಸಣ್ಣ ವ್ಯಾಪಾರ · ಸಾಲ", ta: "மளிகை, கடை, சிறு தொழில் · கடன்", te: "కిరాణా, దుకాణం, చిన్న వ్యాపారం · అప్పు" } },
  { id: "income_diary", engine: "spend", icon: "receipt", party: "expense",
    name: { en: "Income diary", hi: "Aamdani diary", mr: "उत्पन्न डायरी", kn: "ಆದಾಯ ಡೈರಿ", ta: "வருமான டைரி", te: "ఆదాయ డైరీ" },
    hint: { en: "Where my money goes", hi: "Paisa kahan gaya", mr: "पैसे कुठे गेले", kn: "ಹಣ ಎಲ್ಲಿ ಹೋಯ್ತು", ta: "பணம் எங்கே போனது", te: "డబ్బు ఎక్కడికి పోయింది" } },
];

/** The sixteen kinds of work of earlier versions, each read as the one of the five it was merged into. */
const MERGED: Partial<Record<CategoryId, CategoryId>> = {
  pg_rent: "fees", tuition: "fees", hobby_class: "fees", gym: "fees", school_van: "fees",
  household_worker: "house_help", mechanic_worker: "house_help", ngo_worker: "house_help",
  garage: "repairs", electrician_plumber: "repairs", laundry: "repairs",
  kirana: "shop", small_business: "shop",
  personal_expenses: "income_diary", // renamed; diaries saved before the rename still say this
};
const canon = (id: CategoryId): CategoryId => MERGED[id] ?? id;

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const categoryOf = (id: CategoryId): Category => BY_ID.get(canon(id)) ?? BY_ID.get("house_help")!;
export const isCategoryId = (v: unknown): v is CategoryId => typeof v === "string" && (BY_ID.has(v as CategoryId) || v in MERGED);

/** Her categories, oldest installs read as house help. */
export function categoriesOf(w: Pick<Worker, "categories"> | null | undefined): CategoryId[] {
  const c = [...new Set((w?.categories ?? []).filter(isCategoryId).map(canon))];
  return c.length ? c : ["house_help"];
}
/** The first category she picked names things on screen. */
export const primaryOf = (w: Pick<Worker, "categories"> | null | undefined): Category => categoryOf(categoriesOf(w)[0]);
export const enginesOf = (w: Pick<Worker, "categories"> | null | undefined): Set<Engine> => new Set(categoriesOf(w).map((id) => categoryOf(id).engine));

/** "Houses", "Tenants", "Customers"…: the second tab and its pages. */
export const partyWords = (w: Pick<Worker, "categories"> | null | undefined) => PARTY[primaryOf(w).party];

/** The amount asked when adding a house / tenant / student. */
export function amountLabel(c: Category): Tr {
  if (c.engine === "fees") return { en: "Monthly fee / rent ₹", hi: "Mahine ki fees / kiraya ₹", mr: "महिन्याची फी / भाडे ₹", kn: "ತಿಂಗಳ ಫೀಸ್ / ಬಾಡಿಗೆ ₹", ta: "மாதக் கட்டணம் / வாடகை ₹", te: "నెల ఫీజు / అద్దె ₹" };
  return { en: "Monthly pay ₹ (optional)", hi: "Mahine ki tankhwah ₹ (zaroori nahi)", mr: "महिन्याचा पगार ₹ (ऐच्छिक)", kn: "ತಿಂಗಳ ಸಂಬಳ ₹ (ಬೇಕಾದರೆ)", ta: "மாதச் சம்பளம் ₹ (விருப்பம்)", te: "నెల జీతం ₹ (ఐచ్ఛికం)" };
}

/** The money words for one engine: the big number and what came in. */
export function moneyWords(e: Engine): { toGet: Tr; got: Tr } {
  switch (e) {
    case "fees": return {
      toGet: { en: "Still to collect", hi: "Vasool baaki", mr: "वसूल बाकी", kn: "ಇನ್ನೂ ವಸೂಲಿ ಬಾಕಿ", ta: "இன்னும் வசூலிக்க வேண்டியது", te: "ఇంకా వసూలు చేయాలి" },
      got: { en: "Collected", hi: "Vasool hua", mr: "वसूल झाले", kn: "ವಸೂಲಾಯ್ತು", ta: "வசூலானது", te: "వసూలైంది" } };
    case "credit": return {
      toGet: { en: "Customers owe you", hi: "Udhaar baaki", mr: "उधारी बाकी", kn: "ಸಾಲ ಬಾಕಿ", ta: "கடன் பாக்கி", te: "అప్పు బాకీ" },
      got: { en: "Payments received", hi: "Paise mile", mr: "पैसे मिळाले", kn: "ಹಣ ಸಿಕ್ಕಿತು", ta: "பணம் கிடைத்தது", te: "డబ్బు వచ్చింది" } };
    case "spend": return {
      toGet: { en: "Spent", hi: "Kharch hua", mr: "खर्च झाला", kn: "ಖರ್ಚಾಯ್ತು", ta: "செலவானது", te: "ఖర్చైంది" },
      got: { en: "Spent", hi: "Kharch hua", mr: "खर्च झाला", kn: "ಖರ್ಚಾಯ್ತು", ta: "செலவானது", te: "ఖర్చైంది" } };
    default: return {
      toGet: { en: "Still to get", hi: "Milna baaki", mr: "मिळायचे बाकी", kn: "ಇನ್ನೂ ಸಿಗಬೇಕು", ta: "இன்னும் கிடைக்க வேண்டும்", te: "ఇంకా రావాలి" },
      got: { en: "Received", hi: "Mila", mr: "मिळाले", kn: "ಸಿಕ್ಕಿದ್ದು", ta: "கிடைத்தது", te: "వచ్చింది" } };
  }
}

/** Spending heads for "Income diary": each is kept as a person she pays (money out). */
export const SPEND_HEADS: { id: string; icon: CategoryIcon | "home" | "phone" | "heart" | "book" | "bus" | "coins"; name: Tr }[] = [
  { id: "ration", icon: "shop", name: { en: "Ration", hi: "Ration", mr: "किराणा", kn: "ದಿನಸಿ", ta: "மளிகை", te: "కిరాణా" } },
  { id: "rent", icon: "home", name: { en: "Rent", hi: "Kiraya", mr: "भाडे", kn: "ಬಾಡಿಗೆ", ta: "வாடகை", te: "అద్దె" } },
  { id: "travel", icon: "bus", name: { en: "Travel", hi: "Aana-jaana", mr: "प्रवास", kn: "ಪ್ರಯಾಣ", ta: "பயணம்", te: "ప్రయాణం" } },
  { id: "medicine", icon: "heart", name: { en: "Medicine", hi: "Dawai", mr: "औषध", kn: "ಔಷಧಿ", ta: "மருந்து", te: "మందులు" } },
  { id: "school", icon: "book", name: { en: "School fees", hi: "School fees", mr: "शाळेची फी", kn: "ಶಾಲಾ ಫೀಸ್", ta: "பள்ளிக் கட்டணம்", te: "స్కూల్ ఫీజు" } },
  { id: "bills", icon: "phone", name: { en: "Bills", hi: "Bill", mr: "बिलं", kn: "ಬಿಲ್‌ಗಳು", ta: "பில்கள்", te: "బిల్లులు" } },
  { id: "other", icon: "coins", name: { en: "Other", hi: "Aur kuch", mr: "इतर", kn: "ಇತರ", ta: "மற்றவை", te: "ఇతర" } },
];
export const spendPartyId = (head: string) => `spend-${head}`;
/** Money that came to her in the Income diary is filed here; it is not a person, so no household is made. */
export const INCOME_PARTY = "income";

// Words that say what money was spent on, in the six languages (Latin words whole, Indian scripts by stem).
const HEAD_WORDS: [string, RegExp][] = [
  ["travel", /\b(travel|auto|autos|bus|train|metro|taxi|cab|uber|ola|rapido|petrol|diesel|fare|ticket|tickets|rickshaw|riksha|safar|yatra)\b|ऑटो|बस |ट्रेन|मेट्रो|पेट्रोल|डीज़ल|डीजल|टिकट|सफ़र|सफर|प्रवास|रिक्षा|ಬಸ್|ಆಟೋ|ಪೆಟ್ರೋಲ್|ಟಿಕೆಟ್|ಪ್ರಯಾಣ|பஸ்|ஆட்டோ|பெட்ரோல்|டிக்கெட்|பயண|బస్|ఆటో|పెట్రోల్|టికెట్|ప్రయాణ/],
  ["medicine", /\b(dawai|dawa|davai|dava|medicine|medicines|tablet|tablets|doctor|hospital|clinic|chemist|aushadh)\b|दवा|दवाई|डॉक्टर|डाक्टर|अस्पताल|हॉस्पिटल|औषध|दवाखान|ಔಷಧ|ಮಾತ್ರೆ|ಡಾಕ್ಟರ್|ಆಸ್ಪತ್ರೆ|மருந்து|மாத்திரை|டாக்டர்|மருத்துவ|మందు|మాత్ర|డాక్టర్|ఆసుపత్రి/],
  ["school", /\b(school|schools|fees|fee|tuition|books|uniform|college|padhai)\b|स्कूल|फीस|फ़ीस|ट्यूशन|किताब|शाळ|ಶಾಲೆ|ಫೀಸ್|ಟ್ಯೂಷನ್|ಪುಸ್ತಕ|பள்ளி|கட்டணம்|டியூஷன்|புத்தக|స్కూల్|బడి|ఫీజు|ట్యూషన్|పుస్తక/],
  ["bills", /\b(bill|bills|bijli|light|electricity|current|recharge|phone|mobile|gas|cylinder|wifi|internet|cable|dth|paani|water)\b|बिल|बिजली|लाइट|रिचार्ज|गैस|सिलेंडर|पानी|वीज|ಬಿಲ್|ಕರೆಂಟ್|ರೀಚಾರ್ಜ್|ಗ್ಯಾಸ್|பில்|கரண்ட்|ரீசார்ஜ்|கேஸ்|బిల్లు|కరెంట్|రీఛార్జ్|గ్యాస్/],
  ["ration", /\b(ration|rashan|raashan|kirana|grocery|groceries|sabzi|sabji|vegetables?|doodh|milk|atta|aata|chawal|rice|dal|daal|tel|oil|sugar|cheeni|chai|tea|nashta|khana|food)\b|राशन|किराना|सब्ज़ी|सब्जी|दूध|आटा|चावल|दाल|तेल|चीनी|चाय|किराणा|भाजी|ದಿನಸಿ|ರೇಷನ್|ತರಕಾರಿ|ಹಾಲು|ಅಕ್ಕಿ|ಊಟ|மளிகை|ரேஷன்|காய்கறி|பால்|அரிசி|சாப்பாடு|కిరాణా|రేషన్|కూరగాయ|పాలు|బియ్యం|భోజనం/],
  ["rent", /\b(rent|kiraya|kiraaya|kiraye|kiraaye|bhada|bhaada|bhade|room)\b|किराया|किराए|किराये|भाड|ಬಾಡಿಗೆ|வாடகை|అద్దె/],
];

/** Which spending head a sentence is about ("1000 rent Ramesh ko diya" → rent); "other" when nothing says. */
export function spendHeadFor(text: string): string {
  const t = ` ${text.toLowerCase()} `;
  return HEAD_WORDS.find(([, re]) => re.test(t))?.[0] ?? "other";
}

// Words around an expense that do not name it: verbs, dates, money, "my son's". What is left is what it was for.
const NOT_THE_THING = new Set((
  "i we have has had paid pay payed gave give given spent spend bought buy got took for on of the a an my our his her their me to today yesterday tomorrow this that month week day rupees rupee rs inr money amount only also and is was it just so then please save add write note son daughter kid kids wife husband child children about around total worth with at in from by as am now yes " +
  "maine mene main mai ne ko ki ka ke kai se mein par pe diya diye di dia dene bhara bhari bhare kharcha kharch kiya kiye hua hue hui gaya gaye aaj kal rupaye rupay paise paisa mera meri mere apna apne apni bete beta beti bachche bachchon liye liya lagaye lage likho do haan " +
  "मैंने मैं ने को की का के से में पर दिया दिए दिये दी भरा भरी भरे खर्च खर्चा किया किये हुआ हुए गया आज कल रुपये रुपए रुपया पैसे मेरा मेरी मेरे अपना अपने बेटे बेटा बेटी बच्चे बच्चों लिए लिया मी माझ्या माझा माझी ची चे चा ला दिले दिली दिला भरले भरली झाला झाले काल साठी मुलाची मुलीची मुलाच्या केले केला घेतले दिलेत " +
  "ನಾನು ನನ್ನ ಮಗನ ಮಗಳ ಮಕ್ಕಳ ಮಗಂದು ಮಗಳಂದು ಮಗನದು ಮಗಳದು ಮಗನದ್ದು ಮಗಳದ್ದು ಮಗುವಿನ ಪೇ ಪಾವತಿಸಿದೆ ಮಾಡಿದ್ದೇನೆ ಕಟ್ಟಿದೆ ಕಟ್ಟಿದ್ದೇನೆ ಕಟ್ಟಿದೆನು ಕೊಟ್ಟೆ ಕೊಟ್ಟಿದ್ದೇನೆ ಕೊಟ್ಟಿದ್ದೆ ಆಯ್ತು ಖರ್ಚು ಖರ್ಚಾಯ್ತು ಮಾಡಿದೆ ತಗೊಂಡೆ ತೆಗೆದುಕೊಂಡೆ ಇವತ್ತು ಇಂದು ನಿನ್ನೆ ರೂಪಾಯಿ ರೂ ರೂಪಾಯಿಗಳು ಗೆ ಕ್ಕೆ ಹಣ " +
  "நான் என் எனது மகனின் மகளின் கட்டினேன் கொடுத்தேன் செலவு செய்தேன் ஆனது இன்று நேற்று ரூபாய் ரூ வாங்கினேன் பணம் " +
  "నేను నా మా కొడుకు కూతురు కట్టాను ఇచ్చాను ఖర్చు చేశాను అయింది ఈరోజు నిన్న రూపాయలు రూ కొన్నాను డబ్బు"
).split(" "));

/** Thinking aloud, never part of a name: "uh tuition fees". */
const FILLERS = new Set("uh uhh um umm hmm hm er erm ah eh oh basically actually matlab अं उम्म मतलब".split(" "));
const capital = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** What one expense was for, in her own words ("college fees"); "" = only its heading is known (older rows too). */
export function spendWhat(r: { label?: string | null }): string {
  if (!r.label || r.label === "spend" || r.label === "advance") return "";
  const words = r.label.split(/\s+/), kept = words.filter((w) => !FILLERS.has(w.toLowerCase()));
  return kept.length === words.length ? r.label : capital(kept.join(" "));
}

/** The name for an expense from her sentence: "Paid college fees 6000" -> "College fees". "" when unsure. */
export function spendWhatFrom(text: string, paidTo?: string | null): string {
  const who = new Set((paidTo ?? "").toLowerCase().split(/\s+/).filter(Boolean));
  const kept = text.split(/[\s,.;:!?।"“”()₹\/-]+/u).filter((w) => {
    const k = w.toLowerCase().replace(/['’]s?$/, "");
    return /\p{L}/u.test(k) && !/\d/.test(k) && !NOT_THE_THING.has(k) && !FILLERS.has(k) && !who.has(k) && !findNumbers([normalize(k)]).length;
  });
  if (!kept.length || kept.length > 4) return ""; // nothing said, or too long a sentence to be a name
  const s = kept.join(" ");
  return s[0].toUpperCase() + s.slice(1);
}

/** Credit book: what each customer still owes (all credit given minus all payments), most first. */
export function creditByCustomer(jobs: ServiceJob[]): { key: string; name: string; given: number; paid: number; left: number; last: string }[] {
  const m = new Map<string, { key: string; name: string; given: number; paid: number; left: number; last: string }>();
  for (const j of jobs) {
    const k = nameKey(j.name);
    const cur = m.get(k) ?? { key: k, name: j.name, given: 0, paid: 0, left: 0, last: "" };
    cur.given += j.charged ?? 0;
    cur.paid += j.received ?? 0;
    if (j.date > cur.last) cur.last = j.date;
    m.set(k, cur);
  }
  return [...m.values()].map((c) => ({ ...c, left: Math.max(0, c.given - c.paid) })).sort((a, b) => b.left - a.left || a.name.localeCompare(b.name));
}
