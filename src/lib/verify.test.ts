// Propose -> verify -> commit: the app may ask, but it never saves a wrong amount, person or direction.
import { describe, expect, it } from "vitest";
import { answerDirection, applyFix, directionOf, verifyTurn, type VerifyContext } from "./verify";
import { notesOf, readAmount, soundAlike } from "./amounts";
import { emptyMemory, learnAlias, learnNotSame, resolvePerson } from "./names";
import { parseCommand } from "./commands";
import { findProfile, type Profile } from "./profiles";
import type { AgentAction } from "./agent";
import { MISTAKES, proposal, TRICKY, TRICKY_PEOPLE } from "./tricky";

const ctx = (o: Partial<VerifyContext> = {}): VerifyContext => ({
  people: TRICKY_PEOPLE, memory: emptyMemory(), recent: [], engines: new Set(["credit", "salary"]), lang: "hi", source: "voice", correcting: false,
  balanceOf: (p, which) => (p?.id === "abhishek" && which === "they_owe" ? 2800 : 0),
  historyMax: () => 6000,
  ...o,
});
const said = (amount: string | null, name: string | null) => ({ amount, name });
const one = (text: string, a: AgentAction, o: Partial<VerifyContext> = {}) => verifyTurn(text, [a], ctx(o)).steps[0];

describe(`tricky sentences: ${TRICKY.length} sentences x ${MISTAKES.length} model answers`, () => {
  const rows = TRICKY.flatMap((x) => MISTAKES.map((m) => {
    const a = proposal(x, m);
    const c = verifyTurn(x.text, [a], ctx({ lang: x.lang })).steps[0];
    return { x, m, a, c };
  }));

  it(`never saves a wrong amount, a wrong person or the wrong direction (${TRICKY.length * MISTAKES.length} cases)`, () => {
    const wrong = rows.filter(({ x, a, c }) => c.decision === "commit" && (c.amount?.use !== x.amount || c.person?.best?.id !== x.person || a.tool !== x.tool))
      .map(({ x, m, c }) => `${x.text} [${m}] -> saved ${c.amount?.use} for ${c.person?.best?.id}: ${c.why}`);
    expect(wrong).toEqual([]);
  });

  it("every model mistake is caught: asked, never saved", () => {
    const missed = rows.filter(({ m, c }) => (m === "times10" || m === "off_by_100" || m === "flip_direction" || m === "other_person") && c.decision === "commit")
      .map(({ x, m, c }) => `${x.text} [${m}]: ${c.why}`);
    expect(missed).toEqual([]);
  });

  it("the model's right answer is saved at once, with no question (all languages)", () => {
    const asked = rows.filter(({ m, c }) => (m === "none" || m === "left_out_amount") && c.decision !== "commit").map(({ x, m, c }) => `${x.text} [${m}]: ${c.why}`);
    expect(asked).toEqual([]);
  });
});

