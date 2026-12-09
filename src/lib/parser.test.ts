import { describe, expect, it } from "vitest";
import { applyCorrection, parseHouseholdAnswer, parseUtterance, parseYesNo } from "./parser";
import { demoHouseholds } from "./seed";
import { evaluateAll } from "./evaluate";
import { TEST_TODAY } from "./testset";
import { parseAmount } from "./numbers";
import { resolveDate } from "./dates";
import { readBack } from "./phrases";
import { GARAGE } from "../vocab/garage";

const H = demoHouseholds();
const ctx = { households: H, today: TEST_TODAY };

describe("30-line utterance test set (PRD target: 25/30)", () => {
  const { results, passed, total } = evaluateAll(H);
  for (const r of results) {
    it(`[${r.tc.lang}] ${r.tc.say}`, () => {
      expect(r.why).toEqual([]);
    });
  }
  it("meets the PRD target", () => {
    expect(total).toBe(30);
    expect(passed).toBeGreaterThanOrEqual(25);
  });
});

describe("numbers", () => {
  const cases: [string, number][] = [
    ["paanch sau", 500], ["teen sau", 300], ["do hazaar", 2000], ["dedh sau", 150], ["dhai hazaar", 2500],
    ["saadhe teen hazaar", 3500], ["teen hazaar paanch sau", 3500], ["sawa do sau", 225], ["paune teen sau", 275],
    ["₹1,500", 1500], ["500rs", 500], ["पांच सौ", 500], ["पाँच सौ", 500], ["डेढ़ हज़ार", 1500], ["५००", 500],
    ["पाचशे", 500], ["दोनशे", 200], ["अडीच हजार", 2500], ["तीन हजार", 3000], ["pachaas", 50], ["ek sau pachaas", 150], ["2k", 2000],
  ];
  for (const [say, n] of cases) it(`${say} -> ${n}`, () => expect(parseAmount(say)).toBe(n));
});

describe("dates (FR-08)", () => {
  it("no date word means today", () => expect(resolveDate("Sharma ji bartan", TEST_TODAY).date).toBe("2026-11-28"));
  it("kal is yesterday when logging", () => expect(resolveDate("kal chutti", TEST_TODAY).date).toBe("2026-11-27"));
  it("parson", () => expect(resolveDate("परसों", TEST_TODAY).date).toBe("2026-11-26"));
  it("weekday -> most recent", () => expect(resolveDate("shukravar", TEST_TODAY).date).toBe("2026-11-27"));
  it("same weekday -> today", () => expect(resolveDate("shanivar", TEST_TODAY).date).toBe("2026-11-28"));
});

describe("confirm / deny (FR-09)", () => {
  for (const w of ["haan", "ho", "sahi", "हाँ", "हो", "बरोबर", "theek hai"]) it(`${w} = yes`, () => expect(parseYesNo(w)).toBe("yes"));
  for (const w of ["nahi", "नहीं", "नाही", "nahi, teen sau"]) it(`${w} = no`, () => expect(parseYesNo(w)).toBe("no"));
});

describe("spoken correction (FR-10)", () => {
  const first = parseUtterance("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila", ctx).draft!;
  it("'Nahi, teen sau' changes the amount", () => {
    const r = applyCorrection("Nahi, teen sau", first, ctx)!;
    expect(r.draft.amount).toBe(300);
    expect(r.draft.household_id).toBe("h-sharma");
    expect(r.changed).toContain("amount");
  });
  it("'nahi, Verma ji' changes the household", () => {
    const r = applyCorrection("nahi, Verma ji", first, ctx)!;
    expect(r.draft.household_id).toBe("h-verma");
    expect(r.draft.amount).toBe(500);
  });
  it("'nahi, kal' changes the date", () => {
    expect(applyCorrection("nahi, kal", first, ctx)!.draft.date).toBe("2026-11-27");
  });
  it("bare 'nahi' carries no field -> null (app asks what to change)", () => {
    expect(applyCorrection("nahi", first, ctx)).toBeNull();
  });
  it("raw text is never edited by a correction", () => {
    expect(applyCorrection("Nahi, teen sau", first, ctx)!.draft.raw_text).toBe(first.raw_text);
  });
});

describe("unclear household (FR-11)", () => {
  it("unknown name is reported as missing, with the heard name", () => {
    const r = parseUtterance("Mehra ji ke yahan bartan ho gaya", ctx);
    expect(r.missing).toContain("household");
    expect(r.draft!.household_guess).toBe("mehra");
  });
  it("answer to 'Kaunse ghar?'", () => expect(parseHouseholdAnswer("Verma", ctx)).toBe("h-verma"));
  it("fuzzy: varma -> Verma", () => expect(parseHouseholdAnswer("varma ji", ctx)).toBe("h-verma"));
});

