// Mithi Tiny's browser engine (onnxruntime-web, WebAssembly) timed outside the browser, so the same code runs on the PC
// and on the phone. Text was prepared on the PC (data/mithi_pieces.json); this times only the neural part.
// usage: node mithi_bench.mjs <dir with engine.mjs, vendor/, model/, pieces.json> <threads> [voice] [langs]
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { pathToFileURL } from "node:url";

const [dir, threads = "1", voice = "charvi", langsArg = "hi,mr,kn,ta,te"] = process.argv.slice(2);
const langs = langsArg.split(",");
const ort = await import(pathToFileURL(`${dir}/vendor/ort.wasm.min.mjs`).href);
ort.env.wasm.numThreads = Number(threads);
ort.env.wasm.wasmPaths = pathToFileURL(`${dir}/vendor/`).href;
const { MithiEngine } = await import(pathToFileURL(`${dir}/engine.mjs`).href);

const m = (f) => readFileSync(`${dir}/model/${f}`);
const ab = (b) => b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength);
const files = {
  "mithi.json": JSON.parse(m("mithi.json")), "voices.json": JSON.parse(m("voices.json")), "depth.json": JSON.parse(m("depth.json")),
  "depth.bin": ab(m("depth.bin")),
};
import { existsSync } from "node:fs";
for (const n of ["word_encoder", "bert", "reader", "writer_mem", "writer_kv", "decoder"]) if (existsSync(`${dir}/model/${n}.onnx`)) files[`${n}.onnx`] = new Uint8Array(m(`${n}.onnx`));
let t = performance.now();
const eng = new MithiEngine(ort, files);
await eng.init();
const loadMs = performance.now() - t;
console.log(`load ${(loadMs / 1000).toFixed(2)} s, threads ${threads}`);

const P = JSON.parse(readFileSync(`${dir}/pieces.json`, "utf8"));
const rows = [];
mkdirSync(`${dir}/wav`, { recursive: true });
for (const [key, v] of Object.entries(P)) {
  if (!langs.includes(v.lang)) continue;
  let ms = 0, samples = 0, firstMs = null;
  const parts = [];
  for (const p of v.pieces) {
    t = performance.now();
    const r = await eng.synthPiece(p, v.lang, voice, {});
    const d = performance.now() - t;
    if (firstMs === null) firstMs = d;
    ms += d; samples += r.audio.length; parts.push(r.audio);
  }
  const audioS = samples / 24000;
  rows.push({ key, ms, firstMs, audioS });
  console.log(`${key} ${(ms / 1000).toFixed(2)} s for ${audioS.toFixed(2)} s (RTF ${(ms / 1000 / audioS).toFixed(2)})`);
  // 16-bit WAV so the phone's output can be checked by ear
  const pcm = new Int16Array(samples); let o = 0;
  for (const a of parts) for (let i = 0; i < a.length; i++) pcm[o++] = Math.max(-1, Math.min(1, a[i])) * 32767;
  const h = Buffer.alloc(44);
  h.write("RIFF", 0); h.writeUInt32LE(36 + pcm.byteLength, 4); h.write("WAVEfmt ", 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20);
  h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write("data", 36); h.writeUInt32LE(pcm.byteLength, 40);
  writeFileSync(`${dir}/wav/${key}.wav`, Buffer.concat([h, Buffer.from(pcm.buffer)]));
}
const tot = rows.reduce((a, r) => a + r.ms, 0) / 1000, aud = rows.reduce((a, r) => a + r.audioS, 0);
console.log(`TOTAL ${tot.toFixed(1)} s to make ${aud.toFixed(1)} s, RTF ${(tot / aud).toFixed(3)}, load ${(loadMs / 1000).toFixed(2)} s`);
writeFileSync(`${dir}/timing-${threads}.json`, JSON.stringify({ threads: Number(threads), loadMs, rows }, null, 1));
