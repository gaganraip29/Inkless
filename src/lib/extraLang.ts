// Screen-only languages beyond the six the app reads AND speaks: Bengali, Gujarati, Punjabi, Malayalam, Odia.
// Together with en/hi/mr/kn/ta/te they cover every language Sarvam supports.
//
// The six core languages are written inline next to each label ({ en, hi, mr, kn, ta, te }). These five are
// a dictionary keyed by the English text, loaded only when picked. When one is chosen, the base screen
// language is English: any line not translated yet shows in English instead of breaking.
// The translations are machine-made and NEED a native-speaker review before they are called final.
import type { ExtraLang } from "./types";

export type { ExtraLang };
export const EXTRA_LANGS: ExtraLang[] = ["bn", "gu", "pa", "ml", "or"];
export const isExtraLang = (v: unknown): v is ExtraLang => typeof v === "string" && (EXTRA_LANGS as string[]).includes(v);

export type Dict = Record<string, string>;

const LOADERS: Record<ExtraLang, () => Promise<{ default: Dict }>> = {
  bn: () => import("./i18n-extra/bn"),
  gu: () => import("./i18n-extra/gu"),
  pa: () => import("./i18n-extra/pa"),
  ml: () => import("./i18n-extra/ml"),
  or: () => import("./i18n-extra/or"),
};

interface Loaded {
  dict: Dict;
  /** Lines with {placeholders}: "Step {n} of 3" matches "Step 2 of 3". */
  templates: { re: RegExp; names: string[]; out: string }[];
  cache: Map<string, string | null>;
}

const loaded: Partial<Record<ExtraLang, Loaded>> = {};
let active: ExtraLang | null = null;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Prepares a dictionary for look-ups (exported for tests). */
export function prepare(dict: Dict): Loaded {
  const templates: Loaded["templates"] = [];
  for (const [en, out] of Object.entries(dict)) {
    if (!/\{\w+\}/.test(en)) continue;
    const names: string[] = [];
    const re = new RegExp("^" + en.split(/(\{\w+\})/).map((part) => {
      const m = /^\{(\w+)\}$/.exec(part);
      if (!m) return escapeRe(part);
      names.push(m[1]);
      return "(.+?)";
    }).join("") + "$", "u");
    templates.push({ re, names, out });
  }
  // The most specific line wins: "Add your {what}" is tried before "Add {what}".
  const fixed = (re: RegExp) => re.source.replace(/\(\.\+\?\)/g, "").length;
  templates.sort((a, b) => fixed(b.re) - fixed(a.re));
  return { dict, templates, cache: new Map() };
}

/** A word filled into a template ("tenants" in "Add your tenants") is translated too when the dictionary has it. */
function fill(d: Loaded, v: string): string {
  return d.dict[v] ?? d.dict[v.charAt(0).toUpperCase() + v.slice(1)] ?? v;
}

export async function loadExtra(l: ExtraLang): Promise<void> {
  if (!loaded[l]) loaded[l] = prepare((await LOADERS[l]()).default);
}

/** Tests only: install a dictionary without the dynamic import. */
export function _setDict(l: ExtraLang, dict: Dict) {
  loaded[l] = prepare(dict);
}

export function setExtra(l: ExtraLang | null) {
  active = l;
}
export function getExtra(): ExtraLang | null {
  return active;
}

/** Looks one English line up in a prepared dictionary. */
export function lookup(d: Loaded, en: string): string | null {
  if (d.cache.has(en)) return d.cache.get(en)!;
  let hit: string | null = d.dict[en] ?? null;
  if (hit === null) {
    // A leading symbol or emoji ("🔒 Entries are saved…") is kept and the rest translated.
    const m = /^([^\p{L}\p{N}]+)(.+)$/u.exec(en);
    if (m && d.dict[m[2]]) hit = m[1] + d.dict[m[2]];
  }
  if (hit === null) {
    for (const t of d.templates) {
      const m = t.re.exec(en);
      if (!m) continue;
      hit = t.out.replace(/\{(\w+)\}/g, (_, name: string) => {
        const i = t.names.indexOf(name);
        return i >= 0 ? fill(d, m[i + 1]) : `{${name}}`;
      });
      break;
    }
  }
  d.cache.set(en, hit);
  return hit;
}

/** The chosen extra language's text for an English line, or null (no extra language, or not translated yet). */
export function extraText(en: string): string | null {
  if (!active) return null;
  const d = loaded[active];
  return d ? lookup(d, en) : null;
}
