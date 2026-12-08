# Automatic naturalness score (UTMOS22 strong, 1-5). Trained on English listening tests: a rough signal for
# Indian languages, not a substitute for a native speaker's ear. Real human recordings (FLEURS) are scored as an anchor.
import glob, json, os, sys
import numpy as np, soundfile as sf, torch
import scipy.signal as ss

sys.path.insert(0, "G:/voicebench/scripts/utmos_shim")
sys.path.insert(0, "G:/voicebench/models/speechmos")
from speechmos.utmos22.strong.model import UTMOS22Strong

torch.set_num_threads(int(sys.argv[1]) if len(sys.argv) > 1 else 4)
URL = "https://github.com/tarepan/SpeechMOS/releases/download/v1.0.0/utmos22_strong_step7459_v1.pt"
model = UTMOS22Strong()
model.load_state_dict(torch.hub.load_state_dict_from_url(URL, map_location="cpu", progress=False, weights_only=True,
                                                         model_dir="G:/voicebench/models/speechmos/weights"))
model.eval()


def load16(path):
    a, sr = sf.read(path, dtype="float32", always_2d=True)
    a = a.mean(axis=1)
    if sr != 16000:
        g = np.gcd(sr, 16000)
        a = ss.resample_poly(a, 16000 // g, sr // g).astype(np.float32)
    return a


def score(path):
    with torch.no_grad():
        return float(model(torch.from_numpy(load16(path))[None], 16000)[0])


outp = "G:/voicebench/out/utmos.json"
res = json.load(open(outp)) if os.path.exists(outp) else {}
for d in sorted(glob.glob("G:/voicebench/out/tts/*")):
    name = os.path.basename(d)
    files = sorted(glob.glob(f"{d}/*.wav"))
    if not files or (name in res and len(res[name]) == len(files)):
        continue
    res[name] = {os.path.basename(f)[:-4]: score(f) for f in files}
    print(name, round(float(np.mean(list(res[name].values()))), 2), flush=True)
    json.dump(res, open(outp, "w"), indent=1)
meta = json.load(open("G:/voicebench/data/fleurs/meta.json", encoding="utf-8"))
for lang, items in meta.items():
    k = f"human-fleurs-{lang}"
    if k in res:
        continue
    res[k] = {os.path.basename(it["file"])[:-4]: score(f"G:/voicebench/data/fleurs/{it['file']}") for it in items[:10]}
    print(k, round(float(np.mean(list(res[k].values()))), 2), flush=True)
    json.dump(res, open(outp, "w"), indent=1)
