"""Can matching the frequency pattern of a word identify it? Test on the 20 diary words, in quiet and in noise.

    G:/voicebench/venv/Scripts/python.exe run_match.py <audio_dir from make_audio.py> <results.json>

Test clips: takes 3, 4, 5 of every word by every voice (6 voices x 20 words x 3 = 360 clips), in 7 conditions:
quiet, Hindi babble (4 real FLEURS speakers talking at once) at 10 / 5 / 0 dB, and a kitchen-like noise (fan
hum plus utensil clatter, synthetic) at 10 / 5 / 0 dB. "dB" is speech-to-noise ratio: 0 dB = noise as loud as her.

Methods
  A. Frequency templates (MFCC + DTW), what "matching frequency" means in its plainest form:
     A1 her own voice, 1 take of each word recorded once at set-up (take 0, quiet)
     A2 her own voice, 3 takes of each word (takes 0-2, quiet)
     A3 nobody enrols: templates from the 5 OTHER voices (takes 0-2 each)
  B. Vosk small Hindi (42 MB, offline), free recognition
  C. Vosk small Hindi limited to the 20 words (a "grammar"): the recogniser may only answer with a diary word
  D. IndicConformer 600M Hindi (offline, best open model in docs/offline-voice-benchmark.md), free recognition
  E. D, then its text snapped to the nearest diary word (matching on text, not sound)
"""
import glob
import json
import os
import sys
import time
from multiprocessing import Pool

import numpy as np
import scipy.fft
import scipy.signal as ss
import soundfile as sf

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from words import LABELS, WORDS, exact_label, norm, snap_label

SR = 16000
TEST_TAKES = [3, 4, 5]
CONDS = [("quiet", None, None), ("babble", 10, "b"), ("babble", 5, "b"), ("babble", 0, "b"),
         ("kitchen", 10, "k"), ("kitchen", 5, "k"), ("kitchen", 0, "k")]
M = "G:/voicebench/models"


