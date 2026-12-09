// LIVE check of the Sarvam live-stream relay (supabase/functions/sarvam-rt). Skipped unless LIVE_CLOUD=1: it creates
// (and at the end deletes) a throwaway account, makes one short Sarvam voice and ~5 s of Sarvam listening (a few paise).
//   $env:LIVE_CLOUD="1"; $env:NODE_OPTIONS="--experimental-websocket"; npx vitest run src/lib/relay.live.test.ts
import "fake-indexeddb/auto";
import { webcrypto } from "node:crypto";
import { describe, expect, it } from "vitest";
import { accessToken, deleteAccount, getSession, pinAuth, pinProblem, sarvamViaCloud } from "./cloud";
import { relayBase } from "./realtime";

const live = process.env.LIVE_CLOUD === "1";
const digits = (n: number) => Array.from(webcrypto.getRandomValues(new Uint8Array(n)), (x) => String(x % 10)).join("");

function wavPcm(bytes: Uint8Array): { pcm: Int16Array; rate: number } {
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rate = dv.getUint32(24, true);
  let off = 12;
  while (off < bytes.length - 8) {
    const id = String.fromCharCode(...bytes.subarray(off, off + 4));
    const size = dv.getUint32(off + 4, true);
    if (id === "data") { off += 8; break; }
    off += 8 + size;
  }
  const n = Math.floor((bytes.length - off) / 2);
  return { pcm: new Int16Array(bytes.slice(off, off + n * 2).buffer), rate };
}
const b64 = (a: Int16Array) => Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64");

describe.skipIf(!live)("live Sarvam relay (creates and deletes one test account)", () => {
  it("refuses without a log-in, then streams speech and returns Kannada text quickly", { timeout: 120_000 }, async () => {
    const q = new URLSearchParams({ language_code: "kn-IN", model: "saaras:v4", sample_rate: "16000", encoding: "linear16", silence_duration_ms: "500" });
    const refused = await new Promise<boolean>((res) => {
      const ws = new WebSocket(`${relayBase()}?${q}`, ["mh-relay", "jwt.aaa.bbb.ccc"]);
      ws.onopen = () => { ws.close(); res(false); };
      ws.onerror = () => res(true);
      setTimeout(() => res(true), 8000);
    });
    expect(refused).toBe(true);
    console.log("  ✓ a fake log-in is refused");

    let pin = digits(6);
    while (pinProblem(pin)) pin = digits(6);
    const phone = "+9199999" + digits(5);
    const made = await pinAuth("signup", phone, pin);
    expect(made.ok, JSON.stringify(made)).toBe(true);
    try {
      // One sentence in Sarvam's Kannada voice, 16 kHz WAV, to stand in for her speaking.
      const tts = await sarvamViaCloud("text-to-speech", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: "ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಇವತ್ತು ಕಸ ಪಾತ್ರೆ ಆಯ್ತು", target_language_code: "kn-IN", language_code: "kn-IN", speech_sample_rate: 16000, output_audio_codec: "wav" }),
      });
      expect(tts.status).toBe(200);
      const { pcm, rate } = wavPcm(new Uint8Array(Buffer.from(((await tts.json()) as { audios: string[] }).audios[0], "base64")));
      expect(rate).toBe(16000);

      const token = await accessToken();
      const r = await new Promise<{ openMs: number; text: string; finalMs: number | null; events: string[]; protocol: string }>((res, rej) => {
        const events: string[] = [];
        const t0 = Date.now();
        let openMs = 0, tEnd = 0, protocol = "";
        const ws = new WebSocket(`${relayBase()}?${q}`, ["mh-relay", `jwt.${token}`]);
        const stop = setTimeout(() => { ws.close(); rej(new Error("no final text: " + events.join(", "))); }, 30_000);
        ws.onopen = async () => {
          openMs = Date.now() - t0;
          protocol = ws.protocol;
          for (let i = 0; i < pcm.length; i += 2048) {
            ws.send(JSON.stringify({ event: "audio_input", audio: b64(pcm.subarray(i, i + 2048)) }));
            await new Promise((z) => setTimeout(z, 128)); // real time: 2048 samples = 128 ms
          }
          tEnd = Date.now();
          for (let i = 0; i < 16 && ws.readyState === WebSocket.OPEN; i++) {
            ws.send(JSON.stringify({ event: "audio_input", audio: b64(new Int16Array(2048)) }));
            await new Promise((z) => setTimeout(z, 128));
          }
        };
        ws.onmessage = (m) => {
          const d = JSON.parse(String(m.data)) as { type?: string; event?: string; text?: string; data?: { text?: string } };
          const ty = d.type ?? d.event ?? "";
          events.push(tEnd ? `${ty}@+${Date.now() - tEnd}ms` : ty);
          if (ty === "transcript.final") {
            clearTimeout(stop);
            ws.close();
            res({ openMs, text: d.text ?? d.data?.text ?? "", finalMs: tEnd ? Date.now() - tEnd : null, events, protocol });
          }
        };
        ws.onclose = (e) => { if (!events.some((x) => x.startsWith("transcript.final"))) { clearTimeout(stop); rej(new Error(`closed ${e.code} ${e.reason}: ${events.join(", ")}`)); } };
      });
      console.log(`  ✓ relay opened in ${r.openMs} ms (protocol ${r.protocol})`);
      console.log(`  ✓ events: ${r.events.join(" · ")}`);
      console.log(`  ✓ text: "${r.text}" — ${r.finalMs} ms after the speech ended`);
      expect(r.protocol).toBe("mh-relay");
      expect(r.text).toMatch(/[ಀ-೿]/); // Kannada letters came back
    } finally {
      if (!getSession()) await pinAuth("login", phone, pin);
      const gone = await deleteAccount();
      console.log(gone ? "  ✓ test account deleted" : "  ✗ COULD NOT DELETE the test account");
      expect(gone).toBe(true);
    }
  });
});
