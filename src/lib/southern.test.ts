// Kannada, Tamil and Telugu: the same diary sentences, understood offline and answered in the same language.
// Each sentence is written the way the phone's kn-IN / ta-IN / te-IN recogniser returns it (native script).
import { describe, expect, it } from "vitest";
import { parseUtterance } from "./parser";
import { demoHouseholds } from "./seed";
import { TEST_TODAY } from "./testset";
import { parseAmount } from "./numbers";
import { resolveDate } from "./dates";
import { spokenLanguage, fromSarvamLang } from "./spokenLang";
import { languageOf } from "./services";
import { parseCommand } from "./commands";
import { readBack, householdName } from "./phrases";
import { entryReadBack } from "./replies";
import { sarvamSpeakerFor, SARVAM_LANG } from "./upgrades";
import { RECOGNITION_LANG } from "./speech";
import { fromDevanagari, southernScript } from "./langs";

const H = demoHouseholds();
const ctx = { households: H, today: TEST_TODAY };
const YESTERDAY = "2026-11-27";

type Case = [say: string, expect: { intent: string; household?: string; type?: string; amount?: number; date?: string; tasks?: string[] }];

const CASES: Record<"kn" | "ta" | "te", Case[]> = {
  kn: [
    ["ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕಸ ಪಾತ್ರೆ ಆಯ್ತು", { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"] }],
    ["ವರ್ಮಾ ಅವರು ಐನೂರು ರೂಪಾಯಿ ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು", { intent: "log", household: "h-verma", type: "advance", amount: 500 }],
    ["ನಿನ್ನೆ ಗುಪ್ತಾ ಮನೆಯಲ್ಲಿ ರಜೆ", { intent: "log", household: "h-gupta", type: "leave", date: YESTERDAY }],
    ["ಶರ್ಮಾ ಅವರ ಲೆಕ್ಕ ಎಷ್ಟು", { intent: "total", household: "h-sharma" }],
  ],
  ta: [
    ["சர்மா வீட்டில் பெருக்கல் பாத்திரம் முடிந்தது", { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"] }],
    ["வர்மா ஐநூறு ரூபாய் அட்வான்ஸ் கொடுத்தாங்க", { intent: "log", household: "h-verma", type: "advance", amount: 500 }],
    ["நேற்று குப்தா வீட்டில் லீவு", { intent: "log", household: "h-gupta", type: "leave", date: YESTERDAY }],
    ["சர்மா கணக்கு எவ்வளவு", { intent: "total", household: "h-sharma" }],
  ],
  te: [
    ["శర్మ ఇంట్లో ఊడ్చడం గిన్నెలు అయ్యాయి", { intent: "log", household: "h-sharma", type: "work", tasks: ["jhaadu", "bartan"] }],
    ["వర్మ గారు ఐదు వందలు అడ్వాన్స్ ఇచ్చారు", { intent: "log", household: "h-verma", type: "advance", amount: 500 }],
    ["నిన్న గుప్తా ఇంట్లో సెలవు", { intent: "log", household: "h-gupta", type: "leave", date: YESTERDAY }],
    ["శర్మ గారి లెక్క ఎంత", { intent: "total", household: "h-sharma" }],
  ],
};

describe("offline understanding in Kannada, Tamil and Telugu", () => {
  for (const [lang, cases] of Object.entries(CASES)) {
    for (const [say, e] of cases) {
      it(`[${lang}] ${say}`, () => {
        const got = parseUtterance(say, ctx);
        expect(got.intent).toBe(e.intent);
        if (e.intent === "log") {
          const d = got.draft!;
          expect(d).toBeTruthy();
          if (e.household) expect(d.household_id).toBe(e.household);
          if (e.type) expect(d.type).toBe(e.type);
          if (e.amount) expect(d.amount).toBe(e.amount);
          if (e.date) expect(d.date).toBe(e.date);
          if (e.tasks) expect([...d.tasks].sort()).toEqual([...e.tasks].sort());
        }
        if (e.intent === "total" && e.household) expect(got.household_id).toBe(e.household);
      });
    }
  }
});

describe("numbers and dates", () => {
  const amounts: [string, number][] = [
    ["ಐನೂರು", 500], ["ಮುನ್ನೂರು", 300], ["ಎರಡು ಸಾವಿರ", 2000], ["ಮೂರು ಸಾವಿರದ ಐನೂರು", 3500], ["೫೦೦", 500],
    ["ஐநூறு", 500], ["முன்னூறு", 300], ["இரண்டாயிரம்", 2000], ["மூவாயிரத்து ஐநூறு", 3500], ["௫௦௦", 500],
    ["ఐదు వందలు", 500], ["మూడు వందలు", 300], ["రెండు వేలు", 2000], ["మూడు వేల ఐదు వందలు", 3500], ["౫౦౦", 500],
  ];
  for (const [say, n] of amounts) it(`${say} -> ${n}`, () => expect(parseAmount(say)).toBe(n));
  for (const w of ["ನಿನ್ನೆ", "நேற்று", "నిన్న"]) it(`${w} is yesterday`, () => expect(resolveDate(`${w} ರಜೆ`, TEST_TODAY).date).toBe(YESTERDAY));
});

describe("which language she spoke", () => {
  it("the script says the language", () => {
    expect(spokenLanguage("ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕಸ ಆಯ್ತು", undefined, "hi")).toBe("kn");
    expect(spokenLanguage("சர்மா கணக்கு எவ்வளவு", "en", "hi")).toBe("ta");
    expect(spokenLanguage("శర్మ గారి లెక్క ఎంత", undefined, "mr")).toBe("te");
    expect(languageOf("ಶರ್ಮಾ ಲೆಕ್ಕ ಎಷ್ಟು", "hi")).toBe("kn");
  });
  it("a bare yes keeps her language; Sarvam's code is trusted for Latin southern speech", () => {
    expect(spokenLanguage("ok", undefined, "ta")).toBe("ta");
    expect(spokenLanguage("romba nalla", "ta", "hi")).toBe("ta");
    expect(fromSarvamLang("kn-IN")).toBe("kn");
    expect(fromSarvamLang("te-IN")).toBe("te");
  });
  it("'Tamil la pesu' / 'ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡು' switch the spoken language", () => {
    expect(parseCommand("ಕನ್ನಡದಲ್ಲಿ ಮಾತಾಡು")).toMatchObject({ kind: "language", lang: "kn" });
    expect(parseCommand("தமிழில் பேசு")).toMatchObject({ kind: "language", lang: "ta" });
    expect(parseCommand("తెలుగులో మాట్లాడు")).toMatchObject({ kind: "language", lang: "te" });
  });
});

describe("answers in her language", () => {
  const sharma = H.find((h) => h.id === "h-sharma")!;
  it("names are written in her script, without 'ji'", () => {
    expect(fromDevanagari("शर्मा", "kn")).toBe("ಶರ್ಮಾ");
    expect(householdName(sharma, "kn", true)).toBe("ಶರ್ಮಾ");
    expect(southernScript(householdName(sharma, "ta", true))).toBe("ta");
    expect(southernScript(householdName(sharma, "te", true))).toBe("te");
  });
  for (const [l, ok, rupee] of [["kn", "ಸರಿನಾ?", "ರೂಪಾಯಿ"], ["ta", "சரியா?", "ரூபாய்"], ["te", "సరేనా?", "రూపాయలు"]] as const) {
    it(`[${l}] a read-back is in ${l} script and asks one short question`, () => {
      const d = parseUtterance(CASES[l][1][0], ctx).draft!;
      const ph = readBack(d, H, l, TEST_TODAY);
      expect(southernScript(ph.speech)).toBe(l);
      expect(ph.speech).toContain(ok);
      expect(ph.speech).toContain(`500 ${rupee}`);
      expect(ph.display).not.toMatch(/[ऀ-ॿ]/);
      const r = entryReadBack(d, { h: H.find((h) => h.id === "h-verma"), name: "Verma ji" }, TEST_TODAY, l)(l);
      expect(r.speechLang).toBe(l);
      expect(southernScript(r.speech)).toBe(l);
    });
  }
});

describe("voice set-up", () => {
  it("recogniser and Sarvam language codes", () => {
    expect([RECOGNITION_LANG.kn, RECOGNITION_LANG.ta, RECOGNITION_LANG.te]).toEqual(["kn-IN", "ta-IN", "te-IN"]);
    expect([SARVAM_LANG.kn, SARVAM_LANG.ta, SARVAM_LANG.te]).toEqual(["kn-IN", "ta-IN", "te-IN"]);
  });
  it("a saved Hindi voice is never used for Tamil", () => {
    expect(sarvamSpeakerFor("ta", "ishita_hi_social")).toBe("gokul_ta_narration");
    expect(sarvamSpeakerFor("hi", "ishita_hi_ads")).toBe("ishita_hi_ads");
    expect(sarvamSpeakerFor("kn")).toBe("chaitra_kn_conversation");
    expect(sarvamSpeakerFor("te", "pooja_te_conversation")).toBe("pooja_te_conversation");
  });
});

describe("names said in another script", () => {
  it("Mehta in Kannada, Tamil and Telugu finds the saved 'Mehta ji'", async () => {
    const { resolve } = await import("./assistant");
    const { newHousehold } = await import("./db");
    const hs = [newHousehold("Mehta ji", 4000, { id: "m", aliases: ["mehta", "मेहता"] }), newHousehold("Sharma ji", 3000, { id: "s", aliases: ["sharma", "शर्मा"] })];
    for (const q of ["ಮೆಹ್ತಾ ಅವರ ಲೆಕ್ಕ ಎಷ್ಟು?", "மேத்தா கணக்கு எவ்வளவு?", "మెహతా గారి లెక్క ఎంత?"]) {
      const r = resolve(q, hs, {}, { today: TEST_TODAY });
      expect(r.kind === "lookup" && r.partyId, q).toBe("m");
    }
  });
});
