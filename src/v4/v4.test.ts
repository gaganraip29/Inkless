// Design-system checks (UI/UX Design System Blueprint): only the four approved colours, contrast of the token
// pairs in both themes, the white glass bar, and the text filter that removes emoji from reused classic text.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasIcon, stripIcons } from "../lib/shell";

const css = readFileSync(resolve(__dirname, "v4.css"), "utf8");

function tokens(block: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of block.matchAll(/--([a-z0-9-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) out[m[1]] = m[2].toUpperCase();
  return out;
}
const light = tokens(css.slice(css.indexOf(":root {"), css.indexOf("@media (prefers-color-scheme: dark)")));
const darkStart = css.indexOf("@media (prefers-color-scheme: dark)");
const dark = tokens(css.slice(darkStart, css.indexOf("/* ---------- base", darkStart)));

function lum(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
export function contrast(a: string, b: string): number {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}

const APPROVED = ["#08CB00", "#000000", "#EEEEEE", "#FFFFFF"];
const isGrey = (hex: string) => hex.slice(1, 3) === hex.slice(3, 5) && hex.slice(3, 5) === hex.slice(5, 7); // black and white mixed

describe("palette (UI/UX Design System Blueprint §2)", () => {
  it("has the four approved colours, and the theme tokens in light and dark", () => {
    expect(light).toMatchObject({ "mh-green": "#08CB00", "mh-black": "#000000", "mh-light": "#EEEEEE", "mh-white": "#FFFFFF" });
    expect(light).toMatchObject({ bg: "#FFFFFF", surface: "#FFFFFF", "surface-2": "#EEEEEE", ink: "#000000", brand: "#08CB00", "on-brand": "#000000" });
    expect(dark).toMatchObject({ bg: "#000000", ink: "#FFFFFF" });
  });
  it("uses only the approved colours, their black/white mixes, and the green's pressed shade", () => {
    const used = [...new Set([...css.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toUpperCase()))];
    const stray = used.filter((c) => !APPROVED.includes(c) && !isGrey(c) && c !== "#07B800");
    expect(stray).toEqual([]);
    // rgba() values may only be black, white or the green at an opacity
    const rgba = [...css.matchAll(/rgba?\((\d+),\s*(\d+),\s*(\d+)/g)].map((m) => `${m[1]},${m[2]},${m[3]}`);
    expect(rgba.filter((v) => !["0,0,0", "255,255,255", "8,203,0"].includes(v))).toEqual([]);
    expect(css).not.toMatch(/hsl\(/);
  });
  it("never uses the excluded olive anywhere in the interface", () => {
    const olive = ["25", "39", "00"].join("");
    expect(css.toUpperCase()).not.toContain("#" + olive);
  });
  for (const [name, t] of [["light", light], ["dark", dark]] as const) {
    it(`${name}: body text and figures >= 7:1 on the background and the cards`, () => {
      expect(contrast(t.ink, t.bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.ink, t.surface)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.ink, t["surface-2"])).toBeGreaterThanOrEqual(7);
    });
    it(`${name}: labels and secondary text >= 4.5:1 on every surface`, () => {
      for (const s of ["bg", "surface", "surface-2"]) expect(contrast(t["ink-2"], t[s]), `ink-2 on ${s}`).toBeGreaterThanOrEqual(4.5);
    });
  }
  it("green buttons and the mic carry black labels and icons (>= 7:1); green is never small text on white", () => {
    expect(contrast(light["on-brand"], light.brand)).toBeGreaterThanOrEqual(7);
    expect(contrast(light.brand, light.surface)).toBeLessThan(4.5); // why the rule exists
    // Green text only on black (listening mic, the Hisaab card) or as the wordmark's decorative full stop.
    const greenText = [...css.matchAll(/([^{}]+)\{[^}]*(?<![-\w])color:\s*var\(--brand\)/g)].map((m) => m[1].trim());
    expect(greenText.filter((s) => !/is-listening|v4-hero-across|v4-wordmark i/.test(s))).toEqual([]);
  });
  it("keeps the bottom bar white glass in both themes, with a solid fallback", () => {
    expect(css).toMatch(/--glass: rgba\(255, 255, 255, \.82\)/);
    expect(css).toMatch(/backdrop-filter: blur\(22px\) saturate\(150%\)/);
    expect(css).toMatch(/@supports not \(\(backdrop-filter/);
  });
});

describe("one icon: the text filter", () => {
  it("removes pictographs, arrows and symbols, keeps words, ₹ and punctuation", () => {
    expect(stripIcons("📤 Share on WhatsApp")).toBe("Share on WhatsApp");
    expect(stripIcons("← Back")).toBe("Back");
    expect(stripIcons("Records dekho →")).toBe("Records dekho ");
    expect(stripIcons("✅ Saved · ₹500 — Sharma ji")).toBe("Saved · ₹500 — Sharma ji");
    expect(stripIcons("＋ Add person")).toBe("Add person");
    expect(stripIcons("🏖️ Leave")).toBe("Leave");
    expect(stripIcons("शर्मा जी · ₹2,700")).toBe("शर्मा जी · ₹2,700");
    expect(hasIcon("Sharma ji ka kitna hua?")).toBe(false);
    expect(hasIcon("⏳ Unconfirmed")).toBe(true);
  });
});

describe("filled marks (done, work day, selected)", () => {
  it("black on the green fill is readable", () => {
    expect(contrast(light["on-in"], "#08CB00")).toBeGreaterThanOrEqual(7);
    expect(contrast("#000000", light["mh-green"])).toBeGreaterThanOrEqual(7);
  });
});
