"""Turns run_match.py's results.json into the tables in RESULTS.md.

    G:/voicebench/venv/Scripts/python.exe analyze.py <results.json> <RESULTS.md>
"""
import json
import os
import sys
from collections import Counter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import LABELS, exact_label, snap_label

R = json.load(open(sys.argv[1], encoding="utf-8"))
rows, conds = R["rows"], R["conds"]
NUMS = [l for l in LABELS if l not in ("haan", "nahi", "sunita", "sharmaji", "rekha")]
NAMES = ["sunita", "sharmaji", "rekha"]

METHODS = [
    ("A1", "Frequency templates, her voice, 1 take per word"),
    ("A2", "Frequency templates, her voice, 3 takes per word"),
    ("A3", "Frequency templates, other people's voices (no set-up)"),
    ("A1o", "A1, but told where the word starts and ends"),
    ("A2o", "A2, but told where the word starts and ends"),
    ("B", "Vosk small Hindi, free recognition"),
    ("C", "Vosk small Hindi, limited to the 20 words"),
    ("D", "IndicConformer Hindi, free recognition"),
    ("E", "IndicConformer, text snapped to nearest diary word"),
]


def guess(row, m, allowed):
    """The method's answer, when only `allowed` words are possible at this moment of the conversation."""
    if m in ("A1", "A2", "A3", "A1o", "A2o"):
        d = {l: v for l, v in row[m].items() if l in allowed}
        return min(d, key=d.get) if d else None
    if m in ("B", "C", "D", "C_yesno", "C_nums"):
        g = exact_label(row.get(m, ""))
        return g if g in allowed else None
    if m == "E":
        g = snap_label(row["D"]) if row["D"].strip() else None
        if g not in allowed:   # snap again among only the allowed words
            from words import VARIANTS, _edit, norm
            n = norm(row["D"])
            if not n:
                return None
            g = min(allowed, key=lambda l: min(_edit(n, f) / max(len(f), 1) for f in VARIANTS[l]))
        return g


def acc(m, ci, subset, allowed):
    rs = [r for r in rows if r["cond"] == ci and r["label"] in subset]
    ok = sum(guess(r, m, allowed) == r["label"] for r in rs)
    return ok / len(rs), len(rs)


out = ["# Frequency-matching test: results", "",
       f"Clips per condition: {sum(1 for r in rows if r['cond'] == 0)} (6 voices x 20 words x 3 takes). "
       "Synthetic voices, see README.md for what this does and does not show.", ""]


def table(title, subset, allowed, note, extra=None):
    out.append(f"## {title}")
    out.append("")
    out.append(note)
    out.append("")
    out.append("| Method | " + " | ".join(conds) + " |")
    out.append("|---" * (len(conds) + 1) + "|")
    for m, name in METHODS:
        cells = [f"{acc(m, ci, subset, allowed)[0]:.0%}" for ci in range(len(conds))]
        out.append(f"| {m}. {name} | " + " | ".join(cells) + " |")
    if extra and all(extra in r for r in rows if r["label"] in subset):
        cells = [f"{acc(extra, ci, subset, allowed)[0]:.0%}" for ci in range(len(conds))]
        out.append(f"| C*. Vosk limited to only these words | " + " | ".join(cells) + " |")
    out.append("")


table("All 20 words (any word possible)", LABELS, LABELS,
      "Share of clips identified correctly. Chance = 5%.")
table("Yes / no only (the app just asked \"Sahi hai?\")", ["haan", "nahi"], ["haan", "nahi"],
      "Only haan or nahi is possible. Chance = 50%. A blank or other answer from a recogniser counts as wrong "
      "(the app would ask again).", "C_yesno")
table("Amount words only (the app just asked \"Kitne rupaye?\")", NUMS, NUMS,
      "15 number words (ek ... hazaar). Chance = 7%.", "C_nums")
table("Names only (\"Kiska?\")", NAMES, NAMES, "3 household names. Chance = 33%.")

# confusions in the hardest common case: babble 5 dB, all 20 words
ci5 = conds.index("babble 5 dB")
out.append("## Most common mix-ups, Hindi babble at 5 dB, all 20 words")
out.append("")
for m, name in METHODS:
    c = Counter()
    for r in rows:
        if r["cond"] == ci5:
            g = guess(r, m, LABELS)
            if g != r["label"]:
                c[(r["label"], g or "(nothing / other text)")] += 1
    top = ", ".join(f"{a}→{b} ×{n}" for (a, b), n in c.most_common(5))
    out.append(f"- **{m}**: {top or 'none'}")
out.append("")

# per voice, quiet and babble 5 dB, A1 vs C vs D
out.append("## Per voice (all 20 words): quiet / babble 5 dB")
out.append("")
out.append("| Voice | A1 her templates | A3 others' templates | C Vosk 20-word list | D IndicConformer |")
out.append("|---|---|---|---|---|")
for v in R["voices"]:
    cells = []
    for m in ("A1", "A3", "C", "D"):
        q = [r for r in rows if r["voice"] == v and r["cond"] == 0]
        b = [r for r in rows if r["voice"] == v and r["cond"] == ci5]
        aq = sum(guess(r, m, LABELS) == r["label"] for r in q) / len(q)
        ab = sum(guess(r, m, LABELS) == r["label"] for r in b) / len(b)
        cells.append(f"{aq:.0%} / {ab:.0%}")
    out.append(f"| {v} | " + " | ".join(cells) + " |")
out.append("")

# what free recognisers wrote for a few words in quiet (to see the failure type)
out.append("## What the free recognisers wrote (quiet, first voice, take 3)")
out.append("")
out.append("| Word | B Vosk free | D IndicConformer |")
out.append("|---|---|---|")
for r in rows:
    if r["cond"] == 0 and r["voice"] == R["voices"][0] and r["take"] == 3:
        out.append(f"| {r['label']} | {r['B'] or '(blank)'} | {r['D'] or '(blank)'} |")
out.append("")

out.append("## Speed on this PC")
out.append("")
out.append(f"- One template comparison (DTW): {R['dtw_ms_per_compare']:.2f} ms in Python/numpy, one core.")
out.append(f"- Vosk small Hindi: {R['vosk_s_per_clip_one_core']:.2f} s per clip of about 1.5 s on one core, "
           "including setting up the recogniser for each clip.")
out.append(f"- IndicConformer: real-time factor {R['D_rtf']:.3f} (8 threads, batches of 32).")
out.append("")
open(sys.argv[2], "w", encoding="utf-8").write("\n".join(out))
print("\n".join(out))