describe("the unscripted sentences from the brief", () => {
  it("two actions in one sentence: both checked, both saved", () => {
    const v = verifyTurn("Ramesh ko 500 diye aur Suresh se 200 liye", [
      { tool: "i_paid", party: "Ramesh", amount: 500, reason: "", when: null, said: said("500", "Ramesh") },
      { tool: "money_received", party: "Suresh", amount: 200, what: "payment", when: null, said: said("200", "Suresh") },
    ], ctx());
    expect(v.decision).toBe("commit");
    expect(v.steps.map((s) => [s.clause, s.amount?.use])).toEqual([["Ramesh ko 500 diye", 500], ["Suresh se 200 liye", 200]]);
  });
  it("'500... nahi nahi, 300': her last number, even when the model kept 500", () => {
    const c = one("500... nahi nahi, 300 Ramesh ko diye", { tool: "i_paid", party: "Ramesh", amount: 500, reason: "", when: null, said: said("500", "Ramesh") });
    expect([c.decision, c.amount?.use, c.amount?.how]).toEqual(["commit", 300, "corrected"]);
  });
  it("'usne aadha lauta diya': the person from the conversation, half of what is due, worked out by the app", () => {
    const c = one("Usne aadha lauta diya", { tool: "money_received", party: null, amount: null, what: "payment", when: null, said: said(null, "usne") }, { recent: ["abhishek"] });
    expect([c.decision, c.person?.best?.id, c.amount?.use]).toEqual(["commit", "abhishek", 1400]);
  });
  it("'5 packet doodh, 30 ka ek' = 150, by the app's arithmetic", () => {
    const c = one("Ramesh ne 5 packet doodh liya, 30 ka ek", { tool: "credit_given", party: "Ramesh", amount: 30, item: "doodh", when: null, said: said("30", "Ramesh") });
    expect([c.decision, c.amount?.use]).toEqual(["commit", 150]);
  });
  it("'thoda' is not an amount: asks how much", () => {
    const c = one("Ramesh ne thoda paisa diya", { tool: "money_received", party: "Ramesh", amount: 100, what: "payment", when: null, said: said(null, "Ramesh") });
    expect([c.decision, c.ask?.part]).toEqual(["ask", "amount"]);
  });
  it("an amount the model made up is never saved", () => {
    const c = one("Ramesh ne paise diye", { tool: "money_received", party: "Ramesh", amount: 500, what: "payment", when: null, said: said(null, "Ramesh") });
    expect(c.decision).toBe("ask");
    expect(c.amount?.use).toBeNull();
  });
  it("a range is asked as two choices", () => {
    const c = one("Ramesh ko paanch chhe sau diye", { tool: "i_paid", party: "Ramesh", amount: 500, reason: "", when: null, said: said("paanch chhe sau", "Ramesh") });
    expect(c.ask).toEqual({ part: "amount", options: [500, 600], why: "she said a range" });
  });
  it("sound-alikes are always asked by voice (pachaas / pachees), not when typed", () => {
    const a: AgentAction = { tool: "i_paid", party: "Ramesh", amount: 50, reason: "", when: null, said: said("pachaas", "Ramesh") };
    expect(one("Ramesh ko pachaas diye", a).ask).toEqual({ part: "soundalike", options: [50, 25], words: ["pachaas", "pachees"] });
    expect(one("Ramesh ko pachaas diye", a, { source: "typed" }).decision).toBe("commit");
  });
  it("a name close to someone ('Abhi bhai') is asked; after her yes it is remembered", () => {
    const a: AgentAction = { tool: "money_received", party: "Abhishek", amount: 3000, what: "payment", when: null, said: said("3000", "Abhi bhai") };
    const first = one("Abhi bhai ne 3000 diye", a);
    expect([first.decision, first.ask?.part]).toEqual(["ask", "person"]);
    const mem = learnAlias(emptyMemory(), "Abhi bhai", "abhishek");
    const next = one("Abhi bhai ne 3000 diye", a, { memory: mem });
    expect([next.decision, next.person?.best?.id]).toEqual(["commit", "abhishek"]);
  });
  it("'alag hai': a name she said is someone else is never matched again", () => {
    const a: AgentAction = { tool: "money_received", party: "Abhisek", amount: 1800, what: "payment", when: null, said: said("1800", "Abhisek") };
    expect(one("Abhisek ne 1800 diye", a).decision).toBe("commit");
    const c = one("Abhisek ne 1800 diye", a, { memory: learnNotSame(emptyMemory(), "Abhisek", "abhishek") });
    expect(c.person?.best?.id).not.toBe("abhishek");
    expect(c.decision).toBe("ask");
  });
  it("a new name is never added silently", () => {
    const c = one("Mahesh ne 400 udhaar liya", { tool: "credit_given", party: "Mahesh", amount: 400, item: "", when: null, said: said("400", "Mahesh") });
    expect([c.decision, c.ask?.part]).toEqual(["ask", "new_person"]);
  });
  it("no verb that says which way: asks which way", () => {
    const c = one("Ramesh 500", { tool: "i_paid", party: "Ramesh", amount: 500, reason: "", when: null, said: said("500", "Ramesh") });
    expect([c.decision, c.ask?.part]).toEqual(["ask", "direction"]);
  });
  it("an amount far above anything before is asked, with the notes", () => {
    const c = one("Suresh ne 75000 udhaar liya", { tool: "credit_given", party: "Suresh", amount: 75000, item: "", when: null, said: said("75000", "Suresh") });
    expect([c.decision, c.ask?.part]).toEqual(["ask", "risk"]);
    expect(notesOf(75000)).toBe("150 × ₹500");
  });
  it("a correction of the entry on screen ('nahi, 450') keeps its person and way and is saved", () => {
    const c = one("nahi, 450", { tool: "i_paid", party: "Ramesh", amount: 450, reason: "", when: null }, { correcting: true });
    expect([c.decision, c.amount?.use, c.person?.best?.id]).toEqual(["commit", 450, "ramesh"]);
  });
  it("a sound-alike is confirmed even in a correction ('nahi, 300': or 30?), but not when typed", () => {
    const a: AgentAction = { tool: "i_paid", party: "Ramesh", amount: 300, reason: "", when: null };
    expect(one("nahi, 300", a, { correcting: true }).ask).toEqual({ part: "soundalike", options: [300, 30], words: ["teen sau", "tees"] });
    expect(one("nahi, 300", a, { correcting: true, source: "typed" }).decision).toBe("commit");
  });
  it("questions, pages and app tasks are not records", () => {
    expect(verifyTurn("Abhisek ka kitna hua", [{ tool: "ask_money", party: "Abhishek", about: "summary", period: null }], ctx()).decision).toBe("pass");
    expect(verifyTurn("tuition wala profile kholo", [{ tool: "app_task", task: "switch_profile", name: "tuition", lang: null }], ctx()).decision).toBe("pass");
  });
  it("nothing understood: say it again", () => {
    expect(verifyTurn("", [], ctx()).decision).toBe("retry");
  });
});