describe("read-back (template)", () => {
  it("matches the PRD flow sentence", () => {
    const d = parseUtterance("Sharma ji, jhaadu-bartan ho gaya, paanch sau advance mila.", ctx).draft!;
    expect(readBack(d, H, "hi", TEST_TODAY).display).toBe("Sharma ji — jhaadu, bartan, paanch sau rupaye advance. Sahi hai?");
  });
});

describe("add household by voice (FR-02)", () => {
  it("Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti", () => {
    const r = parseUtterance("Naya ghar, Mehta ji, chaar hazaar mahina, jhaadu-bartan, do chutti", ctx);
    expect(r.intent).toBe("add_household");
    expect(r.householdDraft).toMatchObject({ display_name: "Mehta ji", monthly_pay: 4000, allowed_leave_days: 2, agreed_tasks: ["jhaadu", "bartan"] });
  });
});

describe("persona swap: vocabulary, not code", () => {
  it("a garage sentence parses with the GARAGE vocabulary", () => {
    const garageH = [{ ...H[0], id: "c-ravi", display_name: "Ravi ji", aliases: ["ravi", "रवि"] }];
    const r = parseUtterance("Ravi ji ki gaadi ka puncture aur oil ho gaya", { households: garageH, today: TEST_TODAY, vocab: GARAGE });
    expect(r.draft!.tasks).toEqual(["puncture", "oil"]);
    expect(r.draft!.household_id).toBe("c-ravi");
  });
});

describe("English (en-IN) speech, used when the interface is English", () => {
  it("log work + advance", () => {
    const d = parseUtterance("Sharma ji, sweeping and dishes done, got 500 advance", ctx).draft!;
    expect(d).toMatchObject({ household_id: "h-sharma", type: "advance", amount: 500, tasks: ["jhaadu", "bartan"] });
  });
  it("log leave", () => {
    expect(parseUtterance("Verma ji, leave today", ctx).draft).toMatchObject({ household_id: "h-verma", type: "leave", date: "2026-11-28" });
  });
  it("log extra", () => {
    expect(parseUtterance("Gupta ji, party work, 200 extra", ctx).draft).toMatchObject({ household_id: "h-gupta", type: "extra", amount: 200, tasks: ["party"] });
  });
  it("log work yesterday", () => {
    expect(parseUtterance("Yesterday I did cooking at Gupta ji's house", ctx).draft).toMatchObject({ household_id: "h-gupta", type: "work", tasks: ["khana"], date: "2026-11-27" });
  });
  it("payday question", () => {
    const r = parseUtterance("How much does Sharma ji owe me?", ctx);
    expect(r.intent).toBe("total");
    expect(r.household_id).toBe("h-sharma");
  });
  it("today recap", () => expect(parseUtterance("Where did I work today?", ctx).intent).toBe("today"));
  it("add household", () => {
    const r = parseUtterance("New house, Mehta ji, 4000 a month, sweeping and dishes, 2 leave", ctx);
    expect(r.householdDraft).toMatchObject({ display_name: "Mehta ji", monthly_pay: 4000, allowed_leave_days: 2, agreed_tasks: ["jhaadu", "bartan"] });
  });
  it("yes / no / correction", () => {
    expect(parseYesNo("yes")).toBe("yes");
    expect(parseYesNo("correct")).toBe("yes");
    // "save it" / "likh do" in every language is a yes; "mat likho" / "don't save" is a cancel
    for (const y of ["save it", "likh do", "haan likh lo", "save karo", "सेव इट", "लिख दो", "लिहून घ्या", "ಸೇವ್ ಮಾಡಿ", "ಬರೆದುಕೊಳ್ಳಿ", "சேவ் பண்ணு", "రాసుకో"]) expect(parseYesNo(y), y).toBe("yes");
    for (const c of ["mat likho", "don't save", "मत लिखो", "नको लिहू"]) expect(parseYesNo(c), c).toBe("cancel");
    expect(parseYesNo("no, 300")).toBe("no");
    const first = parseUtterance("Sharma ji, got 500 advance", ctx).draft!;
    expect(applyCorrection("no, 300", first, ctx)!.draft.amount).toBe(300);
    expect(applyCorrection("no, Verma ji", first, ctx)!.draft.household_id).toBe("h-verma");
  });
  it("English read-back text", () => {
    const d = parseUtterance("Sharma ji, sweeping and dishes done, got 500 advance", ctx).draft!;
    expect(readBack(d, H, "hi", TEST_TODAY).en).toBe("Sharma ji — sweeping, dishes, ₹500 advance. Is that right?");
  });
});
