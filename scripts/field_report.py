#!/usr/bin/env python3
"""
Accuracy report from the Test lab recordings, for the presentation.

  python scripts/field_report.py mera-hisaab-lab-2026-12-11.zip     # the ZIP from Test lab → Export
  python scripts/field_report.py field-dec11/                       # or a folder from app_check.py --pull
  python scripts/field_report.py field-dec11/ --labels labels.csv   # add / correct "what was really said"

Writes, next to the input:
  report.md     the numbers (speech-to-text accuracy, understanding, outcomes, speed) by engine and language
  labels.csv    one row per recording: fill the "expected" column (what the person really said) where it is
                empty, save, and run again with --labels labels.csv. Word accuracy needs that column.
                Easiest: copy the "heard" text into "expected" and correct only the wrong words (same script).
Python 3 only, no packages.
"""
import argparse, csv, io, json, os, re, statistics, sys, unicodedata, zipfile
from collections import Counter, defaultdict

sys.stdout.reconfigure(encoding="utf-8")
LANG = {"hi": "Hindi", "mr": "Marathi", "en": "English", "kn": "Kannada", "ta": "Tamil", "te": "Telugu"}


def words(s):
    s = unicodedata.normalize("NFC", (s or "").lower())
    s = re.sub(r"[.,!?;:\"'“”‘’()\[\]{}।॥|/\\_\-]+", " ", s).replace("₹", " ")
    return s.split()


# ---- the same words in another script: Sarvam writes Hindi in Devanagari ("शर्मा जी का रिकॉर्ड बनाओ"); a tester
# may type it in Latin ("Sharma ji ka record banao"). Both sides then go to a rough Latin spelling, so a word is
# not counted wrong only because of the script. (Same tables as the app: src/lib/normalize.ts translit.)
CONS = dict(zip("क ख ग घ ङ च छ ज झ ञ ट ठ ड ढ ण त थ द ध न प फ ब भ म य र ल ळ व श ष स ह".split(),
                "k kh g gh n ch chh j jh n t th d dh n t th d dh n p ph b bh m y r l l v sh sh s h".split()))
VOWELS = dict(zip("अ आ इ ई उ ऊ ऋ ए ऐ ओ औ ऑ ॲ".split(), "a aa i i u u ri e ai o au o a".split()))
MATRAS = dict(zip("ा ि ी ु ू ृ े ै ो ौ ॉ ॅ".split(), "aa i i u u ri e ai o au o e".split()))


def to_devanagari(w):
    """Kannada / Telugu / Tamil letters -> the matching Devanagari letter (the Unicode blocks are parallel)."""
    out = []
    for ch in w:
        c = ord(ch)
        for lo, hi in ((0x0C80, 0x0CFF), (0x0C00, 0x0C7F), (0x0B80, 0x0BFF)):
            if lo <= c <= hi:
                ch = {0x0BB4: "ल", 0x0BB1: "र", 0x0BA9: "न"}.get(c) or chr(c - lo + 0x0900)
        out.append(ch)
    return "".join(out).replace("\u0946", "\u0947").replace("\u094a", "\u094b")


def latin(w, schwa=True):
    w = to_devanagari(w).replace("\u093c", "")  # nukta
    out, i = "", 0
    while i < len(w):
        c, nxt = w[i], (w[i + 1] if i + 1 < len(w) else "")
        if c in CONS:
            out += CONS[c]
            if nxt == "\u094d":
                i += 1
            elif nxt in MATRAS:
                out += MATRAS[nxt]
                i += 1
            else:
                out += "a"
        elif c in VOWELS:
            out += VOWELS[c]
        elif c in "ंँ":
            out += "n"
        elif c == "ः":
            out += "h"
        elif c.isascii() and c.isalnum():
            out += c
        i += 1
    if schwa and re.search(r"[^aeiou]a$", out) and len(out) > 2 and not out.endswith("aa"):
        out = out[:-1]  # schwa at the end: "ghara" -> "ghar"
    return out


def loose(w):
    """Spelling-tolerant form of a word in any script: kaam/kam, ji/jee, record/rikord, wala/vala."""
    if w.isdigit():
        return w
    w = latin(w.lower(), schwa=False)
    for a, b in (("ee", "i"), ("oo", "u"), ("w", "v"), ("z", "j"), ("q", "k"), ("ph", "f"), ("ck", "k")):
        w = w.replace(a, b)
    w = re.sub(r"c(?!h)", "k", w)
    w = re.sub(r"([a-z])\1+", r"\1", w)                    # udhaar / udhar
    w = re.sub(r"(?<=[aeiou])y(?=[aeiou])", "", w)           # liye / लिए, kiya / किया
    w = re.sub(r"(?<=[^aeiou])[ei](?=[^aeiou])", "i", w)     # rekord / rikord
    return re.sub(r"(?<=[^aeiou])a$", "", w) if len(w) > 2 else w  # Sharma / शर्मा, wala / वाला


