# Downloads every model under test into G:/voicebench/models/<name>/ (one folder each). Safe to re-run.
import os, sys, tarfile, zipfile, urllib.request, shutil, time
from huggingface_hub import snapshot_download, hf_hub_download

M = "G:/voicebench/models"
os.makedirs(M, exist_ok=True)

def log(*a):
    print(time.strftime("%H:%M:%S"), *a, flush=True)

def fetch(url, dest):
    if os.path.exists(dest):
        return dest
    tmp = dest + ".part"
    with urllib.request.urlopen(url) as r, open(tmp, "wb") as f:
        shutil.copyfileobj(r, f, 1 << 20)
    os.replace(tmp, dest)
    return dest

def untar(url, into):
    if os.path.isdir(into) and os.listdir(into):
        return
    os.makedirs(into, exist_ok=True)
    arc = fetch(url, into + ".archive")
    if arc.endswith(".archive") and url.endswith(".zip"):
        with zipfile.ZipFile(arc) as z:
            for n in z.namelist():
                assert not n.startswith("/") and ".." not in n, n
            z.extractall(into)
    else:
        with tarfile.open(arc) as t:
            t.extractall(into, filter="data")
    os.remove(arc)

jobs = sys.argv[1:] or ["tts", "asr-small", "indic", "whisper"]
GH = "https://github.com/k2-fsa/sherpa-onnx/releases/download"

if "tts" in jobs:
    snapshot_download("Oomni/mithi-tiny", local_dir=f"{M}/mithi-tiny", ignore_patterns=["assets/*"])
    log("mithi-tiny")
    snapshot_download("Oomni/mithi-v1-edge", local_dir=f"{M}/mithi-edge")
    log("mithi-edge")
    for v in ["hi/hi_IN/pratham/medium", "hi/hi_IN/priyamvada/medium", "hi/hi_IN/rohan/medium", "mr/mr_IN/google/medium",
              "kn/kn_IN/google/medium", "ta/ta_IN/google/medium", "te/te_IN/maya/medium", "te/te_IN/padmavathi/medium",
              "te/te_IN/venkatesh/medium"]:
        snapshot_download("rhasspy/piper-voices", local_dir=f"{M}/piper", allow_patterns=[f"{v}/*"])
    log("piper")
    for l in ["hin", "mar", "kan", "tam", "tel"]:
        snapshot_download(f"facebook/mms-tts-{l}", local_dir=f"{M}/mms-tts-{l}", allow_patterns=["*.json", "*.safetensors", "*.md"])
    log("mms")
    untar(f"{GH}/tts-models/kokoro-multi-lang-v1_0.tar.bz2", f"{M}/kokoro")
    log("kokoro")

if "asr-small" in jobs:
    untar(f"{GH}/asr-models/sherpa-onnx-omnilingual-asr-1600-languages-300M-ctc-v2-int8-2026-02-05.tar.bz2", f"{M}/omni300m")
    log("omni300m")
    untar(f"{GH}/asr-models/sherpa-onnx-dolphin-base-ctc-multi-lang-int8-2025-04-02.tar.bz2", f"{M}/dolphin-base")
    log("dolphin")
    for n in ["vosk-model-small-hi-0.22", "vosk-model-small-te-0.42"]:
        untar(f"https://alphacephei.com/vosk/models/{n}.zip", f"{M}/{n}")
    log("vosk")
    untar(f"{GH}/v2.0.3/sherpa-onnx-v2.0.3-android-aarch64-termux-shared.tar.bz2", f"{M}/sherpa-android")
    log("sherpa-android")

if "indic" in jobs:
    for l in ["hi", "mr", "kn", "ta", "te"]:
        hf_hub_download("Docglasses-AI/indic-conformer-600m-sherpa-onnx-int8", f"indicconformer-{l}.int8.onnx", local_dir=f"{M}/indicconformer")
        log("indicconformer", l)
    hf_hub_download("Docglasses-AI/indic-conformer-600m-sherpa-onnx-int8", "indicconformer-tokens.txt", local_dir=f"{M}/indicconformer")
    hf_hub_download("Docglasses-AI/indic-conformer-600m-sherpa-onnx-int8", "README.md", local_dir=f"{M}/indicconformer")

if "whisper" in jobs:
    from faster_whisper import download_model
    for n in ["small", "large-v3-turbo"]:
        download_model(n, output_dir=f"{M}/whisper-{n}")
        log("whisper", n)

log("done", jobs)
