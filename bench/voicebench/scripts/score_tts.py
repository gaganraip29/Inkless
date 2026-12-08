# Intelligibility of every voice: the judge (IndicConformer, the best open Indian-language listener) writes down what it
# hears; CER = share of characters it got wrong against what should be heard (digits as words, names in script).
# Also: speed (real-time factor on this PC), and whether numbers and the Latin name were spoken at all.
import json, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import norm, edits

judge = sys.argv[1] if len(sys.argv) > 1 else "indicconformer"
J = json.load(open(f"G:/voicebench/out/stt/tts-judge-{judge}.json", encoding="utf-8"))
R = json.load(open("G:/voicebench/spoken_refs.json", encoding="utf-8"))


def cer(ref, hyp):
    r, h = norm(ref).replace(" ", ""), norm(hyp).replace(" ", "")
    return edits(list(r), list(h)), max(1, len(r))


out = {}
for eng, hyps in J.items():
    t = json.load(open(f"G:/voicebench/out/tts/{eng}/timing.json"))
    per_lang = {}
    for key, hyp in hyps.items():
        lang = key.split("-")[0]
        e, n = cer(R[key]["spoken"], hyp)
        L = per_lang.setdefault(lang, {"e": 0, "n": 0, "e_plain": 0, "n_plain": 0, "e_num": 0, "n_num": 0, "items": {}})
        L["e"] += e; L["n"] += n
        if R[key]["has_digits"] or R[key]["has_latin"]:
            L["e_num"] += e; L["n_num"] += n
        else:
            L["e_plain"] += e; L["n_plain"] += n
        L["items"][key] = {"hyp": hyp, "cer": e / n}
    rows = t["rows"]
    secs = sum(r["secs"] for r in rows); aud = sum(r["audio"] for r in rows)
    out[eng] = {"rtf_pc": secs / aud, "load_s": t["load_s"], "langs": {
        l: {"cer": v["e"] / v["n"], "cer_plain": v["e_plain"] / max(1, v["n_plain"]), "cer_num_name": v["e_num"] / max(1, v["n_num"]),
            "items": v["items"]} for l, v in per_lang.items()}}
json.dump(out, open(f"G:/voicebench/out/tts-scores-{judge}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
for eng, v in sorted(out.items()):
    print(f"{eng:24s} RTF {v['rtf_pc']:.3f}  " + "  ".join(f"{l}: {x['cer']:.1%} (plain {x['cer_plain']:.1%}, nums/name {x['cer_num_name']:.1%})" for l, x in v["langs"].items()))
