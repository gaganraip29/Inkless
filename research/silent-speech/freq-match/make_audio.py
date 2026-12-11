"""Speaks the 20 diary words with six offline Hindi voices, six times each, and saves 16 kHz WAV files.

    G:/voicebench/venv/Scripts/python.exe make_audio.py <out_dir>

Voices: Piper priyamvada (F), pratham (M), rohan (M); Kokoro hf_alpha (F), hf_beta (F); Meta MMS Hindi.
They stand in for six different people. These are synthetic voices, not real users: see README.md.
Each take differs in speed (and, for Piper and MMS, in the model's own randomness). Takes 1-5 are also
re-pitched by a random +-3%, so no take is an exact copy of take 0.
"""
import glob
import json
import os
import sys

os.environ.setdefault("HF_HUB_OFFLINE", "1")   # use only what is already on disk
import numpy as np
import scipy.signal as ss
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import WORDS

OUT = sys.argv[1]
M = "G:/voicebench/models"
SPEEDS = [1.0, 0.9, 1.1, 0.85, 0.95, 1.2]       # take 0 is the "enrolment" take
rng = np.random.default_rng(7)


def to16k(a, sr, factor=1.0):
    a = np.asarray(a, dtype=np.float32)
    # factor > 1 raises pitch and speeds up a little (like a slightly different day / mood)
    up, down = 16000, int(round(sr * factor))
    g = np.gcd(up, down)
    return ss.resample_poly(a, up // g, down // g).astype(np.float32)


def finish(a):
    a = a - a.mean()
    act = a[np.abs(a) > 0.02 * np.abs(a).max()]
    a = a * (10 ** (-23 / 20) / (np.sqrt(np.mean(act ** 2)) + 1e-9))   # same speaking level for every take
    pad = np.zeros(int(0.3 * 16000), np.float32)
    return np.clip(np.concatenate([pad, a, pad]), -1, 1)


def save(voice, lab, r, a):
    d = f"{OUT}/{voice}"
    os.makedirs(d, exist_ok=True)
    sf.write(f"{d}/{lab}_{r}.wav", a, 16000, subtype="PCM_16")


def piper_voices():
    from piper import PiperVoice, SynthesisConfig
    for name in ["priyamvada", "pratham", "rohan"]:
        v = PiperVoice.load(glob.glob(f"{M}/piper/hi/hi_IN/{name}/medium/*.onnx")[0])
        for lab, text, _ in WORDS:
            for r, sp in enumerate(SPEEDS):
                cfg = SynthesisConfig(length_scale=1 / sp, noise_scale=0.667, noise_w_scale=0.8)
                a = np.concatenate([c.audio_float_array for c in v.synthesize(text, cfg)])
                f = 1.0 if r == 0 else rng.uniform(0.97, 1.03)
                save(f"piper-{name}", lab, r, finish(to16k(a, v.config.sample_rate, f)))
        print("done", name, flush=True)


def kokoro_voices():
    import torch
    from kokoro import KPipeline
    torch.set_num_threads(4)
    pipe = KPipeline(lang_code="h", repo_id="hexgrad/Kokoro-82M", device="cpu")
    for nm in ["hf_alpha", "hf_beta"]:
        for lab, text, _ in WORDS:
            for r, sp in enumerate(SPEEDS):
                a = np.concatenate([x.audio.numpy() for x in pipe(text, voice=nm, speed=sp)])
                f = 1.0 if r == 0 else rng.uniform(0.97, 1.03)
                save(f"kokoro-{nm}", lab, r, finish(to16k(a, 24000, f)))
        print("done", nm, flush=True)


def mms_voice():
    import torch
    from transformers import AutoTokenizer, VitsModel
    model = VitsModel.from_pretrained(f"{M}/mms-tts-hin").eval()
    tok = AutoTokenizer.from_pretrained(f"{M}/mms-tts-hin")
    for lab, text, _ in WORDS:
        for r, sp in enumerate(SPEEDS):
            torch.manual_seed(100 + r)
            model.speaking_rate = sp
            with torch.no_grad():
                a = model(**tok(text, return_tensors="pt")).waveform[0].numpy()
            f = 1.0 if r == 0 else rng.uniform(0.97, 1.03)
            save("mms-hin", lab, r, finish(to16k(a, model.config.sampling_rate, f)))
    print("done mms", flush=True)


if __name__ == "__main__":
    piper_voices()
    kokoro_voices()
    mms_voice()
    files = sorted(glob.glob(f"{OUT}/*/*.wav"))
    json.dump({"voices": sorted({os.path.basename(os.path.dirname(f)) for f in files}), "files": len(files),
               "speeds": SPEEDS}, open(f"{OUT}/manifest.json", "w"), indent=1)
    print(len(files), "files")
