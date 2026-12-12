import type { Lang, ScreenLang } from "./types";
// Step 4 of the keyless parser: read amounts from digits or number words
// (sau, hazaar, dedh, dhai, saadhe, sawa, paune; Marathi shambhar, -she, deed, adich).
import { normalize, skeleton } from "./normalize";

const HI_ROMAN = (
  "ek do teen chaar paanch chhah saat aath nau das gyaarah baarah terah chaudah pandrah solah satrah athaarah unnees bees " +
  "ikkees baaees teyees chaubees pachchees chhabbees sattaaees atthaaees untees tees iktees battees taintees chauntees paintees chhattees saintees adtees untaalees chaalees " +
  "iktaalees bayaalees taintaalees chauvaalees paintaalees chhiyaalees saintaalees adtaalees unchaas pachaas ikyaavan baavan tirepan chauvan pachpan chhappan sattaavan atthaavan unsath saath " +
  "iksath baasath tiresath chaunsath painsath chhiyaasath sadsath adsath unhattar sattar ikhattar bahattar tihattar chauhattar pachhattar chhihattar sathattar athhattar unyaasi assi " +
  "ikyaasi bayaasi tiraasi chauraasi pachaasi chhiyaasi sattaasi atthaasi navaasi nabbe ikyaanave baanave tiraanave chauraanave pachaanave chhiyaanave sattaanave atthaanave ninyaanave"
).split(" ");

const HI_DEVA = (
  "एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस " +
  "इक्कीस बाईस तेईस चौबीस पच्चीस छब्बीस सत्ताईस अट्ठाईस उनतीस तीस इकतीस बत्तीस तैंतीस चौंतीस पैंतीस छत्तीस सैंतीस अड़तीस उनतालीस चालीस " +
  "इकतालीस बयालीस तैंतालीस चौवालीस पैंतालीस छियालीस सैंतालीस अड़तालीस उनचास पचास इक्यावन बावन तिरेपन चौवन पचपन छप्पन सत्तावन अट्ठावन उनसठ साठ " +
  "इकसठ बासठ तिरेसठ चौंसठ पैंसठ छियासठ सड़सठ अड़सठ उनहत्तर सत्तर इकहत्तर बहत्तर तिहत्तर चौहत्तर पचहत्तर छिहत्तर सतहत्तर अठहत्तर उन्यासी अस्सी " +
  "इक्यासी बयासी तिरासी चौरासी पचासी छियासी सत्तासी अट्ठासी नवासी नब्बे इक्यानवे बानवे तिरानवे चौरानवे पचानवे छियानवे सत्तानवे अट्ठानवे निन्यानवे"
).split(" ");

// Marathi: common values (amounts are nearly always round).
const MR: Record<string, number> = {
  एक: 1, दोन: 2, तीन: 3, चार: 4, पाच: 5, सहा: 6, सात: 7, आठ: 8, नऊ: 9, दहा: 10, अकरा: 11, बारा: 12, तेरा: 13, चौदा: 14, पंधरा: 15,
  सोळा: 16, सतरा: 17, अठरा: 18, एकोणीस: 19, वीस: 20, पंचवीस: 25, तीस: 30, पस्तीस: 35, चाळीस: 40, पंचेचाळीस: 45, पन्नास: 50,
  साठ: 60, सत्तर: 70, पंचाहत्तर: 75, ऐंशी: 80, नव्वद: 90,
  don: 2, paach: 5, pach: 5, saha: 6, nau: 9, daha: 10, akra: 11, bara: 12, pandhra: 15, vees: 20, panchvees: 25, chalis: 40, pannas: 50, ainshi: 80, navvad: 90,
};

