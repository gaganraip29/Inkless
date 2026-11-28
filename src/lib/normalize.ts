// Step 1 of the keyless parser: normalise the transcript.
// Chrome's hi-IN / mr-IN recognisers usually return Devanagari, sometimes Latin
// (Hinglish), sometimes a mix, sometimes Devanagari digits. Everything is folded
// into one comparable form before matching.

const DEVANAGARI_DIGITS = "०१२३४५६७८९";

export function normalize(input: string): string {
  let s = input.toLowerCase();
  // Devanagari digits -> ASCII
  s = s.replace(/[०-९]/g, (d) => String(DEVANAGARI_DIGITS.indexOf(d)));
  // Nukta and chandrabindu variants: ड़ -> ड, ँ -> ं (recognisers are inconsistent)
  s = s.replace(/़/g, "").replace(/ँ/g, "ं");
  // Thousands separators inside numbers: 1,500 -> 1500
  s = s.replace(/(\d),(?=\d{3}\b)/g, "$1");
  // Split currency glued to numbers: ₹500, 500rs, rs500, 500/-
  s = s.replace(/₹/g, " ₹ ").replace(/(\d)(rs\.?|rupees?|rupaye|rupay)\b/g, "$1 $2");
  s = s.replace(/\brs\.?(\d)/g, "rs $1").replace(/\/-/g, " ");
  // 2k / 2.5k -> 2000 / 2500
  s = s.replace(/\b(\d+(?:\.\d+)?)k\b/g, (_, n) => String(Math.round(parseFloat(n) * 1000)));
  // Punctuation (incl. Devanagari danda) -> space. Keep digits, letters, Devanagari, dot inside numbers.
  s = s.replace(/[।॥,!?;:"'“”‘’()\[\]{}…—–\-_/\\|*+=<>~`@#$%^&]/g, " ");
  s = s.replace(/(?<!\d)\.|\.(?!\d)/g, " ");
  return s.replace(/\s+/g, " ").trim();
}

export function tokenize(normalized: string): string[] {
  return normalized.length ? normalized.split(" ") : [];
}

/** Fold Latin spelling variation: aa->a, ee->i, oo->u, w->v, z->j, doubled letters. */
export function skeleton(word: string): string {
  return word
    .toLowerCase()
    .replace(/ee/g, "i")
    .replace(/oo/g, "u")
    .replace(/w/g, "v")
    .replace(/z/g, "j")
    .replace(/q/g, "k")
    .replace(/ph/g, "f")
    .replace(/(.)\1+/g, "$1");
}

// Minimal Devanagari -> Latin transliteration, good enough for fuzzy name matching
// ("शर्मा" -> "sharma", "गुप्ता" -> "gupta", "मेहता" -> "mehta").
const CONS: Record<string, string> = {
  क: "k", ख: "kh", ग: "g", घ: "gh", ङ: "n", च: "ch", छ: "chh", ज: "j", झ: "jh", ञ: "n",
  ट: "t", ठ: "th", ड: "d", ढ: "dh", ण: "n", त: "t", थ: "th", द: "d", ध: "dh", न: "n",
  प: "p", फ: "ph", ब: "b", भ: "bh", म: "m", य: "y", र: "r", ल: "l", ळ: "l", व: "v",
  श: "sh", ष: "sh", स: "s", ह: "h",
};
const VOWELS: Record<string, string> = {
  अ: "a", आ: "aa", इ: "i", ई: "i", उ: "u", ऊ: "u", ऋ: "ri", ए: "e", ऐ: "ai", ओ: "o", औ: "au", ऑ: "o", ॲ: "a",
};
const MATRAS: Record<string, string> = {
  "ा": "aa", "ि": "i", "ी": "i", "ु": "u", "ू": "u", "ृ": "ri", "े": "e", "ै": "ai", "ो": "o", "ौ": "au", "ॉ": "o", "ॅ": "e",
};

export function translit(word: string): string {
  let out = "";
  const chars = [...word];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = chars[i + 1];
    if (CONS[c]) {
      out += CONS[c];
      if (next === "्") {
        i++;
      } else if (next && MATRAS[next]) {
        out += MATRAS[next];
        i++;
      } else {
        out += "a";
      }
    } else if (VOWELS[c]) {
      out += VOWELS[c];
    } else if (c === "ं") {
      out += "n";
    } else if (c === "ः") {
      out += "h";
    } else if (/[a-z0-9]/.test(c)) {
      out += c;
    }
  }
  // schwa deletion at word end: "sharmaa" stays, "ghara" -> "ghar"
  if (/[^aeiou]a$/.test(out) && out.length > 2 && !/aa$/.test(out)) out = out.slice(0, -1);
  return out;
}

export function isDevanagari(s: string): boolean {
  return /[ऀ-ॿ]/.test(s);
}

/** Comparable Latin skeleton for any token in either script. */
export function comparable(word: string): string {
  return skeleton(isDevanagari(word) ? translit(word) : word);
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[b.length];
}

export function similarity(a: string, b: string): number {
  const max = Math.max(a.length, b.length);
  return max === 0 ? 1 : 1 - levenshtein(a, b) / max;
}
