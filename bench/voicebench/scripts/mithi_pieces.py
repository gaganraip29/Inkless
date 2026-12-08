# Text -> the inputs Mithi Tiny's browser engine needs (run on the PC; the phone then times only the neural part).
import json, sys
sys.path.insert(0, "G:/voicebench/scripts/mithi_shim")
sys.path.insert(0, "G:/voicebench/models/mithi-demo/py")
import mithi_tts.web as W
W.init("G:/voicebench/data/mithi-tiny-onnx")
S = json.load(open("G:/voicebench/sentences.json", encoding="utf-8"))
out = {}
for lang, items in S.items():
    for it in items:
        out[f"{lang}-{it['id']}"] = {"lang": lang, "pieces": json.loads(W.process(it["text"], lang, 400))}
json.dump(out, open("G:/voicebench/data/mithi_pieces.json", "w", encoding="utf-8"), ensure_ascii=False)
print(len(out), sum(len(v["pieces"]) for v in out.values()), "pieces")