// Kannada, Tamil, Telugu: the words people say for amounts (recognisers usually write digits, but not always).
const SOUTH: Record<string, number> = {
  // Kannada
  ಒಂದು: 1, ಎರಡು: 2, ಮೂರು: 3, ನಾಲ್ಕು: 4, ಐದು: 5, ಆರು: 6, ಏಳು: 7, ಎಂಟು: 8, ಒಂಬತ್ತು: 9, ಹತ್ತು: 10, ಹನ್ನೊಂದು: 11, ಹನ್ನೆರಡು: 12,
  ಹದಿನೈದು: 15, ಇಪ್ಪತ್ತು: 20, ಇಪ್ಪತ್ತೈದು: 25, ಮೂವತ್ತು: 30, ನಲವತ್ತು: 40, ಐವತ್ತು: 50, ಅರವತ್ತು: 60, ಎಪ್ಪತ್ತು: 70, ಎಪ್ಪತ್ತೈದು: 75, ಎಂಬತ್ತು: 80, ತೊಂಬತ್ತು: 90,
  ಇನ್ನೂರು: 200, ಮುನ್ನೂರು: 300, ನಾನೂರು: 400, ಐನೂರು: 500, ಆರುನೂರು: 600, ಏಳುನೂರು: 700, ಎಂಟುನೂರು: 800, ಒಂಬೈನೂರು: 900,
  // Tamil
  ஒன்று: 1, ஒரு: 1, இரண்டு: 2, ரெண்டு: 2, மூன்று: 3, மூணு: 3, நான்கு: 4, நாலு: 4, ஐந்து: 5, அஞ்சு: 5, ஆறு: 6, ஏழு: 7, எட்டு: 8, ஒன்பது: 9, பத்து: 10,
  இருபது: 20, இருபத்தைந்து: 25, இருபத்தஞ்சு: 25, முப்பது: 30, நாற்பது: 40, ஐம்பது: 50, அறுபது: 60, எழுபது: 70, எண்பது: 80, தொண்ணூறு: 90,
  இருநூறு: 200, முன்னூறு: 300, முந்நூறு: 300, நானூறு: 400, ஐநூறு: 500, அறுநூறு: 600, எழுநூறு: 700, எண்ணூறு: 800, தொள்ளாயிரம்: 900,
  இரண்டாயிரம்: 2000, ரெண்டாயிரம்: 2000, மூவாயிரம்: 3000, நாலாயிரம்: 4000, நான்காயிரம்: 4000, ஐயாயிரம்: 5000, அஞ்சாயிரம்: 5000,
  ஆறாயிரம்: 6000, ஏழாயிரம்: 7000, எட்டாயிரம்: 8000, ஒன்பதாயிரம்: 9000, பத்தாயிரம்: 10000,
  இரண்டாயிரத்து: 2000, ரெண்டாயிரத்து: 2000, மூவாயிரத்து: 3000, நாலாயிரத்து: 4000, நான்காயிரத்து: 4000, ஐயாயிரத்து: 5000, அஞ்சாயிரத்து: 5000,
  ஆறாயிரத்து: 6000, ஏழாயிரத்து: 7000, எட்டாயிரத்து: 8000, ஒன்பதாயிரத்து: 9000, பத்தாயிரத்து: 10000,
  // Telugu
  ఒకటి: 1, ఒక: 1, రెండు: 2, మూడు: 3, నాలుగు: 4, ఐదు: 5, అయిదు: 5, ఆరు: 6, ఏడు: 7, ఎనిమిది: 8, తొమ్మిది: 9, పది: 10,
  ఇరవై: 20, ముప్పై: 30, నలభై: 40, యాభై: 50, అరవై: 60, డెబ్బై: 70, ఎనభై: 80, తొంభై: 90,
  రెండొందలు: 200, మూడొందలు: 300, నాలుగొందలు: 400, ఐదొందలు: 500, అయిదొందలు: 500, ఆరొందలు: 600, ఏడొందలు: 700, ఎనిమిదొందలు: 800, తొమ్మిదొందలు: 900,
  వెయ్యి: 1000, వేయి: 1000,
};

