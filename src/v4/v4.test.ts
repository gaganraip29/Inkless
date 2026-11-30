// plan.md Phase 5 — design-system checks: contrast of every token pair, no colour reused from the classic
// palette, and the "one icon" text filter.
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { hasIcon, stripIcons } from "../lib/shell";

const css = readFileSync(resolve(__dirname, "v4.css"), "utf8");
const classic = readFileSync(resolve(__dirname, "../styles.css"), "utf8");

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

describe("palette (plan.md Phase 5)", () => {
  it("has the plan's tokens in light and dark", () => {
    expect(light).toMatchObject({ bg: "#F5F5F7", surface: "#FFFFFF", ink: "#1D1D1F", "ink-2": "#6E6E73", hairline: "#D2D2D7", accent: "#3C46D6", in: "#0B7A6F", out: "#5E5CE6", owed: "#B4530A", alert: "#C9184A" });
    expect(dark).toMatchObject({ bg: "#000000", surface: "#1C1C1E", ink: "#F5F5F7", "ink-2": "#A1A1A6", hairline: "#38383A", accent: "#7D86FF", in: "#4FD1C1", out: "#9E9CFF", owed: "#FFB35C", alert: "#FF6B8B" });
  });
  for (const [name, t] of [["light", light], ["dark", dark]] as const) {
    it(`${name}: body text and figures >= 7:1 on the background and the sheet`, () => {
      expect(contrast(t.ink, t.bg)).toBeGreaterThanOrEqual(7);
      expect(contrast(t.ink, t.surface)).toBeGreaterThanOrEqual(7);
    });
    it(`${name}: labels, direction words, links and errors >= 4.5:1`, () => {
      for (const k of ["ink-2", "in", "out", "owed", "alert", "accent"]) {
        expect(contrast(t[k], t.surface), `${k} on surface`).toBeGreaterThanOrEqual(4.5);
        expect(contrast(t[k], t.bg), `${k} on bg`).toBeGreaterThanOrEqual(4.5);
      }
    });
    it(`${name}: the mic glyph and primary buttons are readable`, () => {
      expect(contrast(t["accent-ink"], t.accent)).toBeGreaterThanOrEqual(4.5);
      expect(contrast(t.surface, t["ink-2"])).toBeGreaterThanOrEqual(3); // error/offline mic (graphic)
    });
  }
  it("reuses no colour from the classic palette", () => {
    const old = new Set([...classic.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toUpperCase()));
    const used = [...css.matchAll(/#[0-9a-fA-F]{6}\b/g)].map((m) => m[0].toUpperCase());
    const reused = used.filter((c) => old.has(c) && c !== "#FFFFFF" && c !== "#000000"); // pure white/black are not a palette
    expect(reused).toEqual([]);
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
