// The 30-line utterance test set (PRD success metric: 25 of 30 parsed correctly for the demo).
// Shared by the unit tests (src/lib/parser.test.ts) and the in-app "Test bench" screen,
// so anyone - including an automated evaluator - can watch the parser score itself.
// Reference "today" is Saturday 28 Nov 2026.
import type { EntryType, Intent } from "./types";

export interface TestCase {
  lang: "hi" | "mr" | "hinglish";
  say: string;
  expect: {
    intent: Intent;
    household?: string | null; // household id
    type?: EntryType | null;
    tasks?: string[];
    amount?: number | null;
    date?: string;
    month?: string;
  };
}

export const TEST_TODAY = new Date(2026, 10, 28); // Sat 28 Nov 2026

export const TEST_SET: TestCase[] = [
  // ---- the PRD's own acceptance sentences (Hinglish, Latin script) ----
  { lang: "hinglish", say: "Sharma ji, jhaadu-bartan ho gaya", expect: { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"], date: "2026-11-28" } },
  { lang: "hinglish", say: "Aaj Verma ji ke yahan chutti", expect: { intent: "log", household: "h-verma", type: "leave", date: "2026-11-28" } },
  { lang: "hinglish", say: "Sharma ji, paanch sau advance mila", expect: { intent: "log", household: "h-sharma", type: "advance", amount: 500 } },
  { lang: "hinglish", say: "Gupta ji ke yahan party ka kaam, do sau extra", expect: { intent: "log", household: "h-gupta", type: "extra", tasks: ["party"], amount: 200 } },
  { lang: "hinglish", say: "Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila.", expect: { intent: "log", household: "h-sharma", type: "advance", tasks: ["jhaadu", "bartan"], amount: 500 } },
  { lang: "hinglish", say: "Sharma ji se paanch sau advance liya", expect: { intent: "log", household: "h-sharma", type: "advance", amount: 500 } },
  { lang: "hinglish", say: "Sharma ji ka kitna hua?", expect: { intent: "total", household: "h-sharma", month: "2026-11" } },
  { lang: "hinglish", say: "Aaj kahan kaam kiya?", expect: { intent: "today", date: "2026-11-28" } },
  // ---- dates (FR-08) ----
  { lang: "hinglish", say: "Kal Verma ji ke yahan bartan kapde kiya", expect: { intent: "log", household: "h-verma", type: "work", tasks: ["bartan", "kapde"], date: "2026-11-27" } },
  { lang: "hinglish", say: "Parson Gupta ji ke ghar chutti thi", expect: { intent: "log", household: "h-gupta", type: "leave", date: "2026-11-26" } },
  { lang: "hinglish", say: "Somvar ko Sharma ji ke yahan pocha kiya", expect: { intent: "log", household: "h-sharma", type: "work", tasks: ["pocha"], date: "2026-11-23" } },
  { lang: "hinglish", say: "15 tarikh ko Verma ji se do hazaar udhaar liya", expect: { intent: "log", household: "h-verma", type: "advance", amount: 2000, date: "2026-11-15" } },
  // ---- number words ----
  { lang: "hinglish", say: "Gupta ji dedh sau extra mehmaan aaye the", expect: { intent: "log", household: "h-gupta", type: "extra", amount: 150 } },
  { lang: "hinglish", say: "Verma ji ne dhai hazaar advance diye", expect: { intent: "log", household: "h-verma", type: "advance", amount: 2500 } },
  { lang: "hinglish", say: "Sharma ji saadhe teen sau extra deep cleaning", expect: { intent: "log", household: "h-sharma", type: "extra", amount: 350, tasks: ["deep_clean"] } },
  { lang: "hinglish", say: "sharmaji 1500 advance", expect: { intent: "log", household: "h-sharma", type: "advance", amount: 1500 } },
  // ---- Hindi, Devanagari (what Chrome's hi-IN recogniser returns) ----
  { lang: "hi", say: "शर्मा जी झाड़ू बर्तन हो गया", expect: { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"] } },
  { lang: "hi", say: "आज वर्मा जी के यहां छुट्टी", expect: { intent: "log", household: "h-verma", type: "leave", date: "2026-11-28" } },
  { lang: "hi", say: "शर्मा जी से ₹500 एडवांस मिला", expect: { intent: "log", household: "h-sharma", type: "advance", amount: 500 } },
  { lang: "hi", say: "गुप्ता जी के यहां पार्टी का काम 200 एक्स्ट्रा", expect: { intent: "log", household: "h-gupta", type: "extra", tasks: ["party"], amount: 200 } },
  { lang: "hi", say: "वर्मा जी का कितना हुआ", expect: { intent: "total", household: "h-verma" } },
  { lang: "hi", say: "कल गुप्ता जी के घर खाना बनाया", expect: { intent: "log", household: "h-gupta", type: "work", tasks: ["khana"], date: "2026-11-27" } },
  { lang: "hi", say: "शर्मा जी पिछले महीने का हिसाब कितना हुआ", expect: { intent: "total", household: "h-sharma", month: "2026-10" } },
  // ---- Marathi (mr-IN) ----
  { lang: "mr", say: "शर्मा काकू झाडू भांडी झाली", expect: { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"] } },
  { lang: "mr", say: "आज वर्मांकडे सुट्टी", expect: { intent: "log", household: "h-verma", type: "leave", date: "2026-11-28" } },
  { lang: "mr", say: "गुप्ते काकूंकडून पाचशे रुपये उचल घेतली", expect: { intent: "log", household: "h-gupta", type: "advance", amount: 500 } },
  { lang: "mr", say: "शर्मा मॅडम कडे पाहुणे आले दोनशे जास्त", expect: { intent: "log", household: "h-sharma", type: "extra", tasks: ["mehmaan"], amount: 200 } },
  { lang: "mr", say: "काल गुप्ता ताईंकडे जेवण केलं", expect: { intent: "log", household: "h-gupta", type: "work", tasks: ["khana"], date: "2026-11-27" } },
  { lang: "mr", say: "शर्मा ताईंचा हिशोब किती झाला", expect: { intent: "total", household: "h-sharma" } },
  { lang: "mr", say: "आज कुठे काम केलं", expect: { intent: "today", date: "2026-11-28" } },
];
