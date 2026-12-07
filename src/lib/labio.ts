// Test lab export / import: one ZIP with trials.json, trials.csv, households.json and the recordings.
// On the website the ZIP downloads; in the Android app it opens the share sheet (WhatsApp, Drive, Gmail,
// Files...). Import takes such a ZIP back (e.g. on a laptop), or plain recordings to test against
// (WhatsApp voice notes, phone recorder files), optionally zipped.
import { audioExt, blobBytes, bytesToB64, typeFromName, wavMs } from "./audio";
import { audioFileName, labDb, labHouseholds, setLabHouseholds, toCsv, type Trial } from "./lab";
import { unzip, zip, type ZipFile } from "./zip";
import type { Household, ScreenLang } from "./types";
import { Echo, isNative } from "../native/echo";
import { db } from "./db";

const enc = new TextEncoder();

const README = `Mera Hisaab - Test lab export

trials.csv       one row per voice turn (opens in Excel or Google Sheets)
trials.json      the same, with every detail (import it back in Test lab)
households.json  the household names the app knew (so "Sharma ji" can be matched again)
audio/           the recording of each turn, named by its id

Columns: heard = what the speech engine wrote; expected = what was really said (typed by a tester);
wer = word error rate (0 = perfect); heard_ok / understood_ok = the tester's rating; result = the
draft or answer the app made; outcome = saved / corrected / cancelled / pending / answered /
not-understood / no-speech; reruns = the same recording through other engines.

These recordings are people's voices. Keep them private and delete them when testing is done.
`;

/** The names the app knew while testing; else the diary's own households (never the demo's). */
async function exportHouseholds(): Promise<Household[]> {
  const snap = await labHouseholds();
  if (snap.length) return snap;
  return (await db.households.toArray().catch(() => [] as Household[])).filter((h) => !h.demo);
}

export async function buildExport(): Promise<{ name: string; bytes: Uint8Array; count: number }> {
  const trials = await labDb.trials.orderBy("at").toArray();
  const files: ZipFile[] = [];
  const rows: (Omit<Trial, "audio"> & { audioFile?: string })[] = [];
  for (const t of trials) {
    const { audio, ...rest } = t;
    let audioFile: string | undefined;
    if (audio && audio.size) {
      audioFile = audioFileName(t, audioExt(t.audioType ?? audio.type));
      files.push({ name: audioFile, data: await blobBytes(audio) });
    }
    rows.push({ ...rest, ...(audioFile ? { audioFile } : {}) });
  }
  const stamp = new Date().toISOString().slice(0, 16).replace(/[:T]/g, "-");
  files.unshift(
    { name: "README.txt", data: enc.encode(README) },
    { name: "trials.csv", data: enc.encode(toCsv(rows as (Trial & { audioFile?: string })[])) },
    { name: "trials.json", data: enc.encode(JSON.stringify({ app: "mera-hisaab-lab", version: 1, exported: new Date().toISOString(), trials: rows }, null, 1)) },
    { name: "households.json", data: enc.encode(JSON.stringify(await exportHouseholds(), null, 1)) },
  );
  return { name: `mera-hisaab-lab-${stamp}.zip`, bytes: zip(files), count: trials.length };
}

/** Website: download. Android app: write to the app's cache and open the share sheet. */
export async function deliver(name: string, bytes: Uint8Array, mime = "application/zip"): Promise<void> {
  if (isNative()) {
    const step = 384 * 1024; // keep each bridge call small
    for (let o = 0; o < bytes.length || o === 0; o += step) {
      await Echo.fileWrite({ name, data: bytesToB64(bytes.subarray(o, o + step)), append: o > 0 });
      if (!bytes.length) break;
    }
    await Echo.fileShare({ name, mime, title: "Mera Hisaab test lab" });
    return;
  }
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: mime }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
}

export interface ImportReport { added: number; skipped: number; recordings: number; problems: string[] }

