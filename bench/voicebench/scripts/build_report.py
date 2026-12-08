# Collects every result into report/data.json and converts the voice samples to MP3 for the listening page.
import glob, json, os, re, statistics as st, subprocess, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import norm, edits, wer_cer

V = "G:/voicebench"
REP = f"{V}/report"
FF = sys.argv[1] if len(sys.argv) > 1 else "ffmpeg"
os.makedirs(f"{REP}/audio", exist_ok=True)

S = json.load(open(f"{V}/sentences.json", encoding="utf-8"))
R = json.load(open(f"{V}/spoken_refs.json", encoding="utf-8"))
SC = json.load(open(f"{V}/out/tts-scores-indicconformer.json", encoding="utf-8"))
UT = json.load(open(f"{V}/out/utmos.json"))

# ---- voices: what each one is, where it runs, licence, size, speed on the phone
PHONE = {  # measured on the Redmi Note 9 Pro Max (Snapdragon 720G), seconds of work per second of speech
    "piper": {"rtf": 0.196, "how": "sherpa-onnx, 4 threads (native)"},
    "mithi-tiny": {"rtf": 1.96, "how": "web engine (WebAssembly), 1 thread, as the app's web view would run it"},
    "mithi-edge": {"rtf": 4.40, "how": "web engine (WebAssembly), 1 thread"},
    "google": {"rtf": 0.116, "how": "Android's own Google voice (synthesizeToFile), offline voice data"},
}
FAM = {
    "mithi-tiny": {"name": "Mithi Tiny", "size": "13 MB", "licence": "Apache-2.0 (pronunciation by espeak-ng, GPL-3)",
                   "langs": "hi mr kn ta te + 6 more", "note": "13 M parameters; 2 voices"},
    "mithi-edge": {"name": "Mithi v1 Edge", "size": "39 MB", "licence": "Apache-2.0 (espeak-ng, GPL-3)",
                   "langs": "hi mr kn ta te + 6 more", "note": "48 M parameters; 10 voices"},
    "piper": {"name": "Piper", "size": "61 MB per voice", "licence": "per voice (see below)", "langs": "one language per voice",
              "note": "VITS; runs through sherpa-onnx on Android"},
    "mms": {"name": "Meta MMS-TTS", "size": "139 MB per language", "licence": "CC-BY-NC-4.0: non-commercial only",
            "langs": "one language per model", "note": "cannot read digits: 2700 is silently skipped"},
    "kokoro": {"name": "Kokoro-82M", "size": "330 MB", "licence": "Apache-2.0", "langs": "Hindi only (of these five)",
               "note": "82 M parameters"},
    "sarvam": {"name": "Sarvam Bulbul v4 flash (online, paid)", "size": "online", "licence": "paid API, ₹2 per 1,000 characters",
               "langs": "all five", "note": "the app's online voice: the reference, not an offline option"},
    "google": {"name": "Google voice on the phone", "size": "built into Android; voice data per language",
               "licence": "comes with the phone", "langs": "hi kn ta installed on this phone; mr te need 'Install voice data'",
               "note": "Android text-to-speech, offline voice data"},
}
# Sarvam uses one voice per language (the app's choice, src/lib/upgrades.ts)
SARVAM_VOICE = {"hi": ("Ishita", "F"), "mr": ("Ishita", "F"), "kn": ("Chaitra", "F"), "ta": ("Gokul", "M"), "te": ("Kavitha", "F")}
PIPER_LIC = {"priyamvada": "CC-BY-NC-SA-4.0: non-commercial", "pratham": "CC-BY-NC-SA-4.0: non-commercial",
             "rohan": "IIT Madras IndicTTS licence: ask before commercial use", "maya": "IIT Madras IndicTTS licence: ask before commercial use",
             "padmavathi": "CC-BY-4.0", "venkatesh": "CC-BY-4.0", "google": "CC-BY-SA-4.0"}
GENDER = {"charvi": "F", "satvik": "M", "vaidehi": "F", "priyamvada": "F", "pratham": "M", "rohan": "M", "google": "F",
          "padmavathi": "F", "maya": "F", "venkatesh": "M", "hf_alpha": "F", "hf_beta": "F"}


def describe(eng):
    phone = eng.startswith("phone-")
    base = eng[len("phone-"):] if phone else eng
    fam = next(f for f in FAM if base.startswith(f))
    voice = base.split("-")[-1]
    if fam in ("mms", "sarvam", "google"):
        voice = ""
    vname = {"hf_alpha": "Alpha", "hf_beta": "Beta", "google": "Google-data voice"}.get(voice, voice.capitalize())
    label = FAM[fam]["name"] + (f" · {vname}" if voice else "") + (" (made on the phone)" if phone else "")
    if fam == "google":
        label = "Google · the phone's own voice (made on the phone)"
    lic = PIPER_LIC.get(voice, FAM[fam]["licence"]) if fam == "piper" else FAM[fam]["licence"]
    return {"id": eng, "family": fam, "label": label, "voice": voice, "gender": GENDER.get(voice, ""), "licence": lic,
            "size": FAM[fam]["size"], "phone_rtf": PHONE.get(fam, {}).get("rtf"), "made_on_phone": phone,
            "online": fam == "sarvam"}


voices = []
for eng in sorted(SC):
    d = describe(eng)
    d["pc_rtf"] = round(SC[eng]["rtf_pc"], 3)
    d["langs"] = {}
    for l, x in SC[eng]["langs"].items():
        ut = [v for k, v in UT.get(eng, {}).items() if k.startswith(l + "-")]
        d["langs"][l] = {"cer": round(x["cer"], 4), "cer_plain": round(x["cer_plain"], 4), "cer_num_name": round(x["cer_num_name"], 4),
                         "utmos": round(st.mean(ut), 2) if ut else None,
                         "items": {k: {"heard": v["hyp"], "cer": round(v["cer"], 3), "utmos": round(UT.get(eng, {}).get(k, 0), 2)}
                                   for k, v in x["items"].items()}}
        if d["family"] == "sarvam":
            d["langs"][l]["voice_name"], d["langs"][l]["gender"] = SARVAM_VOICE[l]
    voices.append(d)

