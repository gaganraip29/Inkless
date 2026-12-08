# Extract one file from a .deb (ar archive with data.tar.*) after checking its SHA-256.
# usage: deb_extract.py <deb> <sha256> <member-suffix> <out>
import hashlib, io, sys, tarfile

deb, sha, want, out = sys.argv[1:5]
raw = open(deb, "rb").read()
assert hashlib.sha256(raw).hexdigest() == sha, "checksum mismatch"
assert raw[:8] == b"!<arch>\n"
p = 8
while p < len(raw):
    name = raw[p:p + 16].decode().strip().rstrip("/")
    size = int(raw[p + 48:p + 58].decode().strip())
    body = raw[p + 60:p + 60 + size]
    p += 60 + size + (size & 1)
    if name.startswith("data.tar"):
        with tarfile.open(fileobj=io.BytesIO(body)) as t:
            for m in t.getmembers():
                if m.name.endswith(want) and m.isfile():
                    open(out, "wb").write(t.extractfile(m).read())
                    print("extracted", m.name, m.size)
                    sys.exit(0)
raise SystemExit("not found")