const AUDIO_NAME = /\.(wav|ogg|opus|m4a|mp4|aac|mp3|webm|amr)$/i;

/** "sharma ji jhaadu ho gaya.m4a" -> the expected words. Phone / WhatsApp default names give nothing. */
export function expectedFromName(name: string): string {
  const base = name.split("/").pop()!.replace(AUDIO_NAME, "");
  if (/^(ptt|aud|rec|recording|voice|audio|vn|record)[-_ ]?\d|^\d{6,}|wa\d{3,}/i.test(base)) return "";
  return base.replace(/[_]+/g, " ").replace(/\s+/g, " ").trim();
}

let seq = 0;

/** Adds recordings or a Test lab ZIP. Trials already present (same id) are skipped. */
export async function importFiles(files: File[], lang: ScreenLang): Promise<ImportReport> {
  const report: ImportReport = { added: 0, skipped: 0, recordings: 0, problems: [] };
  const loose: { name: string; data: Uint8Array }[] = [];
  for (const f of files) {
    if (/\.zip$/i.test(f.name)) {
      let entries: ZipFile[];
      try {
        entries = await unzip(new Uint8Array(await f.arrayBuffer()));
      } catch (e) {
        report.problems.push(`${f.name}: ${(e as Error).message}`);
        continue;
      }
      const manifest = entries.find((e) => e.name.endsWith("trials.json"));
      if (manifest) await importLab(entries, manifest, report);
      else loose.push(...entries.filter((e) => AUDIO_NAME.test(e.name)));
    } else if (AUDIO_NAME.test(f.name) || f.type.startsWith("audio/")) {
      loose.push({ name: f.name, data: new Uint8Array(await f.arrayBuffer()) });
    } else report.problems.push(`${f.name}: not a recording or a Test lab ZIP`);
  }
  for (const e of loose) {
    const type = typeFromName(e.name) || "audio/webm";
    const t: Trial = {
      id: `i${Date.now().toString(36)}${(++seq).toString(36)}`, at: new Date().toISOString(), source: "import", engine: "import", lang,
      awaiting: "command", heard: "", replies: [], audio: new Blob([e.data as BlobPart], { type }), audioType: type, audioMs: wavMs(e.data),
      expected: expectedFromName(e.name), note: e.name.split("/").pop(),
    };
    await labDb.trials.put(t);
    report.added++;
    report.recordings++;
  }
  return report;
}

async function importLab(entries: ZipFile[], manifest: ZipFile, report: ImportReport) {
  const prefix = manifest.name.slice(0, manifest.name.length - "trials.json".length);
  let parsed: { trials?: (Omit<Trial, "audio"> & { audioFile?: string })[] };
  try {
    parsed = JSON.parse(new TextDecoder().decode(manifest.data));
  } catch {
    report.problems.push("trials.json could not be read");
    return;
  }
  const hh = entries.find((e) => e.name === `${prefix}households.json`);
  if (hh) {
    try {
      const list = JSON.parse(new TextDecoder().decode(hh.data)) as Household[];
      if (Array.isArray(list) && list.length) {
        const mine = await labHouseholds();
        const ids = new Set(mine.map((h) => h.id));
        await setLabHouseholds([...mine, ...list.filter((h) => !ids.has(h.id))]);
      }
    } catch { /* names are a convenience */ }
  }
  const byName = new Map(entries.map((e) => [e.name, e.data]));
  for (const row of parsed.trials ?? []) {
    if (!row?.id) continue;
    if (await labDb.trials.get(row.id)) { report.skipped++; continue; }
    const { audioFile, ...t } = row;
    const data = audioFile ? byName.get(prefix + audioFile) : undefined;
    const type = t.audioType || (audioFile ? typeFromName(audioFile) : "") || "audio/webm";
    await labDb.trials.put({ ...t, replies: t.replies ?? [], ...(data ? { audio: new Blob([data as BlobPart], { type }), audioType: type } : { audio: null }) });
    report.added++;
    if (data) report.recordings++;
  }
}