def script(s):
    deva = len(re.findall(r"[\u0900-\u097F\u0B80-\u0CFF]", s or ""))
    lat = len(re.findall(r"[A-Za-z]", s or ""))
    return "indic" if deva > lat else "latin" if lat else "none"


def compare(expected, heard):
    """(word errors, words, exact, mixed): words in the same script are compared as they are; else loosely."""
    r, h = words(expected), words(heard)
    mixed = script(expected) != script(heard) and "none" not in (script(expected), script(heard))
    if mixed:
        r, h = [loose(x) for x in r], [loose(x) for x in h]
    return edits(r, h), len(r), r == h, mixed


def edits(r, h):
    prev = list(range(len(h) + 1))
    for i in range(1, len(r) + 1):
        cur = [i]
        for j in range(1, len(h) + 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (r[i - 1] != h[j - 1])))
        prev = cur
    return prev[len(h)]


def load(path):
    if os.path.isdir(path):
        with open(os.path.join(path, "trials.json"), encoding="utf-8") as f:
            return json.load(f)["trials"]
    with zipfile.ZipFile(path) as z:
        return json.loads(z.read("trials.json").decode("utf-8"))["trials"]


def pct(a, b):
    return f"{100 * a / b:.0f}%" if b else "–"


def ms(v):
    v = [x for x in v if isinstance(x, (int, float))]
    return f"{statistics.median(v) / 1000:.1f} s" if v else "–"


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("input", help="Test lab ZIP or a folder with trials.json")
    ap.add_argument("--labels", help="labels.csv with the expected column filled in")
    a = ap.parse_args()
    trials = [t for t in load(a.input) if t.get("source") != "typed"]
    out_dir = a.input if os.path.isdir(a.input) else os.path.dirname(os.path.abspath(a.input))

    if a.labels:
        with open(a.labels, encoding="utf-8-sig") as f:
            fixes = {r["id"]: r for r in csv.DictReader(f)}
        for t in trials:
            r = fixes.get(t["id"])
            if r and r.get("expected", "").strip():
                t["expected"] = r["expected"].strip()
            if r and r.get("understood_ok", "").strip().lower() in ("yes", "no"):
                t["understoodOk"] = r["understood_ok"].strip().lower() == "yes"

    # labels.csv: what still needs a human ear
    with open(os.path.join(out_dir, "labels.csv"), "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(["id", "audio_file", "lang", "engine", "heard", "expected", "understood_ok", "app_did"])
        for t in trials:
            w.writerow([t["id"], t.get("audioFile", ""), t.get("lang", ""), t.get("engine", ""), t.get("heard", ""),
                        t.get("expected", ""), "" if t.get("understoodOk") is None else ("yes" if t["understoodOk"] else "no"),
                        (t.get("result") or {}).get("summary", "") or " | ".join(r.get("text", "") for r in t.get("replies", []))[:160]])

    groups = defaultdict(list)
    for t in trials:
        groups[(t.get("engine", "?"), t.get("lang", "?"))].append(t)

    L = []
    L.append("# Mera Hisaab: voice accuracy from real recordings\n")
    first, last = (min(t["at"] for t in trials), max(t["at"] for t in trials)) if trials else ("–", "–")
    rec = sum(1 for t in trials if t.get("audioFile") or t.get("audioType"))
    lab = [t for t in trials if (t.get("expected") or "").strip()]
    L.append(f"{len(trials)} spoken turns ({rec} with a recording), {first[:10]} to {last[:10]}. "
             f"{len(lab)} have the real words typed in (needed for word accuracy).\n")

    # 1. speech to text
    L.append("## 1. Did it hear the words right? (speech to text)\n")
    L.append("Word accuracy = 1 − word error rate, over every word of the turns whose real words were typed in. "
             "Exact = the whole sentence came out right.\n")
    L.append("| Engine | Language | Turns with real words | Words | Word accuracy | Exact sentences |")
    L.append("|---|---|---|---|---|---|")
    tot_e = tot_w = tot_x = tot_n = mixed_rows = 0
    for (eng, lang), ts in sorted(groups.items()):
        ls = [t for t in ts if (t.get("expected") or "").strip()]
        if not ls:
            continue
        cs = [compare(t["expected"], t.get("heard", "")) for t in ls]
        e, n, x = sum(c[0] for c in cs), sum(c[1] for c in cs), sum(c[2] for c in cs)
        mixed_rows += sum(c[3] for c in cs)
        tot_e, tot_w, tot_x, tot_n = tot_e + e, tot_w + n, tot_x + x, tot_n + len(ls)
        L.append(f"| {eng} | {LANG.get(lang, lang)} | {len(ls)} | {n} | {pct(max(n - e, 0), n)} | {pct(x, len(ls))} |")
    if tot_n:
        L.append(f"| **all** | | **{tot_n}** | **{tot_w}** | **{pct(max(tot_w - tot_e, 0), tot_w)}** | **{pct(tot_x, tot_n)}** |")
    else:
        L.append("| – | – | 0 | – | – | – |\n\nNo real words typed in yet: fill the `expected` column of labels.csv and run again with `--labels labels.csv`.")
    if mixed_rows:
        L.append(f"\n{mixed_rows} turn(s) had the real words typed in another script than the app wrote (e.g. Latin vs Devanagari): "
                 "those were compared by sound, which is approximate. For exact numbers, copy the `heard` column and correct it.")
    L.append("")

    # 2. understanding
    L.append("## 2. Did the app understand? (what it did with the words)\n")
    L.append("Saved = she said yes to what the app read back. Corrected = she fixed one detail, then saved. "
             "Not understood = the app had to ask again. Rated = a tester marked it right or wrong.\n")
    L.append("| Engine | Language | Turns | Saved | Corrected | Cancelled | Answered | Not understood | No speech / error | Rated right |")
    L.append("|---|---|---|---|---|---|---|---|---|---|")
    allc, all_rated = Counter(), [0, 0]
    for (eng, lang), ts in sorted(groups.items()):
        c = Counter(t.get("outcome", "pending") for t in ts)
        allc.update(c)
        rated = [t for t in ts if t.get("understoodOk") is not None]
        good = sum(1 for t in rated if t["understoodOk"])
        all_rated[0] += good
        all_rated[1] += len(rated)
        n = len(ts)
        L.append(f"| {eng} | {LANG.get(lang, lang)} | {n} | {pct(c['saved'], n)} | {pct(c['corrected'], n)} | {pct(c['cancelled'], n)} | {pct(c['answered'], n)} | "
                 f"{pct(c['not-understood'], n)} | {pct(c['no-speech'] + c['error'], n)} | {f'{good}/{len(rated)}' if rated else '–'} |")
    n = len(trials)
    if n:
        L.append(f"| **all** | | **{n}** | **{pct(allc['saved'], n)}** | **{pct(allc['corrected'], n)}** | **{pct(allc['cancelled'], n)}** | **{pct(allc['answered'], n)}** | "
                 f"**{pct(allc['not-understood'], n)}** | **{pct(allc['no-speech'] + allc['error'], n)}** | **{f'{all_rated[0]}/{all_rated[1]}' if all_rated[1] else '–'}** |")
    L.append("")

    # 3. speed
    L.append("## 3. How fast? (median)\n")
    L.append("| Engine | Turns | Speech → words | Words → reply done |")
    L.append("|---|---|---|---|")
    by_engine = defaultdict(list)
    for t in trials:
        by_engine[t.get("engine", "?")].append(t)
    for eng, ts in sorted(by_engine.items()):
        L.append(f"| {eng} | {len(ts)} | {ms([t.get('sttMs') for t in ts])} | {ms([t.get('handleMs') for t in ts])} |")
    L.append("")

    # 4. misheard
    def miss(t):
        c = compare(t["expected"], t.get("heard", ""))
        return c[0] / max(1, c[1])
    bad = sorted((t for t in lab if not compare(t["expected"], t.get("heard", ""))[2]), key=lambda t: -miss(t))[:15]
    if bad:
        L.append("## 4. Biggest misses (to fix or show honestly)\n")
        L.append("| Said | Heard | Engine |")
        L.append("|---|---|---|")
        for t in bad:
            L.append(f"| {t['expected']} | {t.get('heard', '') or '(nothing)'} | {t.get('engine', '')} |")
        L.append("")
    L.append("Engines: sarvam-rt = Sarvam live (phone mic), sarvam = Sarvam upload, pod-sarvam = Echo Pod through Sarvam, "
             "android = the phone's own recogniser, pod-android = Echo Pod through the phone's recogniser.\n")
    L.append("These numbers come from real people's voices. Keep the recordings private; delete them when testing is done.\n")

    with open(os.path.join(out_dir, "report.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(L))
    print("\n".join(L))
    print(f"\nWrote {os.path.join(out_dir, 'report.md')} and {os.path.join(out_dir, 'labels.csv')}")


if __name__ == "__main__":
    main()
