# Mithi Tiny / Mithi v1 Edge: speak every app sentence, record time to make it and audio length.
# usage: tts_mithi.py <tiny|edge> <voice> [threads]
import importlib.util, json, os, sys, time
import numpy as np, soundfile as sf

which, voice = sys.argv[1], sys.argv[2]
threads = int(sys.argv[3]) if len(sys.argv) > 3 else 4
import torch
torch.set_num_threads(threads)
root = f"G:/voicebench/models/mithi-{which}"
spec = importlib.util.spec_from_file_location("mithi_run", f"{root}/run.py")
mod = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mod)
t0 = time.time()
tts = mod.Mithi(root, device="cpu")
load_s = time.time() - t0
S = json.load(open("G:/voicebench/sentences.json", encoding="utf-8"))
name = f"mithi-{which}-{voice}"
out = f"G:/voicebench/out/tts/{name}"
os.makedirs(out, exist_ok=True)
rows = []
for lang, items in S.items():
    for it in items:
        t = time.time()
        a = tts.synthesize(it["text"], lang=lang, voice=voice)
        dt = time.time() - t
        dur = len(a) / mod.SR
        sf.write(f"{out}/{lang}-{it['id']}.wav", a, mod.SR, subtype="PCM_16")
        rows.append({"lang": lang, "id": it["id"], "secs": dt, "audio": dur})
        print(lang, it["id"], f"{dt:.2f}s for {dur:.2f}s", flush=True)
json.dump({"engine": name, "threads": threads, "load_s": load_s, "rows": rows}, open(f"{out}/timing.json", "w"), indent=1)
tot = sum(r["secs"] for r in rows); aud = sum(r["audio"] for r in rows)
print(f"{name}: load {load_s:.1f}s, {tot:.1f}s to make {aud:.1f}s of audio, RTF {tot/aud:.3f}")
