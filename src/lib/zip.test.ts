import { describe, expect, it } from "vitest";
import { deflateRawSync } from "node:zlib";
import { crc32, unzip, zip } from "./zip";

const enc = new TextEncoder();
const dec = new TextDecoder();

describe("zip", () => {
  it("crc32 matches the standard check value", () => {
    expect(crc32(enc.encode("123456789"))).toBe(0xcbf43926);
  });

  it("round-trips files, including Devanagari names and binary data", async () => {
    const bin = new Uint8Array(5000).map((_, i) => (i * 37) & 0xff);
    const bytes = zip([
      { name: "trials.json", data: enc.encode('{"a":1}') },
      { name: "audio/शर्मा जी.wav", data: bin },
      { name: "empty.txt", data: new Uint8Array(0) },
    ]);
    const out = await unzip(bytes);
    expect(out.map((f) => f.name)).toEqual(["trials.json", "audio/शर्मा जी.wav", "empty.txt"]);
    expect(dec.decode(out[0].data)).toBe('{"a":1}');
    expect([...out[1].data]).toEqual([...bin]);
    expect(out[2].data.length).toBe(0);
  });

  it("opens a deflate-compressed ZIP (as made by a computer or phone)", async () => {
    const raw = enc.encode("jhaadu bartan ".repeat(50));
    const comp = new Uint8Array(deflateRawSync(raw));
    const name = enc.encode("note.txt");
    const local = new Uint8Array(30 + name.length);
    const lv = new DataView(local.buffer);
    lv.setUint32(0, 0x04034b50, true); lv.setUint16(8, 8, true); lv.setUint32(14, crc32(raw), true);
    lv.setUint32(18, comp.length, true); lv.setUint32(22, raw.length, true); lv.setUint16(26, name.length, true);
    local.set(name, 30);
    const central = new Uint8Array(46 + name.length);
    const cv = new DataView(central.buffer);
    cv.setUint32(0, 0x02014b50, true); cv.setUint16(10, 8, true); cv.setUint32(16, crc32(raw), true);
    cv.setUint32(20, comp.length, true); cv.setUint32(24, raw.length, true); cv.setUint16(28, name.length, true); cv.setUint32(42, 0, true);
    central.set(name, 46);
    const end = new Uint8Array(22);
    const ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true); ev.setUint16(8, 1, true); ev.setUint16(10, 1, true);
    ev.setUint32(12, central.length, true); ev.setUint32(16, local.length + comp.length, true);
    const file = new Uint8Array([...local, ...comp, ...central, ...end]);
    const out = await unzip(file);
    expect(dec.decode(out[0].data)).toBe(dec.decode(raw));
  });

  it("rejects something that is not a ZIP", async () => {
    await expect(unzip(enc.encode("hello"))).rejects.toThrow(/Not a ZIP/);
  });
});
