// The five screen-only languages (bn, gu, pa, ml, or): look-up rules, and that every dictionary stays complete.
import { describe, expect, it } from "vitest";
import { lookup, prepare, type Dict } from "./extraLang";
import bn from "./i18n-extra/bn";
import gu from "./i18n-extra/gu";
import pa from "./i18n-extra/pa";
import ml from "./i18n-extra/ml";
import or from "./i18n-extra/or";

const ALL: Record<string, Dict> = { bn, gu, pa, ml, or };
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();

describe("extra-language look-up", () => {
  const d = prepare({
    Tenants: "ভাড়াটে",
    Tenant: "ভাড়াটে",
    "Copy": "কপি",
    "Add {what}": "{what} যোগ করুন",
    "Add your {what}": "{what} যোগ করুন (আপনার)",
    "{amount} due": "{amount} বাকি",
    "Step {n} of {all}": "ধাপ {n} / {all}",
  });

  it("finds an exact line", () => {
    expect(lookup(d, "Tenants")).toBe("ভাড়াটে");
  });
  it("keeps a leading symbol and translates the rest", () => {
    expect(lookup(d, "📋 Copy")).toBe("📋 কপি");
  });
  it("fills numbers and names into a template", () => {
    expect(lookup(d, "₹1,500 due")).toBe("₹1,500 বাকি");
    expect(lookup(d, "Step 2 of 5")).toBe("ধাপ 2 / 5");
  });
  it("tries the most specific template first", () => {
    expect(lookup(d, "Add your tenants")).toBe("ভাড়াটে যোগ করুন (আপনার)");
  });
  it("translates a word filled into a template, even in lower case", () => {
    expect(lookup(d, "Add tenant")).toBe("ভাড়াটে যোগ করুন");
    expect(lookup(d, "Add Rahul")).toBe("Rahul যোগ করুন");
  });
  it("returns null for a line it does not know", () => {
    expect(lookup(d, "Something new")).toBeNull();
    expect(lookup(d, "Something new")).toBeNull(); // cached miss
  });
});

describe("the five dictionaries", () => {
  const keys = Object.keys(bn).sort();

  it("all have the same lines", () => {
    for (const [l, dict] of Object.entries(ALL)) expect(Object.keys(dict).sort(), l).toEqual(keys);
  });
  it("have a translation for every line, keeping the same {placeholders}", () => {
    for (const [l, dict] of Object.entries(ALL)) {
      for (const [en, out] of Object.entries(dict)) {
        expect(out.trim().length, `${l}: ${en}`).toBeGreaterThan(0);
        expect(holes(out), `${l}: ${en}`).toEqual(holes(en));
      }
    }
  });
  it("cover the tab names and the 16 kinds of work", () => {
    const must = ["Today", "Money", "More", "Houses", "Tenants", "Students", "Customers", "PG / room rent", "Personal expenses",
      "Household worker", "Garage", "Mechanic (salaried)", "Small business", "Shop owner", "House help", "Tuition teacher",
      "School van / auto", "NGO worker", "Electrician / plumber", "Laundry / ironing", "Kirana store", "Hobby class", "Gym"];
    for (const [l, dict] of Object.entries(ALL)) for (const en of must) expect(dict[en], `${l}: ${en}`).toBeTruthy();
  });
  it("are written in their own script, not left in English", () => {
    const script: Record<string, RegExp> = {
      bn: /[ঀ-৿]/u, gu: /[઀-૿]/u, pa: /[਀-੿]/u, ml: /[ഀ-ൿ]/u, or: /[଀-୿]/u,
    };
    for (const [l, dict] of Object.entries(ALL)) {
      const english = Object.entries(dict).filter(([, out]) => !script[l].test(out)).map(([en]) => en);
      // Only lines that are symbols or numbers may stay without the script.
      expect(english.filter((en) => /[A-Za-z]{3}/.test(en.replace(/\{\w+\}/g, ""))), l).toEqual([]);
    }
  });
});