const EXTRA_ROMAN: Record<string, number> = {
  char: 4, chaar: 4, panch: 5, paanch: 5, paach: 5, chhe: 6, che: 6, chah: 6, chhah: 6, chheh: 6, chha: 6, sat: 7, aath: 8,
  ek: 1, do: 2, dho: 2, tin: 3, teen: 3, das: 10, bis: 20, bees: 20, tis: 30, tees: 30, chalis: 40, chaalis: 40, pachas: 50, pachaas: 50,
  pachis: 25, pachees: 25, pacchis: 25, sath: 60, saath: 60, sattar: 70, assi: 80, asi: 80, nabbe: 90, nabe: 90, pachattar: 75, pachhattar: 75,
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twenty: 20, fifty: 50,
  eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19,
  thirty: 30, forty: 40, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
  // Kannada / Tamil / Telugu amounts in Latin letters (only words that are not also Hindi or English words)
  ondu: 1, eradu: 2, mooru: 3, naalku: 4, aidu: 5, hattu: 10, ippattu: 20, aivattu: 50, innooru: 200, munnooru: 300, naanooru: 400, ainooru: 500,
  rendu: 2, moonu: 3, naalu: 4, anju: 5, pathu: 10, irubathu: 20, aimbathu: 50, irunooru: 200, ainnooru: 500,
  okati: 1, moodu: 3, naalugu: 4, iravai: 20, yaabhai: 50, yabhai: 50,
};

const MULT: Record<string, number> = {
  sau: 100, so: 100, sow: 100, sao: 100, hundred: 100, shambhar: 100, shambar: 100, she: 100,
  hazaar: 1000, hazar: 1000, hajar: 1000, hajaar: 1000, hazzar: 1000, thousand: 1000,
  lakh: 100000, lac: 100000, laakh: 100000,
  "सौ": 100, "शंभर": 100, "शे": 100, "हजार": 1000, "हज़ार": 1000, "लाख": 100000,
  // Kannada, Tamil, Telugu
  "ನೂರು": 100, "ಸಾವಿರ": 1000, "ಸಾವಿರದ": 1000, "ಲಕ್ಷ": 100000,
  "நூறு": 100, "ஆயிரம்": 1000, "ஆயிரத்து": 1000, "லட்சம்": 100000,
  "వంద": 100, "వందలు": 100, "వందల": 100, "నూరు": 100, "వేలు": 1000, "వేల": 1000, "లక్ష": 100000, "లక్షలు": 100000,
  // crore, and the southern words in Latin letters
  crore: 10000000, karod: 10000000, karor: 10000000, "करोड़": 10000000, "करोड": 10000000, "कोटी": 10000000, "ಕೋಟಿ": 10000000, "கோடி": 10000000, "కోటి": 10000000,
  saavira: 1000, savira: 1000, saavirada: 1000, saaviram: 1000, nooru: 100, nuru: 100, aayiram: 1000, ayiram: 1000, aayirathu: 1000,
  veyyi: 1000, veyi: 1000, velu: 1000, vanda: 100, vandalu: 100, laksha: 100000, latcham: 100000, latsam: 100000,
};

