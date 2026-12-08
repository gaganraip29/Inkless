# Real human speech for the listening (STT) test: the first N clips of Google FLEURS test split per language,
# streamed so only those clips are downloaded. FLEURS is CC-BY-4.0.
import csv, io, json, os, sys, tarfile, urllib.request

N = int(sys.argv[1]) if len(sys.argv) > 1 else 30
OUT = "G:/voicebench/data/fleurs"
BASE = "https://huggingface.co/datasets/google/fleurs/resolve/main/data"
os.makedirs(OUT, exist_ok=True)
meta = {}
for lang, code in [("hi", "hi_in"), ("mr", "mr_in"), ("kn", "kn_in"), ("ta", "ta_in"), ("te", "te_in")]:
    tsv = urllib.request.urlopen(f"{BASE}/{code}/test.tsv").read().decode("utf-8")
    rows = {}
    for r in csv.reader(io.StringIO(tsv), delimiter="\t", quoting=csv.QUOTE_NONE):
        # id, file_name, raw_transcription, transcription, phonemes, num_samples, gender
        rows[r[1]] = {"id": r[0], "raw": r[2], "norm": r[3], "samples": int(r[5]), "gender": r[6]}
    os.makedirs(f"{OUT}/{lang}", exist_ok=True)
    got, seen_ids = [], set()
    with urllib.request.urlopen(f"{BASE}/{code}/audio/test.tar.gz") as resp:
        with tarfile.open(fileobj=resp, mode="r|gz") as t:
            for m in t:
                if not m.isfile():
                    continue
                name = os.path.basename(m.name)
                r = rows.get(name)
                if not r or r["id"] in seen_ids:  # one recording per sentence: more sentences, more speakers
                    continue
                data = t.extractfile(m).read()
                with open(f"{OUT}/{lang}/{name}", "wb") as f:
                    f.write(data)
                seen_ids.add(r["id"])
                got.append({"file": f"{lang}/{name}", **r})
                if len(got) >= N:
                    break
    meta[lang] = got
    print(lang, len(got), sum(x["samples"] for x in got) / 16000 / 60, "min", flush=True)
json.dump(meta, open(f"{OUT}/meta.json", "w", encoding="utf-8"), ensure_ascii=False, indent=1)
