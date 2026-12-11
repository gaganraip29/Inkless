// What kind of work she does, picked at sign-up. Sixteen categories, but only five kinds of diary underneath,
// each one an engine the app already has. A category only changes words, icons and what the screens show:
//   salary  monthly pay from one or more places (house help, cook, mechanic, NGO)     Household + Entry + SalaryPayment
//   fees    monthly fees she collects (PG rent, tuition, gym, school van)            the same records, collector words
//   jobs    paid per job (garage, electrician, plumber, laundry)                      ServiceJob
//   credit  credit book / udhaar (kirana, shop, small business)                       ServiceJob, netted per customer
//   spend   personal expenses                                                         LedgerEntry payment_out
// Older installs have no categories and read as "house_help", so nothing changes for them.
import type { CategoryId, ScreenLang, Worker } from "./types";
import type { ServiceJob } from "./services";
import { nameKey } from "./services";

export type Engine = "salary" | "fees" | "jobs" | "credit" | "spend";

/** The five kinds of diary, by name, with one line on what each keeps (blueprint §8.5), and an icon. */
export const ENGINE_INFO: Record<Engine, { icon: "calendar" | "receipt" | "wrench" | "book" | "wallet"; name: Record<ScreenLang, string>; line: Record<ScreenLang, string> }> = {
  salary: { icon: "calendar", name: { en: "Monthly pay", hi: "Mahine ki tankhwah", mr: "महिन्याचा पगार", kn: "ತಿಂಗಳ ಸಂಬಳ", ta: "மாதச் சம்பளம்", te: "నెల జీతం" },
    line: { en: "Work days, leave, advances and pay still to get", hi: "Kaam ke din, chutti, advance aur baaki tankhwah", mr: "कामाचे दिवस, सुट्टी, उचल आणि बाकी पगार", kn: "ಕೆಲಸದ ದಿನ, ರಜೆ, ಅಡ್ವಾನ್ಸ್, ಬಾಕಿ ಸಂಬಳ", ta: "வேலை நாள், லீவு, அட்வான்ஸ், மீதி சம்பளம்", te: "పని రోజులు, సెలవు, అడ్వాన్స్, బాకీ జీతం" } },
  fees: { icon: "receipt", name: { en: "Monthly fees", hi: "Mahine ki fees", mr: "महिन्याची फी", kn: "ತಿಂಗಳ ಶುಲ್ಕ", ta: "மாதக் கட்டணம்", te: "నెల ఫీజు" },
    line: { en: "Rent, tuition and fees: who has paid this month", hi: "Kiraya, tuition, fees: is mahine kisne diya", mr: "भाडे, शिकवणी, फी: या महिन्यात कोणी दिले", kn: "ಬಾಡಿಗೆ, ಟ್ಯೂಷನ್, ಶುಲ್ಕ: ಈ ತಿಂಗಳು ಯಾರು ಕೊಟ್ಟರು", ta: "வாடகை, டியூஷன், கட்டணம்: இந்த மாதம் யார் கொடுத்தார்கள்", te: "అద్దె, ట్యూషన్, ఫీజు: ఈ నెల ఎవరు ఇచ్చారు" } },
  jobs: { icon: "wrench", name: { en: "Jobs", hi: "Kaam (jobs)", mr: "कामे", kn: "ಕೆಲಸಗಳು", ta: "வேலைகள்", te: "పనులు" },
    line: { en: "Each job: charged, received and still to get", hi: "Har kaam: kitna liya, kitna mila, kitna baaki", mr: "प्रत्येक काम: किती घेतले, मिळाले, बाकी", kn: "ಪ್ರತಿ ಕೆಲಸ: ಎಷ್ಟು, ಸಿಕ್ಕಿದ್ದು, ಬಾಕಿ", ta: "ஒவ்வொரு வேலை: எவ்வளவு, கிடைத்தது, மீதி", te: "ప్రతి పని: ఎంత, వచ్చింది, బాకీ" } },
  credit: { icon: "book", name: { en: "Credit book", hi: "Udhaar khata", mr: "उधारी वही", kn: "ಸಾಲದ ಪುಸ್ತಕ", ta: "கடன் புத்தகம்", te: "అప్పుల పుస్తకం" },
    line: { en: "Goods given on credit, payments back, who owes", hi: "Udhaar diya, wapas mila, kiska baaki", mr: "उधार दिले, परत मिळाले, कोणाचे बाकी", kn: "ಸಾಲ ಕೊಟ್ಟಿದ್ದು, ವಾಪಸ್ ಬಂದದ್ದು, ಯಾರದು ಬಾಕಿ", ta: "கடன் கொடுத்தது, திரும்ப வந்தது, யாருக்கு மீதி", te: "అప్పు ఇచ్చింది, తిరిగి వచ్చింది, ఎవరిది బాకీ" } },
  spend: { icon: "wallet", name: { en: "Spending", hi: "Kharcha", mr: "खर्च", kn: "ಖರ್ಚು", ta: "செலவு", te: "ఖర్చు" },
    line: { en: "Home and daily spending by head", hi: "Ghar aur roz ka kharcha", mr: "घर आणि रोजचा खर्च", kn: "ಮನೆ ಮತ್ತು ದಿನದ ಖರ್ಚು", ta: "வீடு மற்றும் தினசரிச் செலவு", te: "ఇల్లు, రోజువారీ ఖర్చు" } },
};
type Tr = Record<ScreenLang, string>;
export type CategoryIcon = "house" | "user" | "wrench" | "heart" | "bed" | "book" | "palette" | "dumbbell" | "bus" | "car" | "bolt" | "shirt" | "shop" | "briefcase" | "receipt";