// Fractions used as a stand-alone value: dedh sau = 150, dhai hazaar = 2500.
const FRACTION: Record<string, number> = {
  dedh: 1.5, derh: 1.5, dhed: 1.5, deedh: 1.5, ded: 1.5, deed: 1.5,
  dhai: 2.5, dhaai: 2.5, dhaee: 2.5, dhayi: 2.5, adhai: 2.5, adich: 2.5, adeech: 2.5, aadich: 2.5,
  "डेढ़": 1.5, "डेढ": 1.5, "दीड": 1.5, "ढाई": 2.5, "अढ़ाई": 2.5, "अडीच": 2.5,
  // "one and a half", "two and a half", ... in Kannada (-ವರೆ), Tamil (-அரை) and Telugu (-న్నర)
  "ಒಂದೂವರೆ": 1.5, "ಎರಡೂವರೆ": 2.5, "ಮೂರೂವರೆ": 3.5, "ನಾಲ್ಕೂವರೆ": 4.5,
  "ஒன்றரை": 1.5, "இரண்டரை": 2.5, "ரெண்டரை": 2.5, "மூன்றரை": 3.5, "மூணரை": 3.5, "நாலரை": 4.5,
  "ఒకటిన్నర": 1.5, "రెండున్నర": 2.5, "మూడున్నర": 3.5, "నాలుగున్నర": 4.5,
  // the same, written in Latin letters (a model's "amount_words", Hinglish-style typing)
  ondoovare: 1.5, onduvare: 1.5, ondhoovare: 1.5, ondovare: 1.5, eradoovare: 2.5, eraduvare: 2.5, erdoovare: 2.5, mooroovare: 3.5, mooruvare: 3.5, naalkoovare: 4.5, nalkuvare: 4.5,
  onnarai: 1.5, onrarai: 1.5, onnara: 1.5, irandarai: 2.5, rendarai: 2.5, rendara: 2.5, moonarai: 3.5, naalarai: 4.5,
  okatinnara: 1.5, okatinara: 1.5, rendunnara: 2.5, rendunara: 2.5, moodunnara: 3.5, naalugunnara: 4.5,
};
// Modifiers that change the NEXT number: saadhe teen = 3.5, sawa do = 2.25, paune teen = 2.75.
const MODIFIER: Record<string, number> = {
  saadhe: 0.5, sadhe: 0.5, saade: 0.5, sade: 0.5, sarhe: 0.5, saarhe: 0.5,
  sawa: 0.25, sava: 0.25, savva: 0.25, savaa: 0.25,
  paune: -0.25, pone: -0.25, paone: -0.25, paavne: -0.25, pavne: -0.25,
  "साढ़े": 0.5, "साढे": 0.5, "साडे": 0.5, "सवा": 0.25, "सव्वा": 0.25, "पौने": -0.25, "पावणे": -0.25,
};
// Tokens that may sit inside a number without ending it ("teen hazaar aur paanch sau").
const GLUE = new Set(["aur", "और", "ani", "aani", "आणि", "and", "ಮತ್ತು", "மற்றும்", "మరియు"]);

const VALUE = new Map<string, number>();
const SKEL = new Map<string, number>();
function addValue(word: string, v: number) {
  const w = normalize(word);
  VALUE.set(w, v);
  if (!/[ऀ-ॿ]/.test(w)) SKEL.set(skeleton(w), v);
}
HI_ROMAN.forEach((w, i) => addValue(w, i + 1));
HI_DEVA.forEach((w, i) => addValue(w, i + 1));
Object.entries(MR).forEach(([w, v]) => addValue(w, v));
Object.entries(SOUTH).forEach(([w, v]) => addValue(w, v));
Object.entries(EXTRA_ROMAN).forEach(([w, v]) => addValue(w, v));
addValue("छः", 6);
addValue("छे", 6);
addValue("पाँच", 5);
addValue("पांच", 5);

const norm = (rec: Record<string, number>) => {
  const m = new Map<string, number>();
  for (const [k, v] of Object.entries(rec)) m.set(normalize(k), v);
  return m;
};
const MULT_N = norm(MULT);
const FRACTION_N = norm(FRACTION);
const MODIFIER_N = norm(MODIFIER);

function baseValue(tok: string): number | null {
  if (VALUE.has(tok)) return VALUE.get(tok)!;
  if (!/[ऀ-ॿ]/.test(tok)) {
    const s = skeleton(tok);
    if (SKEL.has(s)) return SKEL.get(s)!;
  }
  return null;
}

type Piece =
  | { kind: "num"; v: number }
  | { kind: "frac"; v: number }
  | { kind: "mod"; v: number }
  | { kind: "mult"; v: number }
  | { kind: "glue" }
  | { kind: "currency" };

const CURRENCY = new Set(["rs", "₹", "rupaye", "rupay", "rupee", "rupees", "rupya", "rupiya", "रुपये", "रुपए", "रुपया", "रुपयां", "रूपये",
  "ರೂಪಾಯಿ", "ರೂಪಾಯಿಗಳು", "ರೂ", "ರುಪಾಯಿ", "ரூபாய்", "ரூவா", "ரூ", "రూపాయలు", "రూపాయి", "రూ"]);

