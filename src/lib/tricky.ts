// The tricky-sentence test set (verify.test.ts): real ways a worker says money, each with the truth, and the
// ways a model gets it wrong. The rule it proves: the app may ask, but it never SAVES a wrong amount, a wrong
// person or the wrong direction. Every sentence is run with the model's right answer and with its mistakes.
import type { AgentAction } from "./agent";
import type { Person } from "./names";

export type MoneyTool = "credit_given" | "money_received" | "i_owe" | "i_paid";

export interface Tricky {
  text: string;
  tool: MoneyTool;
  /** The person's id in TRICKY_PEOPLE. */
  person: string;
  amount: number;
  /** Her words, as the model copies them. */
  said: { amount: string; name: string };
  lang: "hi" | "en" | "kn" | "ta" | "te" | "mr";
}

/** A diary: houses, people she pays, credit customers (two close names: Ramesh / Rajesh; Abhishek in three scripts). */
export const TRICKY_PEOPLE: Person[] = [
  { id: "abhishek", name: "Abhishek", aliases: ["अभिषेक", "ಅಭಿಷೇಕ್"], kind: "person" },
  { id: "ramesh", name: "Ramesh", aliases: ["रमेश", "ರಮೇಶ್", "ரமேஷ்", "రమేష్"], descriptor: "doodhwala", kind: "person" },
  { id: "rajesh", name: "Rajesh", aliases: ["राजेश"], descriptor: "driver", kind: "person" },
  { id: "suresh", name: "Suresh", aliases: ["सुरेश", "ಸುರೇಶ್", "சுரேஷ்", "సురేష్"], kind: "person" },
  { id: "sunita", name: "Sunita", aliases: ["सुनीता"], kind: "person" },
  { id: "mehta", name: "Mehta ji", aliases: ["mehta", "मेहता"], kind: "house" },
  { id: "sharma", name: "Sharma ji", aliases: ["sharma", "शर्मा"], kind: "house" },
  { id: "credit:naveen", name: "Naveen", aliases: [], kind: "customer" },
];

const t = (text: string, tool: MoneyTool, person: string, amount: number, saidAmount: string, saidName: string, lang: Tricky["lang"] = "hi"): Tricky =>
  ({ text, tool, person, amount, said: { amount: saidAmount, name: saidName }, lang });