export interface Category {
  id: CategoryId;
  engine: Engine;
  icon: CategoryIcon;
  name: Tr;
  hint: Tr;
  party: PartyKind;
}

export type PartyKind = "house" | "employer" | "org" | "tenant" | "student" | "member" | "child" | "customer" | "expense";

export const PARTY: Record<PartyKind, { one: Tr; many: Tr }> = {
  house: { one: { en: "House", hi: "Ghar", mr: "घर", kn: "ಮನೆ", ta: "வீடு", te: "ఇల్లు" }, many: { en: "Houses", hi: "Ghar", mr: "घरं", kn: "ಮನೆಗಳು", ta: "வீடுகள்", te: "ఇళ్ళు" } },
  employer: { one: { en: "Employer", hi: "Malik", mr: "मालक", kn: "ಮಾಲೀಕ", ta: "முதலாளி", te: "యజమాని" }, many: { en: "Employers", hi: "Malik", mr: "मालक", kn: "ಮಾಲೀಕರು", ta: "முதலாளிகள்", te: "యజమానులు" } },
  org: { one: { en: "Organisation", hi: "Sanstha", mr: "संस्था", kn: "ಸಂಸ್ಥೆ", ta: "நிறுவனம்", te: "సంస్థ" }, many: { en: "Organisations", hi: "Sansthaayein", mr: "संस्था", kn: "ಸಂಸ್ಥೆಗಳು", ta: "நிறுவனங்கள்", te: "సంస్థలు" } },
  tenant: { one: { en: "Tenant", hi: "Kirayedaar", mr: "भाडेकरू", kn: "ಬಾಡಿಗೆದಾರ", ta: "குடியிருப்பவர்", te: "అద్దెదారు" }, many: { en: "Tenants", hi: "Kirayedaar", mr: "भाडेकरू", kn: "ಬಾಡಿಗೆದಾರರು", ta: "குடியிருப்பவர்கள்", te: "అద్దెదారులు" } },
  student: { one: { en: "Student", hi: "Student", mr: "विद्यार्थी", kn: "ವಿದ್ಯಾರ್ಥಿ", ta: "மாணவர்", te: "విద్యార్థి" }, many: { en: "Students", hi: "Students", mr: "विद्यार्थी", kn: "ವಿದ್ಯಾರ್ಥಿಗಳು", ta: "மாணவர்கள்", te: "విద్యార్థులు" } },
  member: { one: { en: "Member", hi: "Member", mr: "सभासद", kn: "ಸದಸ್ಯ", ta: "உறுப்பினர்", te: "సభ్యుడు" }, many: { en: "Members", hi: "Members", mr: "सभासद", kn: "ಸದಸ್ಯರು", ta: "உறுப்பினர்கள்", te: "సభ్యులు" } },
  child: { one: { en: "Child", hi: "Bachcha", mr: "मूल", kn: "ಮಗು", ta: "குழந்தை", te: "పిల్లవాడు" }, many: { en: "Children", hi: "Bachche", mr: "मुलं", kn: "ಮಕ್ಕಳು", ta: "குழந்தைகள்", te: "పిల్లలు" } },
  customer: { one: { en: "Customer", hi: "Grahak", mr: "ग्राहक", kn: "ಗ್ರಾಹಕ", ta: "வாடிக்கையாளர்", te: "కస్టమర్" }, many: { en: "Customers", hi: "Grahak", mr: "ग्राहक", kn: "ಗ್ರಾಹಕರು", ta: "வாடிக்கையாளர்கள்", te: "కస్టమర్లు" } },
  expense: { one: { en: "Expense", hi: "Kharcha", mr: "खर्च", kn: "ಖರ್ಚು", ta: "செலவு", te: "ఖర్చు" }, many: { en: "Expenses", hi: "Kharche", mr: "खर्च", kn: "ಖರ್ಚುಗಳು", ta: "செலவுகள்", te: "ఖర్చులు" } },
};

