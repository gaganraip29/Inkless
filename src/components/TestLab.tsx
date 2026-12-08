// Test lab (admin): for the team testing Mera Hisaab. Turn on test mode, use the app normally (or read a
// script aloud), then come here to hear each recording, see what was heard and what the app made of it,
// mark it right or wrong, type what was really said, re-run other engines on the same recording, and
// export everything as a ZIP. Opened from Settings -> Advanced -> Test lab, or at #/lab.
import { useEffect, useMemo, useRef, useState } from "react";
import { LANG_NAME_EN, SPOKEN_LANGS } from "../lib/langs";
import { useLiveQuery } from "dexie-react-hooks";
import {
  addRerun, getLab, getScript, labDb, labHouseholds, onLabChange, setLab, setScript, stats, understanding, updateTrial, wer,
  type LabSettings, type Trial,
} from "../lib/lab";
import { buildExport, deliver, importFiles } from "../lib/labio";
import { bytesToB64, toWav16k } from "../lib/audio";
import { getKeys, sarvamKeyterms, sarvamTranscribe } from "../lib/upgrades";
import { getQuality, setQuality, type Quality } from "../lib/quality";
import { RECOGNITION_LANG } from "../lib/speech";
import { Echo, isNative, type NativeInfo } from "../native/echo";
import { db } from "../lib/db";
import { TEST_SET } from "../lib/testset";
import type { Household, ScreenLang } from "../lib/types";

