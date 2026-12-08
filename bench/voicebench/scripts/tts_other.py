# Piper, Meta MMS-TTS and Kokoro: speak every app sentence in the languages each one has; time it.
# usage: tts_other.py piper|mms|kokoro [threads]
import glob, json, os, sys, time
import numpy as np, soundfile as sf

engine = sys.argv[1]
threads = int(sys.argv[2]) if len(sys.argv) > 2 else 4
S = json.load(open("G:/voicebench/sentences.json", encoding="utf-8"))
M = "G:/voicebench/models"
OUT = "G:/voicebench/out/tts"


def run(name, langs, make, sr_of, load_s):
    out = f"{OUT}/{name}"
    os.makedirs(out, exist_ok=True)
    rows = []
    for lang in langs:
        for it in S[lang]:
            t = time.time()
            a = make(lang, it["text"])
            dt = time.time() - t
            sr = sr_of(lang)
            sf.write(f"{out}/{lang}-{it['id']}.wav", a, sr, subtype="PCM_16")
            rows.append({"lang": lang, "id": it["id"], "secs": dt, "audio": len(a) / sr})
    json.dump({"engine": name, "threads": threads, "load_s": load_s, "rows": rows}, open(f"{out}/timing.json", "w"), indent=1)
    tot = sum(r["secs"] for r in rows); aud = sum(r["audio"] for r in rows)
    print(f"{name}: {tot:.1f}s to make {aud:.1f}s of audio, RTF {tot/aud:.3f}", flush=True)


if engine == "piper":
    from piper import PiperVoice, SynthesisConfig
    # Female speaker where the voice has several (the app's voice is a woman's); one male Hindi/Telugu voice too.
    VOICES = {"hi": [("priyamvada", None), ("pratham", None), ("rohan", None)], "mr": [("google", 0)],
              "kn": [("google", 0)], "ta": [("google", 0)], "te": [("padmavathi", None), ("maya", None), ("venkatesh", None)]}
    for lang, vs in VOICES.items():
        for v, spk in vs:
            path = glob.glob(f"{M}/piper/{lang}/{lang}_IN/{v}/medium/*.onnx")[0]
            t = time.time()
            voice = PiperVoice.load(path)
            load_s = time.time() - t
            cfg = SynthesisConfig(speaker_id=spk)
            make = lambda l, text: np.concatenate([c.audio_float_array for c in voice.synthesize(text, cfg)])
            run(f"piper-{lang}-{v}", [lang], make, lambda l: voice.config.sample_rate, load_s)

elif engine == "mms":
    import torch
    from transformers import VitsModel, AutoTokenizer
    torch.set_num_threads(threads)
    for lang, code in [("hi", "hin"), ("mr", "mar"), ("kn", "kan"), ("ta", "tam"), ("te", "tel")]:
        t = time.time()
        model = VitsModel.from_pretrained(f"{M}/mms-tts-{code}").eval()
        tok = AutoTokenizer.from_pretrained(f"{M}/mms-tts-{code}")
        load_s = time.time() - t
        torch.manual_seed(0)

        def make(l, text):
            with torch.no_grad():
                return model(**tok(text, return_tensors="pt")).waveform[0].numpy()
        run(f"mms-{lang}", [lang], make, lambda l: model.config.sampling_rate, load_s)

elif engine == "kokoro":
    # Official Kokoro-82M (Apache-2.0) with its own Hindi front end (misaki + espeak-ng); Hindi is its only Indian language.
    import torch
    from kokoro import KPipeline
    torch.set_num_threads(threads)
    t = time.time()
    pipe = KPipeline(lang_code="h", repo_id="hexgrad/Kokoro-82M", device="cpu")
    load_s = time.time() - t
    for nm in ["hf_alpha", "hf_beta"]:
        make = lambda l, text: np.concatenate([r.audio.numpy() for r in pipe(text, voice=nm, speed=1.0)])
        run(f"kokoro-hi-{nm}", ["hi"], make, lambda l: 24000, load_s)