/** In the order the user listed them; the picker shows them in this order. */
export const CATEGORIES: Category[] = [
  { id: "pg_rent", engine: "fees", icon: "bed", party: "tenant",
    name: { en: "PG / room rent", hi: "PG / kiraya", mr: "PG / खोली भाडे", kn: "PG / ಬಾಡಿಗೆ", ta: "PG / வாடகை", te: "PG / అద్దె" },
    hint: { en: "Collect rent from tenants", hi: "Kirayedaaron se kiraya", mr: "भाडेकरूंकडून भाडे", kn: "ಬಾಡಿಗೆದಾರರಿಂದ ಬಾಡಿಗೆ", ta: "குடியிருப்பவர்களிடம் வாடகை", te: "అద్దెదారుల నుండి అద్దె" } },
  { id: "personal_expenses", engine: "spend", icon: "receipt", party: "expense",
    name: { en: "Personal expenses", hi: "Apna kharcha", mr: "स्वतःचा खर्च", kn: "ಸ್ವಂತ ಖರ್ಚು", ta: "சொந்தச் செலவு", te: "సొంత ఖర్చు" },
    hint: { en: "Where my money goes", hi: "Paisa kahan gaya", mr: "पैसे कुठे गेले", kn: "ಹಣ ಎಲ್ಲಿ ಹೋಯ್ತು", ta: "பணம் எங்கே போனது", te: "డబ్బు ఎక్కడికి పోయింది" } },
  { id: "household_worker", engine: "salary", icon: "user", party: "house",
    name: { en: "Household worker", hi: "Gharelu kaamgaar", mr: "घरगुती कामगार", kn: "ಮನೆ ಕೆಲಸಗಾರರು", ta: "வீட்டுப் பணியாளர்", te: "ఇంటి పనివారు" },
    hint: { en: "Cook, nanny, driver", hi: "Khana, bachche, driver", mr: "स्वयंपाक, मुलं, ड्रायव्हर", kn: "ಅಡುಗೆ, ಮಕ್ಕಳು, ಡ್ರೈವರ್", ta: "சமையல், குழந்தை, டிரைவர்", te: "వంట, పిల్లలు, డ్రైవర్" } },
  { id: "garage", engine: "jobs", icon: "car", party: "customer",
    name: { en: "Garage", hi: "Garage", mr: "गॅरेज", kn: "ಗ್ಯಾರೇಜ್", ta: "கேரேஜ்", te: "గ్యారేజ్" },
    hint: { en: "Repair jobs for customers", hi: "Customer ke repair kaam", mr: "ग्राहकांची दुरुस्ती कामं", kn: "ಗ್ರಾಹಕರ ರಿಪೇರಿ ಕೆಲಸ", ta: "வாடிக்கையாளர் பழுது வேலை", te: "కస్టమర్ల రిపేర్ పనులు" } },
  { id: "mechanic_worker", engine: "salary", icon: "wrench", party: "employer",
    name: { en: "Mechanic (salaried)", hi: "Mechanic (tankhwah)", mr: "मेकॅनिक (पगारी)", kn: "ಮೆಕ್ಯಾನಿಕ್ (ಸಂಬಳ)", ta: "மெக்கானிக் (சம்பளம்)", te: "మెకానిక్ (జీతం)" },
    hint: { en: "Salary and advances from the owner", hi: "Malik se tankhwah aur advance", mr: "मालकाकडून पगार आणि उचल", kn: "ಮಾಲೀಕರಿಂದ ಸಂಬಳ, ಅಡ್ವಾನ್ಸ್", ta: "முதலாளியிடம் சம்பளம், அட்வான்ஸ்", te: "యజమాని నుండి జీతం, అడ్వాన్స్" } },
  { id: "small_business", engine: "credit", icon: "briefcase", party: "customer",
    name: { en: "Small business", hi: "Chhota business", mr: "छोटा व्यवसाय", kn: "ಸಣ್ಣ ವ್ಯಾಪಾರ", ta: "சிறு தொழில்", te: "చిన్న వ్యాపారం" },
    hint: { en: "Customers who owe you", hi: "Kaun kitna dega", mr: "कोणाकडून किती येणं", kn: "ಯಾರು ಎಷ್ಟು ಕೊಡಬೇಕು", ta: "யார் எவ்வளவு தர வேண்டும்", te: "ఎవరు ఎంత ఇవ్వాలి" } },
  { id: "shop", engine: "credit", icon: "shop", party: "customer",
    name: { en: "Shop owner", hi: "Dukaan", mr: "दुकान", kn: "ಅಂಗಡಿ", ta: "கடை", te: "దుకాణం" },
    hint: { en: "Credit book (udhaar)", hi: "Udhaar khata", mr: "उधारी वही", kn: "ಸಾಲದ ಪುಸ್ತಕ", ta: "கடன் கணக்கு", te: "అప్పు పుస్తకం" } },
  { id: "house_help", engine: "salary", icon: "house", party: "house",
    name: { en: "House help", hi: "Gharon mein kaam", mr: "घरकाम", kn: "ಮನೆಗೆಲಸ", ta: "வீட்டு வேலை", te: "ఇంటి పని" },
    hint: { en: "Work in many houses", hi: "Kai gharon mein", mr: "अनेक घरांमध्ये", kn: "ಹಲವು ಮನೆಗಳಲ್ಲಿ", ta: "பல வீடுகளில்", te: "చాలా ఇళ్ళలో" } },
  { id: "tuition", engine: "fees", icon: "book", party: "student",
    name: { en: "Tuition teacher", hi: "Tuition", mr: "शिकवणी", kn: "ಟ್ಯೂಷನ್", ta: "டியூஷன்", te: "ట్యూషన్" },
    hint: { en: "Monthly fees from students", hi: "Bachchon ki mahine ki fees", mr: "मुलांची महिन्याची फी", kn: "ವಿದ್ಯಾರ್ಥಿಗಳ ತಿಂಗಳ ಫೀಸ್", ta: "மாணவர்களின் மாதக் கட்டணம்", te: "విద్యార్థుల నెల ఫీజు" } },
  { id: "school_van", engine: "fees", icon: "bus", party: "child",
    name: { en: "School van / auto", hi: "School van / auto", mr: "शाळा व्हॅन / रिक्षा", kn: "ಶಾಲಾ ವ್ಯಾನ್ / ಆಟೋ", ta: "பள்ளி வேன் / ஆட்டோ", te: "స్కూల్ వ్యాన్ / ఆటో" },
    hint: { en: "Monthly fare from parents", hi: "Parents se mahine ka bhaada", mr: "पालकांकडून महिन्याचे भाडे", kn: "ಪೋಷಕರಿಂದ ತಿಂಗಳ ಬಾಡಿಗೆ", ta: "பெற்றோரிடம் மாதக் கட்டணம்", te: "తల్లిదండ్రుల నుండి నెల ఛార్జీ" } },
  { id: "ngo_worker", engine: "salary", icon: "heart", party: "org",
    name: { en: "NGO worker", hi: "NGO kaaryakarta", mr: "NGO कार्यकर्ता", kn: "NGO ಕಾರ್ಯಕರ್ತ", ta: "NGO பணியாளர்", te: "NGO కార్యకర్త" },
    hint: { en: "Honorarium and advances", hi: "Maandey aur advance", mr: "मानधन आणि उचल", kn: "ಗೌರವಧನ ಮತ್ತು ಅಡ್ವಾನ್ಸ್", ta: "மதிப்பூதியம், அட்வான்ஸ்", te: "గౌరవ వేతనం, అడ్వాన్స్" } },
  { id: "electrician_plumber", engine: "jobs", icon: "bolt", party: "customer",
    name: { en: "Electrician / plumber", hi: "Bijli / plumber", mr: "इलेक्ट्रिशियन / प्लंबर", kn: "ಎಲೆಕ್ಟ್ರಿಷಿಯನ್ / ಪ್ಲಂಬರ್", ta: "எலக்ட்ரீஷியன் / பிளம்பர்", te: "ఎలక్ట్రీషియన్ / ప్లంబర్" },
    hint: { en: "Jobs, charged and received", hi: "Kaam, kitna liya, kitna mila", mr: "कामं, किती घेतले, किती मिळाले", kn: "ಕೆಲಸ, ಕೇಳಿದ್ದು, ಸಿಕ್ಕಿದ್ದು", ta: "வேலை, கேட்டது, கிடைத்தது", te: "పనులు, అడిగింది, వచ్చింది" } },
  { id: "laundry", engine: "jobs", icon: "shirt", party: "customer",
    name: { en: "Laundry / ironing", hi: "Dhobi / press", mr: "धोबी / इस्त्री", kn: "ಲಾಂಡ್ರಿ / ಇಸ್ತ್ರಿ", ta: "சலவை / இஸ்திரி", te: "లాండ్రీ / ఇస్త్రీ" },
    hint: { en: "Clothes per house, paid later", hi: "Har ghar ke kapde, paisa baad mein", mr: "घरांचे कपडे, पैसे नंतर", kn: "ಮನೆಗಳ ಬಟ್ಟೆ, ಹಣ ನಂತರ", ta: "வீட்டுத் துணிகள், பணம் பிறகு", te: "ఇళ్ళ బట్టలు, డబ్బు తర్వాత" } },
  { id: "kirana", engine: "credit", icon: "shop", party: "customer",
    name: { en: "Kirana store", hi: "Kirana", mr: "किराणा", kn: "ಕಿರಾಣಿ ಅಂಗಡಿ", ta: "மளிகைக் கடை", te: "కిరాణా షాపు" },
    hint: { en: "Who owes you (udhaar)", hi: "Udhaar kisne liya", mr: "उधारी कोणी घेतली", kn: "ಯಾರು ಸಾಲ ತೆಗೆದುಕೊಂಡರು", ta: "யார் கடன் வாங்கினார்", te: "ఎవరు అప్పు తీసుకున్నారు" } },
  { id: "hobby_class", engine: "fees", icon: "palette", party: "student",
    name: { en: "Hobby class", hi: "Hobby class", mr: "छंद वर्ग", kn: "ಹವ್ಯಾಸ ತರಗತಿ", ta: "பொழுதுபோக்கு வகுப்பு", te: "హాబీ క్లాస్" },
    hint: { en: "Dance, music, art fees", hi: "Dance, music, art ki fees", mr: "नृत्य, संगीत, चित्रकला फी", kn: "ನೃತ್ಯ, ಸಂಗೀತ, ಚಿತ್ರಕಲೆ ಫೀಸ್", ta: "நடனம், இசை, ஓவியக் கட்டணம்", te: "డ్యాన్స్, సంగీతం, ఆర్ట్ ఫీజు" } },
  { id: "gym", engine: "fees", icon: "dumbbell", party: "member",
    name: { en: "Gym", hi: "Gym", mr: "जिम", kn: "ಜಿಮ್", ta: "ஜிம்", te: "జిమ్" },
    hint: { en: "Monthly fees from members", hi: "Members ki mahine ki fees", mr: "सभासदांची महिन्याची फी", kn: "ಸದಸ್ಯರ ತಿಂಗಳ ಫೀಸ್", ta: "உறுப்பினர்களின் மாதக் கட்டணம்", te: "సభ్యుల నెల ఫీజు" } },
];

