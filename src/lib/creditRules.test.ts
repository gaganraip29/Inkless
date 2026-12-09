import { describe, expect, it } from "vitest";
import { creditRule } from "./creditRules";
import { EVAL_STATE as S } from "./agentEval";

const shop = S.engines;
// The customer "Ramesh" is already in her book: the same name in any script is matched to it.
const RAMESH = /^(Ramesh|रमेश|ರಮೇಶ್|ரமேஷ்|రమేష్)$/;
const read = (t: string, engines = shop) => creditRule(t, S.households, S.customers, engines, S.today);
const took = (t: string, name: string | RegExp, amount: number | null) => {
  const r = read(t);
  expect(r, t).not.toBeNull();
  expect(r!.charged, t).toBe(amount);
  expect(r!.received, t).toBeNull();
  if (typeof name === "string") expect(r!.name, t).toBe(name); else expect(r!.name, t).toMatch(name);
};
const paid = (t: string, name: string | RegExp, amount: number) => {
  const r = read(t);
  expect(r, t).not.toBeNull();
  expect(r!.received, t).toBe(amount);
  expect(r!.charged, t).toBeNull();
  if (typeof name === "string") expect(r!.name, t).toBe(name); else expect(r!.name, t).toMatch(name);
};

describe("credit book without the model", () => {
  it("someone took money or goods and will pay later (the teammates' sentences)", () => {
    took("Ramesh ne 500 rupaye liye, baad mein dega", "Ramesh", 500);
    took("Ramesh ko 500 udhaar diya", "Ramesh", 500);
    took("Ramesh 500 ka saaman udhaar le gaya", "Ramesh", 500);
    took("Vijay ne 1200 ka maal liya, paise next week dega", "Vijay", 1200);
    took("Suresh owes me 500", "Suresh", 500);
    took("Suresh took 800 rupees, he will pay later", "Suresh", 800);
    took("रमेश ने 500 रुपये उधार लिए", RAMESH, 500);
    took("रमेश पे 700 बाकी है", RAMESH, 700);
    took("रमेशने 500 रुपये उधार घेतले, नंतर देणार", RAMESH, 500);
    took("ರಮೇಶ್ 500 ರೂಪಾಯಿ ಸಾಲ ತೆಗೆದುಕೊಂಡರು", RAMESH, 500);
    took("ರಮೇಶ್‌ಗೆ 500 ಸಾಲ ಕೊಟ್ಟೆ, ಆಮೇಲೆ ಕೊಡ್ತಾರೆ", RAMESH, 500);
    took("ரமேஷ் 500 ரூபாய் கடன் வாங்கினார்", RAMESH, 500);
    took("రమేష్ 500 రూపాయలు అప్పు తీసుకున్నాడు", RAMESH, 500);
  });
  it("paid back", () => {
    paid("Ramesh ne 200 lauta diye", "Ramesh", 200);
    paid("Ramesh ne 200 diye", "Ramesh", 200); // Ramesh is a customer in her credit book
    paid("ರಮೇಶ್ 200 ವಾಪಸ್ ಕೊಟ್ಟರು", RAMESH, 200);
    paid("रमेश ने 200 लौटाए", RAMESH, 200);
  });
  it("leaves alone what is not someone owing her", () => {
    expect(read("Kirane wale ko 300 dene hai")).toBeNull(); // she owes
    expect(read("maine kirane wale se 300 udhaar liya")).toBeNull(); // she borrowed
    expect(read("kirane wale ka 300 udhaar hai mera")).toBeNull(); // her own udhaar
    expect(read("Sharma ji ne 500 advance diya")).toBeNull(); // an advance from a house she works for
    expect(read("Sharma ji ke yahan aaj jhaadu bartan kiya")).toBeNull();
    expect(read("Ramesh ka kitna baaki hai?")).toBeNull(); // a question
    expect(read("Splendor ki servicing 800, 500 mile")).toBeNull(); // two amounts: the job list reads it
    expect(read("Ramesh ne 500 liye aur Suresh ne 200 lautaye")).toBeNull();
  });
  it("without a shop, a bare 'liya' is not credit; udhaar still is", () => {
    const salaryOnly = new Set(["salary"] as const);
    expect(read("Ravi ne 500 liye", salaryOnly)).toBeNull();
    expect(read("Ravi ne 500 udhaar liye", salaryOnly)).not.toBeNull();
  });
});
