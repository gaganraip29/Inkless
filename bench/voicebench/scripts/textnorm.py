# Text clean-up used for every score, the same for every model: Unicode NFC, no punctuation, no zero-width
# characters, chandrabindu = anusvara (पाँच = पांच), nukta dropped, one space between words.
import re, unicodedata

PUNCT = re.compile(r"[।॥.,!?;:'\"“”‘’()\[\]{}\-–—…/\\|*_<>@#%&+=~`^]")
ZW = re.compile(r"[​‌‍﻿]")


def norm(s: str) -> str:
    s = unicodedata.normalize("NFC", s or "").lower()
    s = ZW.sub("", s)
    s = s.replace("ँ", "ं").replace("़", "")  # chandrabindu -> anusvara; nukta
    s = PUNCT.sub(" ", s)
    return re.sub(r"\s+", " ", s).strip()


def edits(a, b):
    # Levenshtein distance between two sequences
    prev = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        cur = [i]
        for j, y in enumerate(b, 1):
            cur.append(min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x != y)))
        prev = cur
    return prev[-1]


def wer_cer(refs, hyps):
    """Corpus WER and CER (CER without spaces, so word-joining differences in Dravidian scripts are not counted)."""
    we = wn = ce = cn = 0
    for r, h in zip(refs, hyps):
        r, h = norm(r), norm(h)
        we += edits(r.split(), h.split()); wn += max(1, len(r.split()))
        rc, hc = r.replace(" ", ""), h.replace(" ", "")
        ce += edits(list(rc), list(hc)); cn += max(1, len(rc))
    return we / wn, ce / cn