const BY_ID = new Map(CATEGORIES.map((c) => [c.id, c]));
export const categoryOf = (id: CategoryId): Category => BY_ID.get(id) ?? BY_ID.get("house_help")!;
export const isCategoryId = (v: unknown): v is CategoryId => typeof v === "string" && BY_ID.has(v as CategoryId);

/** Her categories, oldest installs read as house help. */
export function categoriesOf(w: Pick<Worker, "categories"> | null | undefined): CategoryId[] {
  const c = (w?.categories ?? []).filter(isCategoryId);
  return c.length ? c : ["house_help"];
}
/** The first category she picked names things on screen. */
export const primaryOf = (w: Pick<Worker, "categories"> | null | undefined): Category => categoryOf(categoriesOf(w)[0]);
export const enginesOf = (w: Pick<Worker, "categories"> | null | undefined): Set<Engine> => new Set(categoriesOf(w).map((id) => categoryOf(id).engine));

/** "Houses", "Tenants", "Customers"…: the second tab and its pages. */
export const partyWords = (w: Pick<Worker, "categories"> | null | undefined) => PARTY[primaryOf(w).party];

/** The amount asked when adding a house / tenant / student. */
export function amountLabel(c: Category): Tr {
  if (c.id === "pg_rent") return { en: "Monthly rent ₹", hi: "Mahine ka kiraya ₹", mr: "महिन्याचे भाडे ₹", kn: "ತಿಂಗಳ ಬಾಡಿಗೆ ₹", ta: "மாத வாடகை ₹", te: "నెల అద్దె ₹" };
  if (c.engine === "fees") return { en: "Monthly fee ₹", hi: "Mahine ki fees ₹", mr: "महिन्याची फी ₹", kn: "ತಿಂಗಳ ಫೀಸ್ ₹", ta: "மாதக் கட்டணம் ₹", te: "నెల ఫీజు ₹" };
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

/** Spending heads for "Personal expenses": each is kept as a person she pays (money out). */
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