/** Classify one token, splitting Marathi "-she" compounds (पाचशे = 5 x 100). */
function classify(tok: string): Piece[] | null {
  if (/^\d+(\.\d+)?$/.test(tok)) return [{ kind: "num", v: parseFloat(tok) }];
  if (CURRENCY.has(tok)) return [{ kind: "currency" }];
  if (GLUE.has(tok)) return [{ kind: "glue" }];
  if (MULT_N.has(tok)) return [{ kind: "mult", v: MULT_N.get(tok)! }];
  if (FRACTION_N.has(tok)) return [{ kind: "frac", v: FRACTION_N.get(tok)! }];
  if (MODIFIER_N.has(tok)) return [{ kind: "mod", v: MODIFIER_N.get(tok)! }];
  const b = baseValue(tok);
  if (b !== null) return [{ kind: "num", v: b }];
  // Marathi compounds: पाचशे, तीनशे, दीडशे, paachshe, teenshe
  for (const suf of ["शे", "she", "से"]) {
    if (tok.endsWith(suf) && tok.length > suf.length + 1) {
      const head = tok.slice(0, -suf.length);
      const hv = FRACTION_N.get(head) ?? baseValue(head);
      if (hv != null) return [{ kind: "num", v: hv }, { kind: "mult", v: 100 }];
    }
  }
  // Hindi glued: "paanchsau", "teenhazaar"
  for (const [m, mv] of MULT_N) {
    if (m.length >= 3 && tok.endsWith(m) && tok.length > m.length + 1) {
      const head = tok.slice(0, -m.length);
      const hv = FRACTION_N.get(head) ?? baseValue(head);
      if (hv != null) return [{ kind: "num", v: hv }, { kind: "mult", v: mv }];
    }
  }
  return null;
}

export interface NumberRun {
  value: number;
  start: number; // token index
  end: number; // token index (inclusive)
  hasMultiplier: boolean;
  hasDigits: boolean;
}

/** Find every number expressed in the tokens. */
export function findNumbers(tokens: string[]): NumberRun[] {
  const runs: NumberRun[] = [];
  let total = 0;
  let cur = 0;
  let mod = 0;
  let active = false;
  let start = -1;
  let last = -1;
  let hasMult = false;
  let hasDigits = false;

  const close = () => {
    if (active) {
      const value = Math.round(total + cur);
      if (value > 0) runs.push({ value, start, end: last, hasMultiplier: hasMult, hasDigits });
    }
    total = 0; cur = 0; mod = 0; active = false; start = -1; hasMult = false; hasDigits = false;
  };

  tokens.forEach((tok, i) => {
    const pieces = classify(tok);
    if (!pieces) { close(); return; }
    for (const p of pieces) {
      if (p.kind === "currency") { if (active) last = i; continue; }
      if (p.kind === "glue") { continue; }
      if (!active) { active = true; start = i; }
      last = i;
      if (p.kind === "num" || p.kind === "frac") {
        if (/^\d/.test(tok)) hasDigits = true;
        // A new plain number right after a completed hundreds/thousands group starts the remainder.
        cur += p.v + mod;
        mod = 0;
      } else if (p.kind === "mod") {
        mod = p.v;
      } else if (p.kind === "mult") {
        hasMult = true;
        // "sava sau" = 125, "paune hazaar" = 750: a modifier right before a multiplier works on one
        const base = cur === 0 ? 1 + mod : cur;
        mod = 0;
        if (p.v >= 1000) {
          total += base * p.v;
          cur = 0;
        } else {
          // "do sau" = 200; "teen hazaar paanch sau": total=3000, cur=5 -> 500
          cur = base * p.v;
          total += cur;
          cur = 0;
        }
      }
    }
  });
  close();
  return runs;
}

