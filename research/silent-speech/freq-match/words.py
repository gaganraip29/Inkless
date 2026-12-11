"""The 20 diary words used in the frequency-matching test, and how a transcript is scored against them.

Chosen because they are what the app most needs to hear exactly: yes / no, the number words that make up
amounts, and household names. Two pairs are deliberately close in sound: saat (7) / saath (60), and
do (2) / nau (9).
"""
import re
import unicodedata

# label, text the voices speak, other spellings or digits a recogniser may write for the same word
WORDS = [
    ("haan", "हाँ", ["हां", "हा", "हाँ जी"]),
    ("nahi", "नहीं", ["नही", "नहि"]),
    ("ek", "एक", ["1"]),
    ("do", "दो", ["2"]),
    ("teen", "तीन", ["3"]),
    ("chaar", "चार", ["4"]),
    ("paanch", "पाँच", ["पांच", "5"]),
    ("chhah", "छह", ["छः", "छे", "छ", "छै", "6"]),
    ("saat", "सात", ["7"]),
    ("aath", "आठ", ["8"]),
    ("nau", "नौ", ["9"]),
    ("das", "दस", ["10"]),
    ("bees", "बीस", ["20"]),
    ("pachaas", "पचास", ["50"]),
    ("saath", "साठ", ["60"]),
    ("sau", "सौ", ["100"]),
    ("hazaar", "हज़ार", ["हजार", "1000"]),
    ("sunita", "सुनीता", ["सुनिता"]),
    ("sharmaji", "शर्मा जी", ["शर्माजी", "शर्मा"]),
    ("rekha", "रेखा", []),
]
LABELS = [w[0] for w in WORDS]


def norm(t: str) -> str:
    """Same spirit as the offline benchmark: NFC, nukta dropped, chandrabindu -> anusvara, no punctuation."""
    t = unicodedata.normalize("NFC", t or "")
    t = unicodedata.normalize("NFD", t).replace("़", "")          # nukta
    t = unicodedata.normalize("NFC", t).replace("ँ", "ं")    # chandrabindu -> anusvara
    # keep letters, vowel signs / other marks and digits; everything else (punctuation, danda) becomes a space
    t = "".join(ch if unicodedata.category(ch)[0] in "LMN" or ch.isspace() else " " for ch in t)
    return " ".join(t.split()).lower()


VARIANTS = {lab: {norm(text), *(norm(v) for v in alts)} for lab, text, alts in WORDS}


def exact_label(transcript: str):
    """The label whose spelling the whole transcript matches, else None (a wrong or extra word)."""
    n = norm(transcript)
    for lab, forms in VARIANTS.items():
        if n in forms:
            return lab
    return None


def _edit(a: str, b: str) -> int:
    prev = list(range(len(b) + 1))
    for i, ca in enumerate(a, 1):
        cur = [i]
        for j, cb in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (ca != cb)))
        prev = cur
    return prev[-1]


def snap_label(transcript: str):
    """Text-level matching: the diary word whose spelling is closest to what the recogniser wrote."""
    n = norm(transcript)
    if not n:
        return None
    best, best_d = None, 1e9
    for lab, forms in VARIANTS.items():
        for f in forms:
            d = _edit(n, f) / max(len(f), 1)
            if d < best_d:
                best, best_d = lab, d
    return best