# ------------------------------------------------------------------ audio + noise
def load16(path):
    a, sr = sf.read(path, dtype="float32", always_2d=True)
    a = a.mean(axis=1)
    if sr != SR:
        g = np.gcd(sr, SR)
        a = ss.resample_poly(a, SR // g, sr // g).astype(np.float32)
    return a


def rms(x):
    return float(np.sqrt(np.mean(x ** 2) + 1e-12))


def speech_rms(x):
    return rms(x[np.abs(x) > 0.02 * np.abs(x).max()])


def pink(n, rng):
    spec = np.fft.rfft(rng.standard_normal(n))
    f = np.arange(len(spec)); f[0] = 1
    out = np.fft.irfft(spec / np.sqrt(f), n)
    return out / rms(out)


def kitchen(n, rng):
    """Fan / burner hum (pink noise) plus utensil clatter: bright bursts that die away in 20-80 ms."""
    out = pink(n, rng)
    b, a = ss.butter(2, [2000, 6000], btype="band", fs=SR)
    t = 0
    while True:
        t += int(rng.exponential(SR / 3))          # ~3 clatters a second
        if t >= n:
            break
        ln = min(int(0.25 * SR), n - t)
        burst = ss.lfilter(b, a, rng.standard_normal(ln)) * np.exp(-np.arange(ln) / (rng.uniform(0.02, 0.08) * SR))
        out[t:t + ln] += burst / (rms(burst[: int(0.02 * SR)]) + 1e-9) * rng.uniform(2, 6)
    return out / rms(out)


def babble(n, pool, rng, talkers=4):
    out = np.zeros(n)
    for _ in range(talkers):
        src = pool[rng.integers(len(pool))]
        if len(src) < n:
            src = np.tile(src, n // len(src) + 1)
        st = rng.integers(0, len(src) - n + 1)
        seg = src[st:st + n]
        out += seg / rms(seg)
    return out / rms(out)


def mix(clean, kind, snr, rng, pool):
    if kind is None:
        return clean
    n = len(clean)
    noise = babble(n, pool, rng) if kind == "b" else kitchen(n, rng)
    noisy = clean + noise * speech_rms(clean) / (10 ** (snr / 20))
    return (noisy / max(1.0, np.abs(noisy).max() / 0.99)).astype(np.float32)


# ------------------------------------------------------------------ frequency pattern: MFCC
def mel_fb(nfilt=26, nfft=512, lo=20, hi=8000):
    mel = lambda f: 2595 * np.log10(1 + f / 700)
    imel = lambda m: 700 * (10 ** (m / 2595) - 1)
    pts = imel(np.linspace(mel(lo), mel(hi), nfilt + 2))
    bins = np.floor((nfft + 1) * pts / SR).astype(int)
    fb = np.zeros((nfilt, nfft // 2 + 1))
    for i in range(1, nfilt + 1):
        l, c, r = bins[i - 1], bins[i], bins[i + 1]
        fb[i - 1, l:c] = (np.arange(l, c) - l) / max(c - l, 1)
        fb[i - 1, c:r] = (r - np.arange(c, r)) / max(r - c, 1)
    return fb


FB = mel_fb()
WIN = np.hamming(400)


def mfcc(x):
    x = np.append(x[0], x[1:] - 0.97 * x[:-1])
    n = 1 + (len(x) - 400) // 160
    frames = np.lib.stride_tricks.sliding_window_view(x, 400)[::160][:n] * WIN
    pw = np.abs(np.fft.rfft(frames, 512)) ** 2 / 512
    energy = 10 * np.log10(pw.sum(axis=1) + 1e-10)
    lm = np.log(pw @ FB.T + 1e-10)
    c = scipy.fft.dct(lm, type=2, axis=1, norm="ortho")[:, :13]
    # keep the word: frames well above the clip's quiet floor, plus a small margin
    thr = np.percentile(energy, 10) + 0.35 * (np.percentile(energy, 97) - np.percentile(energy, 10))
    on = np.where(energy > thr)[0]
    s, e = (max(on[0] - 5, 0), min(on[-1] + 6, n)) if len(on) else (0, n)
    c = c[s:e]
    d = np.zeros_like(c)
    if len(c) > 4:
        d[2:-2] = (c[3:-1] - c[1:-3] + 2 * (c[4:] - c[:-4])) / 10
    f = np.hstack([c, d])
    return (f - f.mean(0)) / (f.std(0) + 1e-6)           # per-word normalisation (removes mic / channel tilt)


def dtw(a, b):
    """Classic dynamic time warping: lets a slow and a fast "paanch" line up. Row-vectorised."""
    cost = np.sqrt(np.maximum((a ** 2).sum(1)[:, None] + (b ** 2).sum(1)[None, :] - 2 * a @ b.T, 0))
    prev = np.cumsum(cost[0])
    for i in range(1, len(a)):
        c = cost[i]
        step = np.empty_like(c)
        step[0] = prev[0]
        step[1:] = np.minimum(prev[1:], prev[:-1])
        S = np.cumsum(c)
        prev = S + np.minimum.accumulate(step + c - S)
    return prev[-1] / (len(a) + len(b))


# ------------------------------------------------------------------ workers
T = {}


def init(templates):
    global T
    T = templates


def dtw_job(item):
    """item: (voice, label, take, cond_idx, features). Returns min distance per label for A1, A2, A3."""
    voice, lab, take, ci, f = item
    out = {}
    for name, sel in (("A1", lambda v, t: v == voice and t == 0), ("A2", lambda v, t: v == voice and t <= 2),
                      ("A3", lambda v, t: v != voice and t <= 2)):
        best = {}
        for (v, l, t), tf in T.items():
            if sel(v, t):
                d = dtw(f, tf)
                if d < best.get(l, 1e9):
                    best[l] = d
        out[name] = best
    return voice, lab, take, ci, out



# ------------------------------------------------------------------ Vosk workers
YESNO = ["haan", "nahi"]
NUMS = [l for l in LABELS if l not in ("haan", "nahi", "sunita", "sharmaji", "rekha")]
VM = None
GRAMMARS = {}


def _grammar(labels):
    ph = set()
    for lab, text, alts in WORDS:
        if lab in labels:
            ph.add(norm(text)); ph.update(norm(a) for a in alts if not a.isdigit())
    return json.dumps(sorted(ph) + ["[unk]"], ensure_ascii=False)


def vosk_init():
    global VM, GRAMMARS
    import vosk
    vosk.SetLogLevel(-1)
    VM = vosk.Model(glob.glob(f"{M}/vosk-model-small-hi-*/*")[0])
    GRAMMARS = {"B": None, "C": _grammar(LABELS), "C_yesno": _grammar(YESNO), "C_nums": _grammar(NUMS)}


RECS = {}


def _vosk(x, gram):
    """One recogniser per word list, reused clip after clip (building one per clip is slow and uses memory)."""
    import vosk
    try:
        r = RECS.get(gram)
        if r is None:
            r = RECS[gram] = vosk.KaldiRecognizer(VM, SR, gram) if gram else vosk.KaldiRecognizer(VM, SR)
        r.AcceptWaveform((np.clip(x, -1, 1) * 32767).astype(np.int16).tobytes())
        text = json.loads(r.FinalResult())["text"]
        r.Reset()
        return text
    except Exception:
        RECS.pop(gram, None)
        return ""   # counted as a miss (the app would ask again)


def vosk_job(item):
    key, x = item
    label = key[1]
    out = {"B": _vosk(x, GRAMMARS["B"]), "C": _vosk(x, GRAMMARS["C"])}
    if label in YESNO:
        out["C_yesno"] = _vosk(x, GRAMMARS["C_yesno"])
    if label in NUMS:
        out["C_nums"] = _vosk(x, GRAMMARS["C_nums"])
    return key, out


class VoskJob:
    @staticmethod
    def speed_probe(x):
        if VM is None:
            vosk_init()
        t = time.time()
        _vosk(x, None)
        return time.time() - t


# ------------------------------------------------------------------ main
def main():
    audio_dir, out_path = sys.argv[1], sys.argv[2]
    voices = sorted(os.path.basename(d) for d in glob.glob(f"{audio_dir}/*") if os.path.isdir(d))
    pool_audio = [load16(f) for f in sorted(glob.glob("G:/voicebench/data/fleurs/hi/*.wav"))]
    print("voices:", voices, "| babble pool:", len(pool_audio), "real Hindi clips", flush=True)

    # templates: every voice, takes 0-2, quiet
    templates = {(v, l, t): mfcc(load16(f"{audio_dir}/{v}/{l}_{t}.wav")) for v in voices for l in LABELS for t in (0, 1, 2)}

    # test clips in every condition (seeded, so every method hears the exact same noisy audio)
    tests = []
    for ci, (cname, snr, kind) in enumerate(CONDS):
        for vi, v in enumerate(voices):
            for li, l in enumerate(LABELS):
                for t in TEST_TAKES:
                    rng = np.random.default_rng(10000 * ci + 100 * vi * 20 + li * 7 + t)
                    tests.append((v, l, t, ci, mix(load16(f"{audio_dir}/{v}/{l}_{t}.wav"), kind, snr, rng, pool_audio)))
    print(len(tests), "test clips", flush=True)

    res = {"conds": [f"{c}" if s is None else f"{c} {s} dB" for c, s, _ in CONDS], "voices": voices,
           "labels": LABELS, "rows": []}
    rows = {(v, l, t, ci): {"voice": v, "label": l, "take": t, "cond": ci} for v, l, t, ci, _ in tests}

    # A. frequency templates
    t0 = time.time()
    a = templates[(voices[0], "paanch", 0)]
    b = templates[(voices[0], "paanch", 1)]
    t1 = time.time()
    for _ in range(200):
        dtw(a, b)
    res["dtw_ms_per_compare"] = (time.time() - t1) / 200 * 1000
    ck = out_path + ".dtw.json"   # checkpoint: the template part takes minutes and never changes
    if os.path.exists(ck):
        for r in json.load(open(ck, encoding="utf-8")):
            rows[(r["voice"], r["label"], r["take"], r["cond"])].update({k: r[k] for k in ("A1", "A2", "A3")})
    else:
        with Pool(os.cpu_count(), initializer=init, initargs=(templates,)) as p:
            for v, l, t, ci, out in p.imap_unordered(dtw_job, [(v, l, t, ci, mfcc(x)) for v, l, t, ci, x in tests], chunksize=8):
                rows[(v, l, t, ci)].update({k: d for k, d in out.items()})
        json.dump(list(rows.values()), open(ck, "w", encoding="utf-8"))
    print(f"DTW done in {time.time() - t0:.0f} s ({res['dtw_ms_per_compare']:.2f} ms per comparison)", flush=True)

    # B, C, C*. Vosk: free, limited to the 20 words, and limited to the words that fit the moment
    t0 = time.time()
    single = []
    for _ in range(3):   # speed of one recogniser on one core, for the report
        r = VoskJob.speed_probe(tests[0][4])
        single.append(r)
    res["vosk_s_per_clip_one_core"] = float(np.median(single))
    with Pool(3, initializer=vosk_init) as p:   # each worker holds its own model (this PC has 7.5 GB)
        for key, out in p.imap_unordered(vosk_job, [((v, l, t, ci), x) for v, l, t, ci, x in tests], chunksize=8):
            rows[key].update(out)
    print(f"Vosk done in {time.time() - t0:.0f} s ({res['vosk_s_per_clip_one_core']:.2f} s per clip on one core)", flush=True)

    # D. IndicConformer
    import sherpa_onnx
    rec = sherpa_onnx.OfflineRecognizer.from_nemo_ctc(model=f"{M}/indicconformer/indicconformer-hi.int8.onnx",
                                                      tokens=f"{M}/indicconformer/indicconformer-tokens.txt",
                                                      num_threads=8, decoding_method="greedy_search")
    t0, aud = time.time(), 0.0
    for i in range(0, len(tests), 32):
        batch = tests[i:i + 32]
        streams = []
        for v, l, t, ci, x in batch:
            s = rec.create_stream(); s.accept_waveform(SR, x); streams.append(s); aud += len(x) / SR
        rec.decode_streams(streams)
        for (v, l, t, ci, _), s in zip(batch, streams):
            rows[(v, l, t, ci)]["D"] = s.result.text
    res["D_rtf"] = (time.time() - t0) / aud
    print(f"IndicConformer done, RTF {res['D_rtf']:.3f}", flush=True)

    res["rows"] = list(rows.values())
    json.dump(res, open(out_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print("saved", out_path)


if __name__ == "__main__":
    main()