// Words that count time or things, not rupees: "ek hafta", "do din", "teen ghante", "15 din".
const UNITS = new Set([
  "din", "dino", "dinon", "dinn", "hafta", "hafte", "haftey", "hafton", "mahina", "mahine", "mahino", "mahinon", "saal", "sal", "varsh",
  "ghanta", "ghante", "ghanton", "minute", "minat", "mint", "baar", "bar", "dafa", "dafaa", "kilo", "kg", "log", "logon", "baccha", "bacche",
  "kamra", "kamre", "room", "ghar", "gharon", "tarikh", "taarikh", "week", "weeks", "day", "days", "month", "months", "hour", "hours", "times",
  "दिन", "दिनों", "हफ्ता", "हफ्ते", "हफ्तों", "हप्ता", "हप्ते", "आठवडा", "आठवडे", "आठवड्यात", "महिना", "महीना", "महीने", "महिने", "महिन्यात",
  "साल", "वर्ष", "घंटा", "घंटे", "घंटों", "तास", "मिनट", "मिनिट", "बार", "वेळा", "वेळ", "दफा", "दिवस", "दिवसांनी", "किलो", "लोग", "लोक",
  "बच्चे", "कमरे", "खोल्या", "तारीख",
  "ದಿನ", "ದಿನಗಳು", "ವಾರ", "ತಿಂಗಳು", "ಗಂಟೆ", "ಸಲ", "நாள்", "நாட்கள்", "நாளு", "வாரம்", "மாதம்", "மணி", "தடவை", "முறை",
  "రోజు", "రోజులు", "వారం", "నెల", "గంట", "గంటలు", "సార్లు", "సారి",
]);

/**
 * Is this number about money? Not when it counts time or things ("ek hafta", "do din", "15 din"), and not a
 * bare small number word ("ek", "do") with no rupee word next to it: no wage, advance or bill is ₹1-₹9,
 * while "ek" also means "a/one" in ordinary speech. "₹5", "paanch rupaye" and "do sau" still count.
 */
export function isMoneyRun(tokens: string[], run: NumberRun): boolean {
  const near = tokens.slice(Math.max(0, run.start - 1), run.end + 2);
  if (near.some((t) => CURRENCY.has(t))) return true;
  if (!run.hasMultiplier && run.value < 100 && UNITS.has(tokens[run.end + 1] ?? "")) return false;
  if (!run.hasMultiplier && !run.hasDigits && run.value < 10) return false;
  return true;
}

/** The amount of money in a sentence: the largest number mentioned. */
export function parseAmount(text: string): number | null {
  const tokens = normalize(text).split(" ").filter(Boolean);
  const runs = findNumbers(tokens);
  if (!runs.length) return null;
  return Math.max(...runs.map((r) => r.value));
}

// ---------- amount -> words (read-back must say amounts as words) ----------

function hiRomanWords(n: number): string {
  if (n <= 0) return "shunya";
  const parts: string[] = [];
  const lakh = Math.floor(n / 100000);
  const thousand = Math.floor((n % 100000) / 1000);
  const hundred = Math.floor((n % 1000) / 100);
  const rest = n % 100;
  // Natural shortcuts: 1500 dedh hazaar, 2500 dhai hazaar, 3500 saadhe teen hazaar, 150 dedh sau, 250 dhai sau
  if (!lakh && n % 100 === 0 && n >= 1000 && n < 100000) {
    if (n === 1500) return "dedh hazaar";
    if (n === 2500) return "dhai hazaar";
    if (n % 1000 === 500 && n > 2500) return `saadhe ${HI_ROMAN[Math.floor(n / 1000) - 1]} hazaar`;
  }
  if (n === 150) return "dedh sau";
  if (n === 250) return "dhai sau";
  if (lakh) parts.push(`${hiRomanWords(lakh)} lakh`);
  if (thousand) parts.push(`${HI_ROMAN[thousand - 1]} hazaar`);
  if (hundred) parts.push(`${HI_ROMAN[hundred - 1]} sau`);
  if (rest) parts.push(HI_ROMAN[rest - 1]);
  return parts.join(" ");
}

export function amountWords(n: number, lang: Lang): string {
  if (lang === "hi") return hiRomanWords(n);
  return formatINR(n);
}