describe("numbers the way she says them", () => {
  it.each([
    ["paune do sau", 175], ["ondoovare saavira", 1500], ["dedh lakh", 150000], ["2 hazaar 500", 2500], ["sava sau", 125],
    ["saade teen hazaar", 3500], ["dhai sau", 250], ["ek crore", 10000000], ["onnarai aayiram", 1500], ["rendunnara veyyi", 2500],
    ["paune hazaar", 750], ["sava hazaar", 1250], ["सवा सौ", 125], ["teen hazaar aur paanch sau", 3500],
  ])("%s = %i", (s, n) => expect(readAmount(s).value).toBe(n));
  it("sound-alikes come in pairs (saat / saath, tees / teen sau, fifteen / fifty)", () => {
    expect(soundAlike(60, "hi")?.alt).toBe(7);
    expect(soundAlike(300, "hi")?.alt).toBe(30);
    expect(soundAlike(15, "en")?.alt).toBe(50);
    expect(soundAlike(500, "hi")).toBeNull();
  });
});

describe("names the way she says them", () => {
  it("other scripts, spellings and honorifics are the same person", () => {
    for (const s of ["Abhisek", "अभिषेक", "ಅಭಿಷೇಕ್", "Abhishek ji"]) expect(resolvePerson(s, TRICKY_PEOPLE).best?.id).toBe("abhishek");
    expect(resolvePerson("Suresh bhai", TRICKY_PEOPLE).decision).toBe("match");
  });
  it("'usne' is the person the conversation is about", () => {
    expect(resolvePerson("usne", TRICKY_PEOPLE, emptyMemory(), ["sunita"]).best?.id).toBe("sunita");
  });
});

describe("which way the money went, from her verbs", () => {
  it.each([
    ["Ramesh ko 500 diye", "out"], ["Suresh se 200 liye", "in"], ["Ramesh ne 500 liye", "they_owe"], ["Ramesh pe 700 baaki", "they_owe"],
    ["mujhe Ramesh ko 800 dena hai", "i_owe"], ["Ramesh ko mujhe 800 dena hai", "they_owe"], ["Rajesh ko 800 dene hai", "i_owe"],
    ["Ramesh ne lauta diye", "in"], ["I gave Ramesh 500", "out"], ["Ramesh owes me 500", "they_owe"], ["ರಮೇಶ್ ಗೆ 500 ಕೊಟ್ಟೆ", "out"], ["ரமேஷ் 500 கொடுத்தார்", "in"],
  ])("%s -> %s", (s, d) => expect(directionOf(s).dir).toBe(d));
  it.each([["maine diye", "out"], ["mile", "in"], ["udhaar", "they_owe"], ["mujhe dene hain", "i_owe"], ["ಕೊಟ್ಟೆ", "out"]])("answer '%s' -> %s", (s, d) => expect(answerDirection(s)).toBe(d));
  it("her answer changes only the way, never the person or the amount", () => {
    const a: AgentAction = { tool: "i_paid", party: "Ramesh", amount: 500, reason: "", when: null, said: said("500", "Ramesh") };
    expect(applyFix(a, { tool: "money_received" })).toEqual({ tool: "money_received", party: "Ramesh", amount: 500, what: "payment", when: null, said: said("500", "Ramesh") });
  });
});

describe("the voice runs the app", () => {
  it.each([
    ["undo", "undo"], ["galat hai", "undo"], ["pichla hatao", "undo"], ["ರದ್ದು", "undo"],
    ["sab delete kar do", "delete_all"], ["सब मिटा दो", "delete_all"], ["x ray chalu", "xray"], ["naya profile banao", "add_profile"], ["new profile", "add_profile"],
  ])("'%s' -> %s", (s, k) => expect(parseCommand(s)?.kind).toBe(k));
  it.each([["profile badlo", "profiles"], ["mera kaam", "work"], ["pod kholo", "pod"], ["bhasha badlo", "language"]])("'%s' opens %s", (s, to) => {
    expect(parseCommand(s)).toEqual({ kind: "navigate", to });
  });
  it("finds a profile by its name or its kind of work, in any language", () => {
    const list: Profile[] = [
      { id: "main", name: "", category: "kirana", color: 0, db: "a", created: "" },
      { id: "p2", name: "", category: "tuition", color: 1, db: "b", created: "" },
      { id: "p3", name: "Sunita", category: "house_help", color: 2, db: "c", created: "" },
    ];
    expect(findProfile("tuition wala profile", list)?.id).toBe("p2");
    expect(findProfile("Sunita", list)?.id).toBe("p3");
    expect(findProfile("kirana", list)?.id).toBe("main");
    expect(findProfile("profile kholo", list)).toBeNull();
  });
});