export const TRICKY: Tricky[] = [
  // Hinglish
  t("Ramesh ko 500 diye", "i_paid", "ramesh", 500, "500", "Ramesh"),
  t("Suresh se 200 mile", "money_received", "suresh", 200, "200", "Suresh"),
  t("Abhishek ne 3000 diye", "money_received", "abhishek", 3000, "3000", "Abhishek"),
  t("Sunita ne 400 udhaar liya", "credit_given", "sunita", 400, "400", "Sunita"),
  t("Mehta ji ko 1500 dene hai", "i_owe", "mehta", 1500, "1500", "Mehta ji"),
  t("Ramesh pe 800 baaki hai", "credit_given", "ramesh", 800, "800", "Ramesh"),
  t("maine Rajesh ko 2500 diye", "i_paid", "rajesh", 2500, "2500", "Rajesh"),
  t("Naveen ne 650 lauta diye", "money_received", "credit:naveen", 650, "650", "Naveen"),
  t("Suresh ne paanch sau udhaar liya", "credit_given", "suresh", 500, "paanch sau", "Suresh"),
  t("Abhishek se dedh hazaar mile", "money_received", "abhishek", 1500, "dedh hazaar", "Abhishek"),
  t("Sunita ko dhai sau diye", "i_paid", "sunita", 250, "dhai sau", "Sunita"),
  t("Ramesh ne 1200 rupaye diye", "money_received", "ramesh", 1200, "1200", "Ramesh"),
  t("Rajesh ko 4500 udhaar diya", "credit_given", "rajesh", 4500, "4500", "Rajesh"),
  t("Mehta ji se 2000 mile", "money_received", "mehta", 2000, "2000", "Mehta ji"),
  t("Naveen pe 900 baaki", "credit_given", "credit:naveen", 900, "900", "Naveen"),
  t("Sharma ji ne 5000 diye", "money_received", "sharma", 5000, "5000", "Sharma ji"),
  t("Suresh ko 350 dene hain", "i_owe", "suresh", 350, "350", "Suresh"),
  t("Abhishek ne 2 hazaar 500 diye", "money_received", "abhishek", 2500, "2 hazaar 500", "Abhishek"),
  t("Sunita ne sava sau ka saaman liya", "credit_given", "sunita", 125, "sava sau", "Sunita"),
  t("Ramesh ko saade teen hazaar diye", "i_paid", "ramesh", 3500, "saade teen hazaar", "Ramesh"),
  t("Abhisek ne 1800 diye", "money_received", "abhishek", 1800, "1800", "Abhisek"),
  t("Suresh bhai se 1100 mile", "money_received", "suresh", 1100, "1100", "Suresh bhai"),
  t("Sunita didi ko 450 diye", "i_paid", "sunita", 450, "450", "Sunita didi"),
  // Hindi (Devanagari)
  t("मैंने रमेश को 600 दिए", "i_paid", "ramesh", 600, "600", "रमेश"),
  t("सुरेश से 450 मिले", "money_received", "suresh", 450, "450", "सुरेश"),
  t("अभिषेक ने 1000 उधार लिए", "credit_given", "abhishek", 1000, "1000", "अभिषेक"),
  t("मेहता जी से 2200 मिले", "money_received", "mehta", 2200, "2200", "मेहता जी"),
  t("सुनीता को 900 देने हैं", "i_owe", "sunita", 900, "900", "सुनीता"),
  // English
  t("I gave Ramesh 500", "i_paid", "ramesh", 500, "500", "Ramesh", "en"),
  t("Suresh paid me 750", "money_received", "suresh", 750, "750", "Suresh", "en"),
  t("Sunita owes me 1200", "credit_given", "sunita", 1200, "1200", "Sunita", "en"),
  t("I owe Rajesh 900", "i_owe", "rajesh", 900, "900", "Rajesh", "en"),
  t("got 2000 from Mehta ji", "money_received", "mehta", 2000, "2000", "Mehta ji", "en"),
  // Kannada, Tamil, Telugu
  t("ರಮೇಶ್ ಗೆ 500 ಕೊಟ್ಟೆ", "i_paid", "ramesh", 500, "500", "ರಮೇಶ್", "kn"),
  t("ಸುರೇಶ್ 800 ಕೊಟ್ಟರು", "money_received", "suresh", 800, "800", "ಸುರೇಶ್", "kn"),
  t("ಅಭಿಷೇಕ್ 1500 ಸಾಲ ತೆಗೆದುಕೊಂಡರು", "credit_given", "abhishek", 1500, "1500", "ಅಭಿಷೇಕ್", "kn"),
  t("ரமேஷ் 500 கொடுத்தேன்", "i_paid", "ramesh", 500, "500", "ரமேஷ்", "ta"),
  t("சுரேஷ் 700 கொடுத்தார்", "money_received", "suresh", 700, "700", "சுரேஷ்", "ta"),
  t("రమేష్ కి 500 ఇచ్చాను", "i_paid", "ramesh", 500, "500", "రమేష్", "te"),
  t("సురేష్ 900 ఇచ్చాడు", "money_received", "suresh", 900, "900", "సురేష్", "te"),
];

/** The model's proposal for a sentence, right or with one mistake. */
export type Mistake = "none" | "times10" | "off_by_100" | "flip_direction" | "other_person" | "left_out_amount";
export const MISTAKES: Mistake[] = ["none", "times10", "off_by_100", "flip_direction", "other_person", "left_out_amount"];

const FLIP: Record<MoneyTool, MoneyTool> = { i_paid: "money_received", money_received: "i_paid", credit_given: "i_owe", i_owe: "credit_given" };
const OTHER: Record<string, string> = { ramesh: "Rajesh", rajesh: "Ramesh", suresh: "Sunita", sunita: "Suresh", abhishek: "Naveen", mehta: "Sharma ji", sharma: "Mehta ji", "credit:naveen": "Abhishek" };

export function proposal(x: Tricky, m: Mistake): AgentAction {
  const person = TRICKY_PEOPLE.find((p) => p.id === x.person)!;
  const party = m === "other_person" ? OTHER[x.person] : person.name;
  const amount = m === "times10" ? x.amount * 10 : m === "off_by_100" ? x.amount + 100 : m === "left_out_amount" ? null : x.amount;
  // off_by_100: the model is consistent with itself (its copy of her words is wrong too)
  const said = { amount: m === "off_by_100" ? String(x.amount + 100) : m === "left_out_amount" ? null : x.said.amount, name: x.said.name };
  const tool = m === "flip_direction" ? FLIP[x.tool] : x.tool;
  switch (tool) {
    case "credit_given": return { tool, party, amount, item: "", when: null, said };
    case "money_received": return { tool, party, amount, what: "payment", when: null, said };
    case "i_owe": return { tool, party, amount, reason: "", when: null, said };
    case "i_paid": return { tool, party, amount, reason: "", when: null, said };
  }
}