# ---- one MP3 per voice and language (mono, 48 kbps): the ten sentences with 0.7 s of silence between them;
# the page plays a sentence by its start and end time.
import numpy as np, soundfile as sf
GAP = 0.7
n = 0
os.makedirs(f"{REP}/audio", exist_ok=True)
for d in voices:
    for l, x in d["langs"].items():
        parts, seg, t = [], {}, 0.0
        sr0 = None
        for it in S[l]:
            wav = f"{V}/out/tts/{d['id']}/{l}-{it['id']}.wav"
            if not os.path.exists(wav):
                continue
            a, sr = sf.read(wav, dtype="float32", always_2d=True)
            a = a.mean(axis=1)
            sr0 = sr0 or sr
            assert sr == sr0
            if parts:
                parts.append(np.zeros(int(GAP * sr), np.float32)); t += GAP
            seg[it["id"]] = [round(t, 3), round(t + len(a) / sr, 3)]
            parts.append(a); t += len(a) / sr
        name = f"{d['id']}-{l}.mp3"
        x["clip"] = {"file": f"audio/{name}", "seg": seg}
        tmp = f"{REP}/audio/_tmp.wav"
        sf.write(tmp, np.concatenate(parts), sr0, subtype="PCM_16")
        subprocess.run([FF, "-loglevel", "error", "-y", "-i", tmp, "-ac", "1", "-b:a", "48k", f"{REP}/audio/{name}"], check=True)
        os.remove(tmp)
        n += 1
print("mp3 made", n)

# ---- listening (speech-to-text) on real human speech
STT_INFO = {
    "indicconformer": {"name": "IndicConformer 600M (AI4Bharat)", "size": "659 MB per language (int8)", "licence": "MIT",
                       "phone_rtf": 0.25, "phone_ram": "736 MB", "load": "about 3 s"},
    "omni300m": {"name": "Omnilingual ASR 300M (Meta)", "size": "350 MB, all languages (int8)", "licence": "Apache-2.0",
                 "phone_rtf": 0.48, "phone_ram": "535 MB", "load": "about 2 s"},
    "vosk": {"name": "Vosk small (Hindi, Telugu)", "size": "42 MB (hi), 58 MB (te)", "licence": "Apache-2.0", "phone_rtf": None},
    "dolphin": {"name": "Dolphin base (DataoceanAI)", "size": "81 MB (int8)", "licence": "Apache-2.0", "phone_rtf": None},
    "whisper-small": {"name": "Whisper small (OpenAI)", "size": "464 MB", "licence": "MIT", "phone_rtf": None},
    "whisper-large-v3-turbo": {"name": "Whisper large-v3 turbo (OpenAI)", "size": "1.6 GB", "licence": "MIT", "phone_rtf": None},
    "sarvam": {"name": "Sarvam saaras:v4 (online, paid)", "size": "online", "licence": "paid API, ₹30 per hour of audio",
               "phone_rtf": None, "online": True},
}
stt = []
for f in sorted(glob.glob(f"{V}/out/stt/fleurs-*.json")):
    d = json.load(open(f, encoding="utf-8"))
    e = d["engine"]
    row = {"id": e, **STT_INFO.get(e, {"name": e}), "langs": {}}
    for l, x in d["langs"].items():
        s10 = x["samples"][:10]  # the same first 10 clips for every listener (Whisper and Sarvam ran on these only)
        w10, c10 = wer_cer([a["ref"] for a in s10], [a["hyp"] for a in s10])
        row["langs"][l] = {"wer": round(x["wer"], 4), "cer": round(x["cer"], 4), "wer10": round(w10, 4), "rtf_pc": round(x["rtf"], 3),
                           "clips": len(x["samples"]), "example": x["samples"][0]}
    stt.append(row)

# the app's own sentences (spoken by the offline voices) heard by each listening model
inapp = {}
for f in glob.glob(f"{V}/out/stt/tts-judge-*.json"):
    e = os.path.basename(f)[len("tts-judge-"):-5]
    J = json.load(open(f, encoding="utf-8"))
    per = {}
    for eng, hyps in J.items():
        if not (eng.startswith("mithi-") or eng.startswith("piper-")):
            continue  # clear voices only, so the listener is what is measured
        for k, h in hyps.items():
            l = k.split("-")[0]
            r = norm(R[k]["spoken"]).replace(" ", ""); hh = norm(h).replace(" ", "")
            a = per.setdefault(l, [0, 0]); a[0] += edits(list(r), list(hh)); a[1] += len(r)
    inapp[e] = {l: round(a / b, 4) for l, (a, b) in per.items()}

data = {"sentences": {f"{l}-{it['id']}": {"lang": l, "id": it["id"], "text": it["text"], "spoken": R[f"{l}-{it['id']}"]["spoken"]}
                      for l, items in S.items() for it in items},
        "voices": voices, "stt": stt, "stt_inapp_cer": inapp,
        "human_utmos": {k[len("human-fleurs-"):]: round(st.mean(v.values()), 2) for k, v in UT.items() if k.startswith("human-fleurs-")}}
json.dump(data, open(f"{REP}/data.json", "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("voices", len(voices), "stt", len(stt), "inapp", list(inapp), "bytes", os.path.getsize(f"{REP}/data.json"))