type Filter = "all" | "unrated" | "wrong" | "audio" | "problems";
type RerunEngine = "sarvam" | "android" | "android-on-device";
const ENGINE_LABEL: Record<string, string> = {
  browser: "Browser (Chrome)", android: "Android recognizer", "android-on-device": "Android on-device", sarvam: "Sarvam", "sarvam-rt": "Sarvam realtime",
  "pod-sarvam": "Pod → Sarvam", "pod-android": "Pod → Android", "pod-android-on-device": "Pod → Android on-device", "pod-none": "Pod",
  typed: "Typed", import: "Imported", mic: "Mic",
};
const label = (e: string) => ENGINE_LABEL[e] ?? (e.startsWith("rerun: ") ? `Re-run · ${ENGINE_LABEL[e.slice(7)] ?? e.slice(7)}` : e);
const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 100)}%` : "–");
const secs = (ms?: number | null) => (ms == null ? "" : `${(ms / 1000).toFixed(1)} s`);

const EN_SCRIPT = [
  "Sharma ji, sweeping and dishes done",
  "Got five hundred advance from Verma ji",
  "Gupta ji, took leave today",
  "How much is due from Sharma ji?",
  "Mehta ji, extra cooking, two hundred rupees",
];

/** Five sentences to read aloud in Kannada, Tamil and Telugu (same jobs as the English script). */
const SOUTH_SCRIPT: Record<"kn" | "ta" | "te", string[]> = {
  kn: ["ಶರ್ಮಾ ಮನೆಯಲ್ಲಿ ಕಸ ಪಾತ್ರೆ ಆಯ್ತು", "ವರ್ಮಾ ಅವರು ಐನೂರು ರೂಪಾಯಿ ಅಡ್ವಾನ್ಸ್ ಕೊಟ್ಟರು", "ಗುಪ್ತಾ ಮನೆ, ಇವತ್ತು ರಜೆ", "ಶರ್ಮಾ ಅವರ ಲೆಕ್ಕ ಎಷ್ಟು?", "ಮೆಹ್ತಾ ಮನೆಯಲ್ಲಿ ಹೆಚ್ಚುವರಿ ಅಡುಗೆ, ಇನ್ನೂರು ರೂಪಾಯಿ"],
  ta: ["சர்மா வீட்டில் பெருக்கல் பாத்திரம் முடிந்தது", "வர்மா ஐநூறு ரூபாய் அட்வான்ஸ் கொடுத்தாங்க", "குப்தா வீடு, இன்று லீவு", "சர்மா கணக்கு எவ்வளவு?", "மேத்தா வீட்டில் கூடுதல் சமையல், இருநூறு ரூபாய்"],
  te: ["శర్మ ఇంట్లో ఊడ్చడం, గిన్నెలు అయ్యాయి", "వర్మ గారు ఐదు వందలు అడ్వాన్స్ ఇచ్చారు", "గుప్తా ఇల్లు, ఈరోజు సెలవు", "శర్మ గారి లెక్క ఎంత?", "మెహతా ఇంట్లో అదనపు వంట, రెండు వందలు"],
};

function defaultScript(lang: ScreenLang): string[] {
  if (lang === "en") return EN_SCRIPT;
  if (lang === "kn" || lang === "ta" || lang === "te") return SOUTH_SCRIPT[lang];
  return TEST_SET.filter((t) => (lang === "mr" ? t.lang === "mr" : t.lang !== "mr")).map((t) => t.say);
}

export function TestLab() {
  const [lab, setLabState] = useState<LabSettings>(getLab());
  const [quality, setQualityState] = useState<Quality>(getQuality());
  const [script, setScriptState] = useState(getScript());
  useEffect(() => onLabChange(() => { setLabState(getLab()); setScriptState(getScript()); }), []);
  const trials = useLiveQuery(() => labDb.trials.orderBy("at").reverse().toArray(), [], [] as Trial[]);
  const [labHh, setLabHh] = useState<Household[]>([]);
  const diaryHh = useLiveQuery(() => db.households.toArray(), [], [] as Household[]);
  useEffect(() => { void labHouseholds().then(setLabHh); }, [trials.length]);
  const households = labHh.length ? labHh : diaryHh.filter((h) => !h.demo);
  const [info, setInfo] = useState<NativeInfo | null>(null);
  const [hasSarvam, setHasSarvam] = useState(false);
  useEffect(() => {
    if (isNative()) void Echo.getInfo().then(setInfo).catch(() => undefined);
    void getKeys().then((k) => setHasSarvam(!!k.sarvam));
  }, []);

  const [filter, setFilter] = useState<Filter>("all");
  const [search, setSearch] = useState("");
  const [shown, setShown] = useState(25);
  const [busy, setBusy] = useState("");
  const [msg, setMsg] = useState("");
  const [importLang, setImportLang] = useState<ScreenLang>("hi");
  const [runEngine, setRunEngine] = useState<RerunEngine>(isNative() ? "android" : "sarvam");
  const [scriptText, setScriptText] = useState(() => (script.lines.length ? script.lines : defaultScript("hi")).join("\n"));
  const stopRef = useRef(false);

  const s = stats(trials);
  const list = useMemo(() => {
    const q = search.trim().toLowerCase();
    return trials.filter((t) => {
      if (filter === "unrated" && (t.heardOk != null || t.understoodOk != null)) return false;
      if (filter === "wrong" && t.heardOk !== false && t.understoodOk !== false) return false;
      if (filter === "audio" && !t.audio) return false;
      if (filter === "problems" && !["error", "no-speech", "not-understood", "cancelled", "corrected"].includes(t.outcome ?? "")) return false;
      if (q && ![t.heard, t.expected, t.result?.summary, t.note, ...t.replies.map((r) => r.text)].some((x) => x?.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [trials, filter, search]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 4000); };

  const rerun = async (t: Trial, engine: RerunEngine) => {
    if (!t.audio) return;
    const t0 = Date.now();
    let text = "";
    let error: string | undefined;
    try {
      let wav: Uint8Array | null = null;
      try { wav = await toWav16k(t.audio); } catch { wav = null; }
      if (engine === "sarvam") {
        const k = await getKeys();
        if (!k.sarvam) throw new Error("no Sarvam key (Settings → Advanced)");
        const body = wav ? new Blob([wav as BlobPart], { type: "audio/wav" }) : t.audio;
        text = await sarvamTranscribe(body, t.lang, k, sarvamKeyterms(households));
      } else {
        if (!isNative()) throw new Error("only in the Android app");
        if (!wav) throw new Error("this recording could not be decoded");
        const r = await Echo.transcribeAudio({ audio: bytesToB64(wav), lang: RECOGNITION_LANG[t.lang], engine });
        text = r.text;
        error = r.error ?? undefined;
      }
    } catch (e) {
      error = (e as Error).message || String(e);
    }
    await addRerun(t.id, { engine, text, ...(error ? { error } : {}), ms: Date.now() - t0, at: new Date().toISOString() });
  };

  const runAll = async () => {
    const todo = list.filter((t) => t.audio && !(t.reruns ?? []).some((r) => r.engine === runEngine));
    if (!todo.length) { flash("Nothing to run: every recording in this list already has that engine's result."); return; }
    stopRef.current = false;
    let i = 0;
    for (const t of todo) {
      if (stopRef.current) break;
      setBusy(`Running ${label(runEngine)}: ${++i} of ${todo.length}…`);
      await rerun(t, runEngine);
    }
    setBusy("");
    flash(`Done: ${i} recording${i === 1 ? "" : "s"} through ${label(runEngine)}.`);
  };

  const doExport = async () => {
    setBusy("Building the ZIP…");
    try {
      const { name, bytes, count } = await buildExport();
      await deliver(name, bytes);
      flash(`Exported ${count} turn${count === 1 ? "" : "s"} (${(bytes.length / 1048576).toFixed(1)} MB).`);
    } catch (e) {
      flash(`Export failed: ${(e as Error).message}`);
    } finally {
      setBusy("");
    }
  };

  const doImport = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy("Importing…");
    try {
      const r = await importFiles([...files], importLang);
      setLabHh(await labHouseholds());
      flash(`Added ${r.added} (${r.recordings} with a recording)${r.skipped ? `, ${r.skipped} already here` : ""}.${r.problems.length ? ` Problems: ${r.problems.join("; ")}` : ""}`);
    } finally {
      setBusy("");
    }
  };

  const clearAll = async () => {
    if (!confirm(`Delete all ${trials.length} test turns and their recordings from this phone? This cannot be undone. Export first if you need them.`)) return;
    await labDb.trials.clear();
    flash("Deleted.");
  };

  const upd = (patch: Partial<LabSettings>) => setLabState(setLab(patch));
  const nonDefault = lab.stt !== "auto" || lab.llm !== "auto" || lab.silenceMs !== 2000;

  return (
    <div className="lab">
      <style>{CSS}</style>
      <header className="lab-top">
        <a href="#/settings" className="lab-back">← App</a>
        <h1>Test lab</h1>
        <span className={`lab-rec ${lab.enabled ? "on" : ""}`}>{lab.enabled ? "● Recording tests" : "Test mode off"}</span>
      </header>
      {msg && <div className="lab-toast" role="status">{msg}</div>}
      {busy && <div className="lab-toast busy" role="status">{busy} {busy.startsWith("Running") && <button onClick={() => { stopRef.current = true; }}>Stop</button>}</div>}

      <section className="lab-card">
        <div className="lab-row between">
          <div>
            <h2>Test mode</h2>
            <p className="lab-muted">While on, every voice turn is logged on this phone: the recording, what was heard, what the app understood and said, and whether it was saved. A red bar shows on the app screen.</p>
          </div>
          <button className={`lab-switch ${lab.enabled ? "on" : ""}`} aria-pressed={lab.enabled} onClick={() => {
            if (!lab.enabled && !confirm("Turn on test recording? Voice recordings will be kept on this phone until you delete them. Ask the person speaking for permission first.")) return;
            upd({ enabled: !lab.enabled });
          }} data-testid="lab-toggle">{lab.enabled ? "On" : "Off"}</button>
        </div>
        <div className="lab-grid">
          <label><input type="checkbox" checked={lab.keepAudio} onChange={(e) => upd({ keepAudio: e.target.checked })} /> Keep recordings</label>
          <label><input type="checkbox" checked={lab.strip} onChange={(e) => upd({ strip: e.target.checked })} /> Show what was heard on the app screen</label>
          {isNative() && (
            <label><input type="checkbox" checked={lab.phoneMicAudio} onChange={(e) => upd({ phoneMicAudio: e.target.checked })} /> Record the phone mic too (Android 13+){info && info.sdk < 33 ? " — not on this phone" : ""}</label>
          )}
        </div>
        <h3>While testing</h3>
        <div className="lab-grid">
          <label>Cloud mode (Settings has the same switch; applies always, not only in test mode)
            <select value={quality} onChange={(e) => { setQuality(e.target.value as Quality); setQualityState(e.target.value as Quality); }} data-testid="lab-quality">
              <option value="best">⚡ Best — realtime speech, Sarvam voice, double-checks unclear sentences (~₹0.10 an entry)</option>
              <option value="lowcost">💰 Low cost — one upload after she stops, phone voice (~₹0.05 an entry)</option>
            </select>
          </label>
          <label>Speech to text
            <select value={lab.stt} onChange={(e) => upd({ stt: e.target.value as LabSettings["stt"] })}>
              <option value="auto">Automatic ({hasSarvam ? "Sarvam, key saved" : "phone, no Sarvam key"})</option>
              <option value="phone">Phone only (ignore the Sarvam key)</option>
              <option value="sarvam" disabled={!hasSarvam}>Sarvam{hasSarvam ? "" : " (add a key in Settings)"}</option>
            </select>
          </label>
          <label>Understanding
            <select value={lab.llm} onChange={(e) => upd({ llm: e.target.value as LabSettings["llm"] })}>
              <option value="auto">Rules, then Sarvam (or Claude) if a key is saved</option>
              <option value="off">Rules only (no AI model)</option>
            </select>
          </label>
          <label>Pause that ends a sentence
            <select value={lab.silenceMs} onChange={(e) => upd({ silenceMs: Number(e.target.value) })}>
              {[1200, 1500, 2000, 2500, 3000, 4000].map((v) => <option key={v} value={v}>{(v / 1000).toFixed(1)} s{v === 2000 ? " (normal)" : ""}</option>)}
            </select>
          </label>
        </div>
        {nonDefault && <p className="lab-warn">These choices apply only while test mode is on. Turn test mode off and the app is back to normal.</p>}
        {!isNative() && /Android/i.test(navigator.userAgent) && (
          <p className="lab-warn">Phone browser: Chrome cannot record while its speech recognizer listens, so turns here have no recording unless a Sarvam key is used. The Android app records everything.</p>
        )}
      </section>

      <section className="lab-card">
        <div className="lab-row between">
          <div>
            <h2>Reading script</h2>
            <p className="lab-muted">One sentence per line. Turn it on, go to the app and say each sentence. Each new sentence is saved with its line as “what was really said”, so accuracy is measured without typing.</p>
          </div>
          <button className={`lab-switch ${script.on ? "on" : ""}`} aria-pressed={script.on} onClick={() => {
            const lines = scriptText.split("\n").map((l) => l.trim()).filter(Boolean);
            setScriptState(setScript(script.on ? { on: false } : { on: lines.length > 0, lines, i: 0 }));
          }}>{script.on ? "On" : "Off"}</button>
        </div>
        {script.on && script.i < script.lines.length && <p className="lab-next">Say next ({script.i + 1} of {script.lines.length}): <b>{script.lines[script.i]}</b></p>}
        <textarea rows={5} value={scriptText} onChange={(e) => setScriptText(e.target.value)} aria-label="Script lines" />
        <div className="lab-row wrap">
          <span className="lab-muted">Load sample:</span>
          {([...SPOKEN_LANGS, "en"] as ScreenLang[]).map((l) => <button key={l} className="lab-btn" onClick={() => setScriptText(defaultScript(l).join("\n"))}>{l === "hi" ? "Hindi / Hinglish" : LANG_NAME_EN[l]}</button>)}
        </div>
      </section>

      <section className="lab-card">
        <h2>Accuracy</h2>
        <p className="lab-muted">{s.all.trials} turns · heard right {pct(s.all.heardRight, s.all.heardRated)} of {s.all.heardRated} rated · understood right {pct(s.all.understoodRight, s.all.understoodRated)} of {s.all.understoodRated} rated · word error {s.all.werAvg == null ? "–" : `${Math.round(s.all.werAvg * 100)}%`} ({s.all.werN} with the real words)</p>
        <div className="lab-scroll">
          <table className="lab-table">
            <thead><tr><th>Engine</th><th>Turns</th><th>Heard right</th><th>Understood right</th><th>Word error</th><th>Avg time</th></tr></thead>
            <tbody>
              {s.byEngine.map((e) => (
                <tr key={e.engine}>
                  <td>{label(e.engine)}</td><td>{e.trials}</td>
                  <td>{e.heardRated ? `${pct(e.heardRight, e.heardRated)} (${e.heardRated})` : "–"}</td>
                  <td>{e.understoodRated ? `${pct(e.understoodRight, e.understoodRated)} (${e.understoodRated})` : "–"}</td>
                  <td>{e.werAvg == null ? "–" : `${Math.round(e.werAvg * 100)}% (${e.werN})`}</td>
                  <td>{secs(e.msAvg)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="lab-muted small">Word error: how many words differ from what was really said (0% is perfect). Numbers written as digits vs words (“500” / “paanch sau”) count as different words, so also look at whether the meaning matched.</p>
      </section>

      <section className="lab-card">
        <h2>Tools</h2>
        <div className="lab-row wrap">
          <button className="lab-btn primary" onClick={() => void doExport()} disabled={!!busy || !trials.length} data-testid="lab-export">Export ZIP{isNative() ? " / share" : ""}</button>
          <label className="lab-btn">Import recordings or ZIP
            <input type="file" multiple accept=".zip,audio/*,.ogg,.opus,.m4a,.wav,.mp3,.webm,.amr" hidden onChange={(e) => { void doImport(e.target.files); e.target.value = ""; }} />
          </label>
          <label className="lab-inline">language of imports
            <select value={importLang} onChange={(e) => setImportLang(e.target.value as ScreenLang)}>
              {[...SPOKEN_LANGS, "en" as const].map((l) => <option key={l} value={l}>{LANG_NAME_EN[l]}</option>)}
            </select>
          </label>
        </div>
        <div className="lab-row wrap">
          <label className="lab-inline">Run every recording below through
            <select value={runEngine} onChange={(e) => setRunEngine(e.target.value as RerunEngine)}>
              <option value="sarvam">Sarvam</option>
              {isNative() && <option value="android">Android recognizer</option>}
              {isNative() && <option value="android-on-device">Android on-device (offline)</option>}
            </select>
          </label>
          <button className="lab-btn" onClick={() => void runAll()} disabled={!!busy}>Run</button>
          <button className="lab-btn danger" onClick={() => void clearAll()} disabled={!!busy || !trials.length}>Delete all</button>
        </div>
        <p className="lab-muted small">Import WhatsApp voice notes or phone recordings to test against. Name a file with the words said (for example <i>Sharma ji jhaadu ho gaya.m4a</i>) and they become the real words automatically.</p>
      </section>

      <section className="lab-card">
        <div className="lab-row wrap">
          {(["all", "unrated", "wrong", "problems", "audio"] as Filter[]).map((f) => (
            <button key={f} className={`lab-chip ${filter === f ? "on" : ""}`} onClick={() => { setFilter(f); setShown(25); }}>
              {{ all: "All", unrated: "Not rated", wrong: "Marked wrong", problems: "Problems", audio: "With recording" }[f]}
            </button>
          ))}
          <input className="lab-search" placeholder="Search words…" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
        <p className="lab-muted">{list.length} turn{list.length === 1 ? "" : "s"}</p>
      </section>

      {list.slice(0, shown).map((t) => <TrialCard key={t.id} t={t} households={households} rerun={rerun} busy={!!busy} />)}
      {list.length > shown && <button className="lab-btn wide" onClick={() => setShown(shown + 25)}>Show more</button>}
      {!trials.length && <p className="lab-empty">No test turns yet. Turn on test mode, go back to the app and speak.</p>}
    </div>
  );
}

function TrialCard({ t, households, rerun, busy }: { t: Trial; households: Household[]; rerun: (t: Trial, e: RerunEngine) => Promise<void>; busy: boolean }) {
  const [url, setUrl] = useState<string | null>(null);
  const [expected, setExpected] = useState(t.expected ?? "");
  const [note, setNote] = useState(t.note ?? "");
  const [running, setRunning] = useState("");
  const [open, setOpen] = useState(false);
  useEffect(() => { setExpected(t.expected ?? ""); }, [t.expected]);
  useEffect(() => {
    if (!t.audio) return;
    const u = URL.createObjectURL(t.audio);
    setUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [t.audio]);

  const heardMeaning = useMemo(() => (t.heard ? understanding(t.heard, households).line : ""), [t.heard, households]);
  const realMeaning = useMemo(() => (t.expected?.trim() ? understanding(t.expected, households).line : ""), [t.expected, households]);
  const imported = t.source === "import" && !t.heard; // a clip to test against: only re-runs have words
  const w = t.expected?.trim() && t.source !== "typed" && !imported ? wer(t.expected, t.heard) : null;
  const go = async (e: RerunEngine) => { setRunning(e); await rerun(t, e); setRunning(""); };
  const time = new Date(t.at);

  return (
    <article className={`lab-trial ${t.heardOk === false || t.understoodOk === false ? "bad" : t.heardOk || t.understoodOk ? "good" : ""}`}>
      <div className="lab-row between">
        <span className="lab-meta">{time.toLocaleDateString()} {time.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })} · {label(t.engine)} · {t.lang.toUpperCase()}{t.awaiting !== "command" ? ` · answering “${t.awaiting}”` : ""}</span>
        <span className={`lab-out out-${t.outcome ?? "pending"}`}>{t.outcome ?? (t.source === "import" ? "imported" : "…")}</span>
      </div>
      {url ? <audio controls preload="none" src={url} /> : t.source !== "typed" && <p className="lab-muted small">No recording</p>}
      <p className="lab-heard">{t.heard ? `“${t.heard}”` : <i>{t.error ? `Speech error: ${t.error}` : imported ? "Imported recording: use “Try again with” below" : "Nothing heard"}</i>}</p>
      {t.result && <p className="lab-line"><b>On screen:</b> {t.result.summary}</p>}
      {t.replies.length > 0 && <p className="lab-line"><b>App said:</b> {t.replies.map((r) => r.text).join(" ▸ ")}</p>}
      {heardMeaning && t.awaiting === "command" && <p className="lab-line lab-muted"><b>Rule parser:</b> {heardMeaning}</p>}
      {imported && realMeaning && <p className="lab-line lab-muted"><b>Should mean:</b> {realMeaning}</p>}

      {!imported && <div className="lab-rate">
        <span>Heard right?</span>
        <button className={t.heardOk === true ? "yes on" : "yes"} onClick={() => void updateTrial(t.id, { heardOk: t.heardOk === true ? undefined : true })}>✓</button>
        <button className={t.heardOk === false ? "no on" : "no"} onClick={() => void updateTrial(t.id, { heardOk: t.heardOk === false ? undefined : false })}>✗</button>
        <span>Understood right?</span>
        <button className={t.understoodOk === true ? "yes on" : "yes"} onClick={() => void updateTrial(t.id, { understoodOk: t.understoodOk === true ? undefined : true })}>✓</button>
        <button className={t.understoodOk === false ? "no on" : "no"} onClick={() => void updateTrial(t.id, { understoodOk: t.understoodOk === false ? undefined : false })}>✗</button>
      </div>}

      {t.source !== "typed" && (
        <label className="lab-field">What was really said
          <div className="lab-row">
            <input value={expected} placeholder={t.heard || "type the words"} onChange={(e) => setExpected(e.target.value)}
              onBlur={() => { if (expected !== (t.expected ?? "")) void updateTrial(t.id, { expected: expected.trim() || undefined }); }} />
            {!expected && t.heard && <button className="lab-btn" onClick={() => setExpected(t.heard)}>Copy heard</button>}
          </div>
        </label>
      )}
      {w != null && (
        <p className="lab-line">Word error <b>{Math.round(w * 100)}%</b>
          {realMeaning && <> · meaning {realMeaning === heardMeaning ? <b className="ok">same ✓</b> : <b className="bad">different ✗</b>} <span className="lab-muted">({realMeaning})</span></>}
        </p>
      )}

      {t.audio && (
        <div className="lab-row wrap">
          <span className="lab-muted small">Try again with:</span>
          <button className="lab-btn" disabled={busy || !!running} onClick={() => void go("sarvam")}>{running === "sarvam" ? "…" : "Sarvam"}</button>
          {isNative() && <button className="lab-btn" disabled={busy || !!running} onClick={() => void go("android")}>{running === "android" ? "…" : "Android"}</button>}
          {isNative() && <button className="lab-btn" disabled={busy || !!running} onClick={() => void go("android-on-device")}>{running === "android-on-device" ? "…" : "On-device"}</button>}
        </div>
      )}
      {(t.reruns ?? []).map((r) => {
        const rw = t.expected?.trim() && !r.error ? wer(t.expected, r.text) : null;
        const meaning = r.text ? understanding(r.text, households).line : "";
        return (
          <p key={r.engine} className="lab-rerun">
            <b>{label(r.engine)}</b> ({secs(r.ms)}): {r.error ? <i>error: {r.error}</i> : `“${r.text}”`}
            {rw != null && <> · word error {Math.round(rw * 100)}%</>}
            {meaning && realMeaning && <> · meaning {meaning === realMeaning ? <b className="ok">same ✓</b> : <b className="bad">different ✗</b>}</>}
          </p>
        );
      })}

      <button className="lab-more" onClick={() => setOpen(!open)}>{open ? "Less" : "More"}</button>
      {open && (
        <div className="lab-details">
          <label className="lab-field">Note
            <input value={note} onChange={(e) => setNote(e.target.value)} onBlur={() => { if (note !== (t.note ?? "")) void updateTrial(t.id, { note: note.trim() || undefined }); }} placeholder="noise, accent, what went wrong…" />
          </label>
          <p className="lab-muted small">
            id {t.id} · source {t.source}{t.listenMs != null ? ` · listening ${secs(t.listenMs)}` : ""}{t.sttMs != null ? ` · speech-to-text ${secs(t.sttMs)}` : ""}{t.handleMs != null ? ` · reply ${secs(t.handleMs)}` : ""}{t.audio ? ` · ${(t.audio.size / 1024).toFixed(0)} KB ${t.audioType ?? ""}` : ""}
          </p>
          {url && <a className="lab-btn" href={url} download={`${t.id}.${(t.audioType ?? "").includes("wav") ? "wav" : "webm"}`}>Download recording</a>}
          <button className="lab-btn danger" onClick={() => { if (confirm("Delete this turn and its recording?")) void labDb.trials.delete(t.id); }}>Delete</button>
        </div>
      )}
    </article>
  );
}

const CSS = `
.lab{max-width:860px;margin:0 auto;padding:12px 12px 80px;font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Devanagari",sans-serif;color:#1d2330;background:#f5f6f8;min-height:100vh}
.lab h1{font-size:22px;margin:0}.lab h2{font-size:17px;margin:0 0 4px}.lab h3{font-size:14px;margin:12px 0 6px;color:#4a5160}
.lab-top{display:flex;align-items:center;gap:12px;margin-bottom:10px}.lab-back{color:#2457c5;text-decoration:none;font-weight:600}
.lab-rec{margin-left:auto;font-size:13px;padding:4px 10px;border-radius:99px;background:#e6e8ec;color:#4a5160}.lab-rec.on{background:#fde2e2;color:#b3261e;font-weight:700}
.lab-card,.lab-trial{background:#fff;border-radius:12px;padding:14px;margin:0 0 10px;box-shadow:0 1px 2px rgba(0,0,0,.06)}
.lab-trial.good{border-left:4px solid #2e7d32}.lab-trial.bad{border-left:4px solid #c62828}
.lab-row{display:flex;gap:8px;align-items:center}.lab-row.wrap{flex-wrap:wrap;margin-top:8px}.lab-row.between{justify-content:space-between;align-items:flex-start}
.lab-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:8px 16px;margin-top:8px}
.lab-grid label{display:flex;flex-direction:column;gap:4px;font-size:14px}.lab-grid label:has(input[type=checkbox]){flex-direction:row;align-items:center}
.lab select,.lab input:not([type=checkbox]),.lab textarea{font:inherit;padding:7px 9px;border:1px solid #c9ced8;border-radius:8px;background:#fff;color:inherit;min-width:0}
.lab textarea{width:100%;box-sizing:border-box;margin-top:8px}
.lab-muted{color:#5f6675;margin:2px 0}.small{font-size:13px}
.lab-warn{background:#fff6e0;border-radius:8px;padding:8px 10px;margin:10px 0 0;font-size:14px}
.lab-next{background:#e8f0fe;border-radius:8px;padding:8px 10px;margin:8px 0 0}
.lab-switch{min-width:64px;padding:8px 14px;border-radius:99px;border:0;background:#d5d9e0;font-weight:700;cursor:pointer}.lab-switch.on{background:#c62828;color:#fff}
.lab-btn{display:inline-flex;align-items:center;padding:7px 12px;border-radius:8px;border:1px solid #c9ced8;background:#fff;color:#1d2330;font:inherit;font-size:14px;cursor:pointer;text-decoration:none}
.lab-btn.primary{background:#2457c5;border-color:#2457c5;color:#fff}.lab-btn.danger{color:#b3261e;border-color:#e8b4b0}.lab-btn.wide{width:100%;justify-content:center}.lab-btn:disabled{opacity:.5}
.lab-inline{display:inline-flex;gap:6px;align-items:center;font-size:14px}
.lab-chip{padding:5px 11px;border-radius:99px;border:1px solid #c9ced8;background:#fff;font:inherit;font-size:13px;cursor:pointer}.lab-chip.on{background:#1d2330;color:#fff;border-color:#1d2330}
.lab-search{flex:1;min-width:140px}
.lab-scroll{overflow-x:auto}.lab-table{border-collapse:collapse;width:100%;font-size:14px;margin-top:6px}.lab-table th,.lab-table td{text-align:left;padding:6px 8px;border-bottom:1px solid #eceef2;white-space:nowrap}
.lab-toast{position:sticky;top:6px;z-index:5;background:#1d2330;color:#fff;border-radius:10px;padding:10px 12px;margin-bottom:10px}.lab-toast.busy{background:#2457c5}.lab-toast button{margin-left:8px}
.lab-meta{font-size:13px;color:#5f6675}.lab-out{font-size:12px;padding:2px 8px;border-radius:99px;background:#eceef2;white-space:nowrap}
.out-saved{background:#e3f4e4;color:#1b5e20}.out-error,.out-not-understood,.out-no-speech{background:#fde2e2;color:#b3261e}.out-cancelled,.out-corrected{background:#fff0d6;color:#8a5300}
.lab audio{width:100%;margin:8px 0 4px;height:36px}
.lab-heard{font-size:18px;margin:6px 0;font-weight:600}.lab-line{margin:3px 0;font-size:14px}
.lab-rate{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0 6px;font-size:14px}.lab-rate span{margin-left:6px}
.lab-rate button{width:40px;height:34px;border-radius:8px;border:1px solid #c9ced8;background:#fff;font-size:16px;cursor:pointer}
.lab-rate .yes.on{background:#2e7d32;color:#fff;border-color:#2e7d32}.lab-rate .no.on{background:#c62828;color:#fff;border-color:#c62828}
.lab-field{display:flex;flex-direction:column;gap:4px;font-size:13px;color:#5f6675;margin-top:6px}.lab-field input{flex:1;color:#1d2330;font-size:15px}
.lab-rerun{margin:4px 0;font-size:14px;background:#f5f6f8;border-radius:8px;padding:6px 8px}
.ok{color:#2e7d32}.bad{color:#c62828}
.lab-more{background:none;border:0;color:#2457c5;font:inherit;font-size:13px;padding:6px 0;cursor:pointer}
.lab-details{display:flex;flex-direction:column;gap:8px;align-items:flex-start}
.lab-empty{text-align:center;color:#5f6675;padding:30px}
`;