const MR_WORDS = ("एक दोन तीन चार पाच सहा सात आठ नऊ दहा अकरा बारा तेरा चौदा पंधरा सोळा सतरा अठरा एकोणीस वीस " +
  "एकवीस बावीस तेवीस चोवीस पंचवीस सव्वीस सत्तावीस अठ्ठावीस एकोणतीस तीस एकतीस बत्तीस तेहतीस चौतीस पस्तीस छत्तीस सदतीस अडतीस एकोणचाळीस चाळीस " +
  "एकेचाळीस बेचाळीस त्रेचाळीस चव्वेचाळीस पंचेचाळीस सेहेचाळीस सत्तेचाळीस अठ्ठेचाळीस एकोणपन्नास पन्नास एकावन्न बावन्न त्रेपन्न चौपन्न पंचावन्न छप्पन्न सत्तावन्न अठ्ठावन्न एकोणसाठ साठ " +
  "एकसष्ट बासष्ट त्रेसष्ट चौसष्ट पासष्ट सहासष्ट सदुसष्ट अडुसष्ट एकोणसत्तर सत्तर एकाहत्तर बहात्तर त्र्याहत्तर चौऱ्याहत्तर पंचाहत्तर शहात्तर सत्त्याहत्तर अठ्ठ्याहत्तर एकोणऐंशी ऐंशी " +
  "एक्याऐंशी ब्याऐंशी त्र्याऐंशी चौऱ्याऐंशी पंच्याऐंशी शहाऐंशी सत्त्याऐंशी अठ्ठ्याऐंशी एकोणनव्वद नव्वद एक्याण्णव ब्याण्णव त्र्याण्णव चौऱ्याण्णव पंच्याण्णव शहाण्णव सत्त्याण्णव अठ्ठ्याण्णव नव्याण्णव").split(" ");
const EN_SMALL = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
export function spokenNumber(n: number, l: ScreenLang): string {
  // Kannada, Tamil and Telugu: digits, which Sarvam's and the phone's voices read out correctly in each language
  // (the words change form when joined, e.g. ಎರಡು ಸಾವಿರ / ಎರಡು ಸಾವಿರದ ಐನೂರು, so writing them out is easy to get wrong).
  if (l === "kn" || l === "ta" || l === "te") return String(n);
  if (n < 0) return ({hi:"ऋण",mr:"उणे",en:"minus"}[l])+" "+spokenNumber(-n,l);
  // Spoken the way people say it: "ज़ीरो रुपये" in Hindi; Marathi keeps "शून्य".
  if (!n) return l === "en" ? "zero" : l === "hi" ? "ज़ीरो" : "शून्य";
  for (const [size, label] of [[10000000,{hi:"करोड़",mr:"कोटी",en:"crore"}],[100000,{hi:"लाख",mr:"लाख",en:"lakh"}],[1000,{hi:"हजार",mr:"हजार",en:"thousand"}],[100,{hi:"सौ",mr:"शे",en:"hundred"}]] as const) {
    if (n < size) continue;
    const count=Math.floor(n/size), rest=n%size;
    const top=l==="mr" && size===100 ? ["","शंभर","दोनशे","तीनशे","चारशे","पाचशे","सहाशे","सातशे","आठशे","नऊशे"][count] : spokenNumber(count,l)+" "+label[l];
    return top+(rest ? " "+spokenNumber(rest,l) : "");
  }
  if(l==="mr") return MR_WORDS[n-1];
  if(l==="hi") return HI_DEVA[n-1];
  if(n<20) return EN_SMALL[n];
  return "zero ten twenty thirty forty fifty sixty seventy eighty ninety".split(" ")[Math.floor(n/10)]+(n%10?" "+EN_SMALL[n%10]:"");
}

/** Indian digit grouping: 260000 -> 2,60,000 */
export function formatINR(n: number): string {
  const neg = n < 0;
  const s = String(Math.abs(Math.round(n)));
  if (s.length <= 3) return (neg ? "-" : "") + s;
  const last3 = s.slice(-3);
  const head = s.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ",");
  return (neg ? "-" : "") + head + "," + last3;
}
