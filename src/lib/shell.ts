// plan.md Phase 5 — which interface to show. The single-mic interface ("v4") is the default; the classic
// one ("v3") stays reachable while the pilot runs: `?ui=v3` in the address, or Settings → Classic layout.
export type ShellKind = "v4" | "v3";
const KEY = "mh-ui";

export function getShell(): ShellKind {
  try {
    const q = new URLSearchParams(window.location.search).get("ui");
    if (q === "v3" || q === "v4") { localStorage.setItem(KEY, q); return q; }
    const s = localStorage.getItem(KEY);
    if (s === "v3" || s === "v4") return s;
  } catch { /* storage blocked: use the default */ }
  return "v4";
}

export function setShell(k: ShellKind): void {
  try { localStorage.setItem(KEY, k); } catch { /* ignore */ }
  const url = new URL(window.location.href);
  url.searchParams.delete("ui");
  window.location.replace(url.toString());
}

// One icon on screen (the microphone): pictographs, arrows and symbol glyphs are text decoration in the
// classic components; the single-mic interface drops them and keeps the words.
const ICONS = /(?:[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{2190}-\u{21FF}\u{25A0}-\u{25FF}\u{23E9}-\u{23FA}\u{2139}\u{203C}\u{2049}\u{FF0B}\u{2713}-\u{2717}][\u{FE0F}\u{200D}\u{1F3FB}-\u{1F3FF}]*)+\s?/gu;
export function stripIcons(s: string): string {
  return s.replace(ICONS, "");
}
export function hasIcon(s: string): boolean {
  ICONS.lastIndex = 0;
  const r = ICONS.test(s);
  ICONS.lastIndex = 0;
  return r;
}
