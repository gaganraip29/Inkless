"""Is noise breaking the *matching*, or only the finding of where the word starts and ends?

Same noisy clips as run_match.py, but the word's start and end are taken from the clean clip (as if the pod knew
exactly when she spoke: a button, or an own-voice detector). Only methods A1 and A2 (her own stored patterns).

    G:/voicebench/venv/Scripts/python.exe oracle_endpoints.py <audio_dir> <results.json>   (adds A1o, A2o)
"""
import glob
import json
import os
import sys

import numpy as np
import scipy.fft

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import run_match as R
from words import LABELS


def frames(x):
    x = np.append(x[0], x[1:] - 0.97 * x[:-1])
    n = 1 + (len(x) - 400) // 160
    fr = np.lib.stride_tricks.sliding_window_view(x, 400)[::160][:n] * R.WIN
    pw = np.abs(np.fft.rfft(fr, 512)) ** 2 / 512
    energy = 10 * np.log10(pw.sum(axis=1) + 1e-10)
    c = scipy.fft.dct(np.log(pw @ R.FB.T + 1e-10), type=2, axis=1, norm="ortho")[:, :13]
    return c, energy


def bounds(energy):
    thr = np.percentile(energy, 10) + 0.35 * (np.percentile(energy, 97) - np.percentile(energy, 10))
    on = np.where(energy > thr)[0]
    return (max(on[0] - 5, 0), min(on[-1] + 6, len(energy))) if len(on) else (0, len(energy))


def feats(c):
    d = np.zeros_like(c)
    if len(c) > 4:
        d[2:-2] = (c[3:-1] - c[1:-3] + 2 * (c[4:] - c[:-4])) / 10
    f = np.hstack([c, d])
    return (f - f.mean(0)) / (f.std(0) + 1e-6)


def main():
    audio_dir, res_path = sys.argv[1], sys.argv[2]
    res = json.load(open(res_path, encoding="utf-8"))
    voices = res["voices"]
    pool = [R.load16(f) for f in sorted(glob.glob("G:/voicebench/data/fleurs/hi/*.wav"))]
    tmpl = {(v, l, t): R.mfcc(R.load16(f"{audio_dir}/{v}/{l}_{t}.wav")) for v in voices for l in LABELS for t in (0, 1, 2)}
    index = {(r["voice"], r["label"], r["take"], r["cond"]): r for r in res["rows"]}
    for ci, (cname, snr, kind) in enumerate(R.CONDS):
        for vi, v in enumerate(voices):
            for li, l in enumerate(LABELS):
                for t in R.TEST_TAKES:
                    rng = np.random.default_rng(10000 * ci + 100 * vi * 20 + li * 7 + t)
                    clean = R.load16(f"{audio_dir}/{v}/{l}_{t}.wav")
                    noisy = R.mix(clean, kind, snr, rng, pool)
                    s, e = bounds(frames(clean)[1])          # where the word really is
                    f = feats(frames(noisy)[0][s:e])
                    row = index[(v, l, t, ci)]
                    for name, takes in (("A1o", (0,)), ("A2o", (0, 1, 2))):
                        best = {}
                        for lab in LABELS:
                            best[lab] = min(R.dtw(f, tmpl[(v, lab, k)]) for k in takes)
                        row[name] = best
        print("done", cname, snr, flush=True)
    json.dump(res, open(res_path, "w", encoding="utf-8"), ensure_ascii=False, indent=0)
    print("saved")


if __name__ == "__main__":
    main()
