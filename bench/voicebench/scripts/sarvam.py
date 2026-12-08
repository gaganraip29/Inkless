# Sarvam (online, paid) as the reference the offline models are compared with. Same settings as the app.
#   sarvam.py tts      the 50 app sentences -> out/tts/sarvam-bulbul/<lang>-<id>.wav   (bulbul:v4-flash, ~2,550 chars ~ Rs 5)
#   sarvam.py stt [n]  the first n FLEURS clips per language -> out/stt/fleurs-sarvam.json (saaras:v4, Rs 30/hour)
# The key is read from the app's .env and never printed.
import base64, json, os, subprocess, sys, time
import requests, soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import wer_cer

V = "G:/voicebench"
ENV = "G:/PROJECTS/mera hisab/.env"
KEY = next(l.split("=", 1)[1].strip() for l in open(ENV, encoding="utf-8") if l.startswith("SARVAM_API_KEY="))
H = {"api-subscription-key": KEY}
LANG = {"hi": "hi-IN", "mr": "mr-IN", "kn": "kn-IN", "ta": "ta-IN", "te": "te-IN"}
VOICE = {"hi": "ishita_hi_social", "mr": "ishita_mr_conversational", "kn": "chaitra_kn_conversation",
         "ta": "gokul_ta_narration", "te": "kavitha_te_conversation"}  # the app's voices (src/lib/upgrades.ts)
FF = os.environ.get("FFMPEG", "ffmpeg")
mode = sys.argv[1]

if mode == "tts":
    S = json.load(open(f"{V}/sentences.json", encoding="utf-8"))
    out = f"{V}/out/tts/sarvam-bulbul"
    os.makedirs(out, exist_ok=True)
    log, chars = [], 0
    for l, items in S.items():
        for it in items:
            wav = f"{out}/{l}-{it['id']}.wav"
            if os.path.exists(wav):
                continue
            t = time.time()
            r = requests.post("https://api.sarvam.ai/text-to-speech", headers=H, timeout=60, json={
                "text": it["text"], "language_code": LANG[l], "speaker": VOICE[l], "model": "bulbul:v4-flash",
                "pace": 0.95, "output_audio_codec": "mp3"})
            ms = (time.time() - t) * 1000
            if not r.ok:
                print(l, it["id"], "HTTP", r.status_code, r.text[:200], flush=True)
                continue
            mp3 = wav[:-4] + ".mp3"
            open(mp3, "wb").write(base64.b64decode(r.json()["audios"][0]))
            subprocess.run([FF, "-loglevel", "error", "-y", "-i", mp3, "-ac", "1", wav], check=True)
            os.remove(mp3)
            chars += len(it["text"])
            log.append({"key": f"{l}-{it['id']}", "ms": round(ms), "audio_s": round(sf.info(wav).duration, 3), "chars": len(it["text"])})
            print(l, it["id"], f"{ms:.0f} ms", flush=True)
    old = json.load(open(f"{out}/timing.json")) if os.path.exists(f"{out}/timing.json") else []
    json.dump(old + log, open(f"{out}/timing.json", "w"), indent=1)
    print(f"characters sent {chars}, about Rs {chars / 1000 * 2:.2f}")

elif mode == "stt":
    n = int(sys.argv[2]) if len(sys.argv) > 2 else 10
    meta = json.load(open(f"{V}/data/fleurs/meta.json", encoding="utf-8"))
    res = {"engine": "sarvam", "threads": 0, "langs": {}}
    total = 0.0
    for l in LANG:
        refs, hyps, secs, aud = [], [], 0.0, 0.0
        for it in meta[l][:n]:
            path = f"{V}/data/fleurs/{it['file']}"
            dur = sf.info(path).duration
            t = time.time()
            with open(path, "rb") as f:
                r = requests.post("https://api.sarvam.ai/speech-to-text", headers=H, timeout=90,
                                  files={"file": ("speech.wav", f, "audio/wav")},
                                  data={"model": "saaras:v4", "language_code": LANG[l], "mode": "transcribe"})
            secs += time.time() - t
            if not r.ok:
                print(l, it["id"], "HTTP", r.status_code, r.text[:200], flush=True)
                continue
            aud += dur; total += dur
            refs.append(it["norm"]); hyps.append(str(r.json().get("transcript", "")))
        w, c = wer_cer(refs, hyps)
        res["langs"][l] = {"wer": w, "cer": c, "rtf": secs / aud, "audio_s": aud, "load_s": 0.0,
                           "samples": [{"ref": a, "hyp": b} for a, b in zip(refs, hyps)]}
        print(f"sarvam {l}: WER {w:.1%} CER {c:.1%} wait {secs / len(refs):.2f} s per clip", flush=True)
        json.dump(res, open(f"{V}/out/stt/fleurs-sarvam.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"audio sent {total / 60:.1f} min, about Rs {total / 3600 * 30:.2f}")
