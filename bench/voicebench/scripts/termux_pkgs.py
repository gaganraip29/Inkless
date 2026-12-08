# Download Termux packages (checksum-checked against the repository index) and unpack their bin/ and lib/ files.
# usage: termux_pkgs.py <outdir> pkg...
import hashlib, io, os, sys, tarfile, urllib.request

out = sys.argv[1]
want = sys.argv[2:]
idx = open("G:/voicebench/data/termux/Packages", encoding="utf-8").read().split("\n\n")
pk = {}
for block in idx:
    d = dict(l.split(": ", 1) for l in block.splitlines() if ": " in l)
    if "Package" in d:
        pk[d["Package"]] = d
BASE = "https://packages.termux.dev/apt/termux-main/"
PREFIX = "./data/data/com.termux/files/usr/"
for n in want:
    d = pk[n]
    raw = urllib.request.urlopen(BASE + d["Filename"]).read()
    assert hashlib.sha256(raw).hexdigest() == d["SHA256"], n
    p = 8
    while p < len(raw):
        name = raw[p:p + 16].decode().strip().rstrip("/")
        size = int(raw[p + 48:p + 58].decode().strip())
        body = raw[p + 60:p + 60 + size]
        p += 60 + size + (size & 1)
        if not name.startswith("data.tar"):
            continue
        with tarfile.open(fileobj=io.BytesIO(body)) as t:
            for m in t.getmembers():
                if not m.name.startswith(PREFIX):
                    continue
                rel = m.name[len(PREFIX):]
                if not (rel.startswith("bin/node") or rel.startswith("lib/") and ".so" in rel):
                    continue
                dst = os.path.join(out, rel)
                os.makedirs(os.path.dirname(dst), exist_ok=True)
                if m.issym():
                    open(dst + ".symlink", "w").write(m.linkname)
                elif m.isfile():
                    open(dst, "wb").write(t.extractfile(m).read())
    print(n, d["Version"], "ok")
