# Offline listening (speech-to-text) test.
#   stt.py fleurs <engine> [threads]       real human speech (FLEURS), WER/CER and speed
#   stt.py tts <engine> [threads]          judge: transcribe every TTS clip in out/tts/* (intelligibility)
# engines: indicconformer, omni300m, dolphin, whisper-small, whisper-large-v3-turbo, vosk
import glob, json, os, sys, time
import numpy as np, soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from textnorm import wer_cer

mode, engine = sys.argv[1], sys.argv[2]
threads = int(sys.argv[3]) if len(sys.argv) > 3 else 4
LIMIT = int(os.environ.get("CLIPS", "0"))  # fleurs: only the first N clips per language
ONLY_LANGS = os.environ.get("LANGS", "").split(",") if os.environ.get("LANGS") else None  # resume: only these languages
M = "G:/voicebench/models"
LANGS = ["hi", "mr", "kn", "ta", "te"]


def load16(path):
    a, sr = sf.read(path, dtype="float32", always_2d=True)
    a = a.mean(axis=1)
    if sr != 16000:
        import scipy.signal as ss
        g = np.gcd(sr, 16000)
        a = ss.resample_poly(a, 16000 // g, sr // g).astype(np.float32)
    return a


class Engine:
    langs = LANGS

    def __init__(self, name):
        self.name = name
        self.cache = {}

    def get(self, lang):
        if lang not in self.cache:
            t = time.time()
            self.cache[lang] = self.load(lang)
            self.load_s = time.time() - t
        return self.cache[lang]


class Sherpa(Engine):
    def run(self, lang, audio):
        rec = self.get(lang)
        s = rec.create_stream()
        s.accept_waveform(16000, audio)
        rec.decode_stream(s)
        return s.result.text


class IndicConformer(Sherpa):
    def load(self, lang):
        import sherpa_onnx
        self.cache.clear()  # one 660 MB model at a time
        return sherpa_onnx.OfflineRecognizer.from_nemo_ctc(model=f"{M}/indicconformer/indicconformer-{lang}.int8.onnx",
                                                          tokens=f"{M}/indicconformer/indicconformer-tokens.txt",
                                                          num_threads=threads, decoding_method="greedy_search")


class Omni(Sherpa):
    def load(self, lang):
        import sherpa_onnx
        if "x" in self.cache:
            return self.cache["x"]
        d = glob.glob(f"{M}/omni300m/*")[0]
        r = sherpa_onnx.OfflineRecognizer.from_omnilingual_asr_ctc(model=glob.glob(f"{d}/*.onnx")[0], tokens=f"{d}/tokens.txt", num_threads=threads)
        self.cache["x"] = r
        return r


class Dolphin(Sherpa):
    def load(self, lang):
        import sherpa_onnx
        if "x" in self.cache:
            return self.cache["x"]
        d = glob.glob(f"{M}/dolphin-base/*")[0]
        r = sherpa_onnx.OfflineRecognizer.from_dolphin_ctc(model=glob.glob(f"{d}/*.onnx")[0], tokens=f"{d}/tokens.txt", num_threads=threads)
        self.cache["x"] = r
        return r


class Whisper(Engine):
    def __init__(self, name, size):
        super().__init__(name)
        self.size = size

    def load(self, lang):
        from faster_whisper import WhisperModel
        if "x" in self.cache:
            return self.cache["x"]
        m = WhisperModel(f"{M}/whisper-{self.size}", device="cpu", compute_type="int8", cpu_threads=threads)
        self.cache["x"] = m
        return m

    def run(self, lang, audio):
        # max_new_tokens/no_repeat: stop Whisper's repetition loops (common in Indian languages) from running for minutes
        segs, _ = self.get(lang).transcribe(audio, language=lang, beam_size=1, vad_filter=False, condition_on_previous_text=False,
                                            temperature=0.0, max_new_tokens=160, no_repeat_ngram_size=4)
        return " ".join(s.text for s in segs)


class Vosk(Engine):
    langs = ["hi", "te"]

    def load(self, lang):
        import vosk
        vosk.SetLogLevel(-1)
        d = glob.glob(f"{M}/vosk-model-small-{lang}-*/*")[0]
        return vosk.Model(d)

    def run(self, lang, audio):
        import vosk
        r = vosk.KaldiRecognizer(self.get(lang), 16000)
        r.AcceptWaveform((np.clip(audio, -1, 1) * 32767).astype(np.int16).tobytes())
        return json.loads(r.FinalResult())["text"]


def make(engine):
    if engine == "indicconformer": return IndicConformer(engine)
    if engine == "omni300m": return Omni(engine)
    if engine == "dolphin": return Dolphin(engine)
    if engine.startswith("whisper-"): return Whisper(engine, engine[len("whisper-"):])
    if engine == "vosk": return Vosk(engine)
    raise SystemExit(engine)


E = make(engine)
os.makedirs("G:/voicebench/out/stt", exist_ok=True)

if mode == "fleurs":
    meta = json.load(open("G:/voicebench/data/fleurs/meta.json", encoding="utf-8"))
    outf = f"G:/voicebench/out/stt/fleurs-{engine}.json"
    res = json.load(open(outf, encoding="utf-8")) if ONLY_LANGS and os.path.exists(outf) else {"engine": engine, "threads": threads, "langs": {}}
    for lang in [l for l in E.langs if not ONLY_LANGS or l in ONLY_LANGS]:
        E.get(lang)
        items = meta[lang][:LIMIT] if LIMIT else meta[lang]
        refs, hyps, secs, aud = [], [], 0.0, 0.0
        for it in items:
            a = load16(f"G:/voicebench/data/fleurs/{it['file']}")
            t = time.time()
            h = E.run(lang, a)
            secs += time.time() - t
            aud += len(a) / 16000
            refs.append(it["norm"]); hyps.append(h)
        w, c = wer_cer(refs, hyps)
        res["langs"][lang] = {"wer": w, "cer": c, "rtf": secs / aud, "audio_s": aud, "load_s": E.load_s,
                              "samples": [{"ref": r, "hyp": h} for r, h in zip(refs, hyps)]}
        print(f"{engine} {lang}: WER {w:.1%} CER {c:.1%} RTF {secs/aud:.3f}", flush=True)
        json.dump(res, open(f"G:/voicebench/out/stt/fleurs-{engine}.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)

elif mode == "tts":
    refs = json.load(open("G:/voicebench/spoken_refs.json", encoding="utf-8"))
    only = sys.argv[4].split(",") if len(sys.argv) > 4 else None
    outp = f"G:/voicebench/out/stt/tts-judge-{engine}.json"
    res = json.load(open(outp, encoding="utf-8")) if os.path.exists(outp) else {}
    dirs = sorted(d for d in glob.glob("G:/voicebench/out/tts/*") if os.path.isdir(d))
    for lang in [l for l in LANGS if l in E.langs and (not ONLY_LANGS or l in ONLY_LANGS)]:
        for d in dirs:
            name = os.path.basename(d)
            if only and name not in only:
                continue
            files = sorted(glob.glob(f"{d}/{lang}-*.wav"))
            if not files:
                continue
            got = res.setdefault(name, {})
            for f in files:
                sid = os.path.basename(f)[len(lang) + 1:-4]
                got[f"{lang}-{sid}"] = E.run(lang, load16(f))
            print(name, lang, len(files), flush=True)
            json.dump(res, open(outp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
