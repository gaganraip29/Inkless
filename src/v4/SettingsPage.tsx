import { useEffect, useRef, useState } from "react";
import type { Household, Lang, ScreenLang, Worker } from "../lib/types";
import {
  exportAll, getMeta, parseBackup, planRestore, removeDemo, resetAll, restoreBackup, saveWorker, setMeta,
  type Backup, type RestorePlan,
} from "../lib/db";
import { speechSupported, voiceFor } from "../lib/speech";
import { devSarvamKey, getKeys } from "../lib/upgrades";
import { getQuality, setQuality, type Quality } from "../lib/quality";
import { SCREEN_LANG_LONG, SPOKEN_LANG_LABEL, t, tr } from "../lib/i18n";
import { TestVoice } from "../components/TestVoice";
import { AddHouseForm } from "../components/Home";
import { HouseholdEditor } from "../components/Settings";
import { Icon } from "./icons";

/** Settings, in the order she needs them: the natural voice first, then her name and languages, houses, backup. */
export function SettingsPage({ worker, households, onWorker, screen, onScreen, onDemo, demo }: {
  worker: Worker; households: Household[]; onWorker: (w: Worker) => void; screen: ScreenLang; onScreen: (s: ScreenLang) => void;
  onDemo: () => void; demo: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [sarvam, setSarvam] = useState("");
  const [saved, setSaved] = useState({ sarvam: "", anthropic: "" });
  const [anthropic, setAnthropic] = useState("");
  const [active, setActive] = useState<boolean | null>(null);
  const [quality, setQualityState] = useState<Quality>(getQuality());
  const [pasteHint, setPasteHint] = useState(false);
  const [restore, setRestore] = useState<{ backup: Backup; plan: RestorePlan; name: string } | null>(null);
  const [restoreErr, setRestoreErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const keyRef = useRef<HTMLInputElement>(null);
  const refresh = async () => {
    const k = await getMeta<{ sarvam?: string; anthropic?: string }>("keys", {});
    setSaved({ sarvam: k.sarvam ?? "", anthropic: k.anthropic ?? "" });
    setAnthropic(k.anthropic ?? "");
    setActive(!!(await getKeys()).sarvam);
  };
  useEffect(() => { void refresh(); }, []);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const saveKey = async (value: string) => {
    const v = value.trim();
    const prev = await getMeta<Record<string, string>>("keys", {});
    await setMeta("keys", { ...prev, sarvam: v });
    setSarvam("");
    await refresh();
    flash(v ? tr({ en: "Key saved. The natural voice is on.", hi: "Key save ho gayi. Asli awaaz chalu hai.", mr: "Key जतन झाली. नैसर्गिक आवाज चालू आहे." }) : t("saved"));
  };
  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) throw new Error("empty");
      setSarvam(text);
      setPasteHint(false);
    } catch {
      // Some phones do not let an app read the clipboard; a long-press on the box works everywhere.
      setPasteHint(true);
      keyRef.current?.focus();
    }
  };
  const setLang = async (language: Lang) => {
    const w = { ...worker, language };
    await saveWorker(w);
    onWorker(w);
  };
  const download = async () => {
    const blob = new Blob([await exportAll()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mera-hisaab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };
  const pickFile = async (f: File | undefined) => {
    setRestore(null); setRestoreErr("");
    if (!f) return;
    const check = parseBackup(await f.text());
    if (!check.ok) { setRestoreErr(t("restoreBad")); return; }
    setRestore({ backup: check.backup, plan: await planRestore(check.backup), name: f.name });
  };
  const doRestore = async () => {
    if (!restore) return;
    try { await restoreBackup(restore.backup); setRestore(null); flash(t("restoreDone")); }
    catch { setRestoreErr(t("restoreFailed")); }
    if (fileRef.current) fileRef.current.value = "";
  };

  const real = households.filter((h) => !h.demo);
  const hasDemo = households.some((h) => h.demo);
  const fromEnv = active && !saved.sarvam && !!devSarvamKey();
  const masked = saved.sarvam ? `•••• ${saved.sarvam.slice(-4)}` : "";
  const hiVoice = voiceFor("hi");
  const mrVoice = voiceFor("mr");

  return (
    <div className="v4-page v4-settings" data-testid="settings">
      {msg && <div className="toast" role="status">{msg}</div>}
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "More", hi: "Aur", mr: "अधिक" })}</a>
      <h1>{t("settingsTitle")}</h1>

      {/* 1. The natural voice: what decides whether the phone sounds robotic. */}
      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज" })}</p>
      <section className="v4-card" data-testid="voice-card">
        <div className="v4-voice-status">
          <span className={`kind-badge ${active ? "tone-in" : "tone-owed"}`} style={{ width: 48, height: 48 }} aria-hidden="true"><Icon name={active ? "check" : "speaker"} size={24} /></span>
          <div>
            <strong className={active ? "v4-status-ok" : "v4-status-warn"} data-testid="voice-state">
              {active === null ? "…" : active ? tr({ en: "Natural voice is on", hi: "Asli awaaz chalu hai", mr: "नैसर्गिक आवाज चालू आहे" }) : tr({ en: "Using the phone's own voice", hi: "Phone ki apni awaaz chal rahi hai", mr: "फोनचा स्वतःचा आवाज वापरला जात आहे" })}
            </strong>
            <p className="v4-fine">{active
              ? tr({ en: "Sarvam listens and speaks. Better for Hindi and Marathi.", hi: "Sarvam sunta aur bolta hai. Hindi aur Marathi ke liye behtar.", mr: "Sarvam ऐकतं आणि बोलतं. हिंदी-मराठीसाठी चांगलं." })
              : tr({ en: "Paste your Sarvam key below for a natural voice and better listening.", hi: "Asli awaaz ke liye neeche Sarvam key paste kijiye.", mr: "नैसर्गिक आवाजासाठी खाली Sarvam key पेस्ट करा." })}</p>
          </div>
        </div>

        {saved.sarvam && (
          <div className="v4-key-saved">
            <Icon name="key" size={18} /><span>{tr({ en: "Sarvam key saved", hi: "Sarvam key save hai", mr: "Sarvam key जतन आहे" })} <b>{masked}</b></span>
            <button className="v4-mini danger" onClick={() => void saveKey("")} data-testid="remove-key"><Icon name="trash" size={16} />{tr({ en: "Remove", hi: "Hatao", mr: "काढा" })}</button>
          </div>
        )}
        {fromEnv && <p className="v4-fine">{tr({ en: "Using the key from .env (this computer only). The phone app needs its own key.", hi: ".env ki key (sirf is computer par). Phone app ko apni key chahiye.", mr: ".env मधील key (फक्त या संगणकावर). फोन ॲपला स्वतःची key लागेल." })}</p>}

        <form onSubmit={(e) => { e.preventDefault(); if (sarvam.trim()) void saveKey(sarvam); }}>
          <label className="field">{saved.sarvam ? tr({ en: "Change the Sarvam key", hi: "Sarvam key badlein", mr: "Sarvam key बदला" }) : tr({ en: "Sarvam API key", hi: "Sarvam API key", mr: "Sarvam API key" })}
            <input ref={keyRef} type="password" value={sarvam} onChange={(e) => setSarvam(e.target.value)} autoComplete="off" spellCheck={false}
              placeholder="sk_…" data-testid="sarvam-key" />
          </label>
          {pasteHint && <p className="v4-fine v4-status-warn" role="status">{tr({ en: "Press and hold inside the box, then tap Paste.", hi: "Box ke andar dabaakar rakhiye, phir Paste dabaiye.", mr: "बॉक्समध्ये दाबून ठेवा, मग Paste दाबा." })}</p>}
          <div className="v4-btn-row">
            <button type="button" className="v4-btn" onClick={() => void paste()} data-testid="paste-key"><Icon name="paste" size={18} />{tr({ en: "Paste", hi: "Paste", mr: "पेस्ट" })}</button>
            <button type="submit" className="v4-btn primary" disabled={!sarvam.trim()} data-testid="save-keys"><Icon name="check" size={18} />{tr({ en: "Save key", hi: "Key save karo", mr: "Key जतन करा" })}</button>
          </div>
          <p className="v4-fine"><Icon name="lock" size={14} /> {tr({ en: "The key stays on this phone. Get one free at dashboard.sarvam.ai.", hi: "Key isi phone par rehti hai. dashboard.sarvam.ai par muft milti hai.", mr: "Key याच फोनवर राहते. dashboard.sarvam.ai वर मोफत मिळते." })}</p>
        </form>

        <div className="field">{tr({ en: "Cloud mode", hi: "Cloud mode", mr: "क्लाउड मोड" })}
          <div className="v4-seg" role="group" aria-label="Cloud mode">
            <button className={quality === "best" ? "on" : ""} aria-pressed={quality === "best"} onClick={() => { setQuality("best"); setQualityState("best"); }} data-testid="quality-best"><Icon name="sparkle" size={16} />Best</button>
            <button className={quality === "lowcost" ? "on" : ""} aria-pressed={quality === "lowcost"} onClick={() => { setQuality("lowcost"); setQualityState("lowcost"); }} data-testid="quality-lowcost"><Icon name="coins" size={16} />Low cost</button>
          </div>
        </div>
        <p className="v4-fine">{quality === "best"
          ? tr({ en: "Best: words appear while you speak, Sarvam's natural voice, faster answers. About ₹0.10 per entry.", hi: "Best: bolte samay shabd dikhte hain, Sarvam ki asli awaaz, jaldi jawaab. Lagbhag ₹0.10 ek entry.", mr: "Best: बोलताना शब्द दिसतात, Sarvam चा नैसर्गिक आवाज, लवकर उत्तर. सुमारे ₹0.10 एक नोंद." })
          : tr({ en: "Low cost: the phone's own voice, the recording is sent once you stop. About ₹0.05 per entry.", hi: "Low cost: phone ki apni awaaz, rukne ke baad ek baar bhejta hai. Lagbhag ₹0.05 ek entry.", mr: "Low cost: फोनचा स्वतःचा आवाज, थांबल्यावर एकदाच पाठवतं. सुमारे ₹0.05 एक नोंद." })}</p>
        <div className="field">{t("voiceCheck")}<TestVoice lang={worker.language} /></div>
      </section>

      {/* 2. Her and her languages. */}
      <p className="v4-group-title">{tr({ en: "You", hi: "Aap", mr: "तुम्ही" })}</p>
      <section className="v4-card">
        <label className="field">{t("yourName")}
          <input value={worker.name} placeholder="Sunita" onChange={(e) => { const w = { ...worker, name: e.target.value }; onWorker(w); void saveWorker(w); }} data-testid="your-name" />
        </label>
        <div className="field">{tr({ en: "Screen text", hi: "Screen ke akshar", mr: "पडद्यावरची अक्षरे" })}
          <div className="v4-seg">
            {(["en", "hi", "mr"] as ScreenLang[]).map((l) => (
              <button key={l} className={screen === l ? "on" : ""} aria-pressed={screen === l} onClick={() => onScreen(l)} data-testid={`set-screen-${l}`}>{SCREEN_LANG_LONG[l]}</button>
            ))}
          </div>
        </div>
        <div className="field">{tr({ en: "I mostly speak", hi: "Main zyaadatar bolti hoon", mr: "मी बहुतेक बोलते" })}
          <div className="v4-seg">
            {(["hi", "mr"] as Lang[]).map((l) => (
              <button key={l} className={worker.language === l ? "on" : ""} aria-pressed={worker.language === l} onClick={() => void setLang(l)} data-testid={`set-spoken-${l}`}>{SPOKEN_LANG_LABEL[l]}</button>
            ))}
          </div>
        </div>
        <p className="v4-fine">{tr({ en: "The app always answers in the language you speak, whatever is set here.", hi: "App hamesha usi bhasha mein jawaab deta hai jismein aap bolti hain.", mr: "तुम्ही ज्या भाषेत बोलता त्याच भाषेत ॲप नेहमी उत्तर देतं." })}</p>
      </section>

      {/* 3. Houses. */}
      <p className="v4-group-title">{t("householdsTitle")} ({real.length})</p>
      <section className="v4-card">
        {real.map((h) => <HouseholdEditor key={h.id} h={h} />)}
        <AddHouseForm onAdded={() => flash(t("saved"))} />
      </section>

      {/* 4. Backup. */}
      <p className="v4-group-title">{t("dataTitle")}</p>
      <section className="v4-card">
        <p className="v4-fine">{t("backupExplain")}</p>
        <div className="v4-btn-row">
          <button className="v4-btn" onClick={() => void download()} data-testid="export"><Icon name="backup" size={18} />{tr({ en: "Save a backup", hi: "Backup banao", mr: "बॅकअप घ्या" })}</button>
          <label className="v4-btn file-btn">
            <Icon name="arrowDown" size={18} />{tr({ en: "Restore", hi: "Wapas laao", mr: "परत आणा" })}
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => void pickFile(e.target.files?.[0])} data-testid="restore-file" />
          </label>
        </div>
        {restoreErr && <p className="v4-fine v4-status-warn" role="alert" data-testid="restore-error">{restoreErr}</p>}
        {restore && (
          <div className="restore-plan" data-testid="restore-plan">
            <p><b>{restore.name}</b>{restore.backup.exported_at ? ` · ${new Date(restore.backup.exported_at).toLocaleString()}` : ""}</p>
            <p>{t("restoreWill")}</p>
            <ul>
              <li>{restore.plan.households.add} {t("housesN")} ({restore.plan.households.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.entries.add} {t("entriesN")} ({restore.plan.entries.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.services.add} {({ en: "service jobs", hi: "service kaam", mr: "सेवा कामे" })[screen]} ({restore.plan.services.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.payments.add} {t("paymentsN")} ({restore.plan.payments.keep} {t("alreadyHere")})</li>
            </ul>
            <p className="v4-fine">{t("restoreKeep")}</p>
            <div className="v4-btn-row">
              <button className="v4-btn primary" onClick={() => void doRestore()} data-testid="restore-go">{t("restoreGo")}</button>
              <button className="v4-btn" onClick={() => setRestore(null)}>{t("cancel")}</button>
            </div>
          </div>
        )}
        <div className="v4-btn-row" style={{ marginTop: 10 }}>
          {!demo && <button className="v4-btn ghost" onClick={onDemo}><Icon name="sparkle" size={18} />{tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा" })}</button>}
          {hasDemo && <button className="v4-btn ghost" onClick={() => void removeDemo()}>{t("removeDemo")}</button>}
        </div>
      </section>

      {/* 5. For the team. */}
      <details className="v4-fold">
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="wrench" size={19} /></span>{t("advanced")}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <p className="v4-fine">
            Speech recognition: {speechSupported() ? "yes" : "no"} · Hindi voice: {hiVoice ? hiVoice.name : "none"} · Marathi voice: {mrVoice ? mrVoice.name : "none"} · {navigator.onLine === false ? "offline" : "online"}
          </p>
          <label className="field">Anthropic API key (optional, used only without a Sarvam key) {saved.anthropic && "(saved)"}
            <input type="password" value={anthropic} onChange={(e) => setAnthropic(e.target.value)} autoComplete="off" />
          </label>
          <button className="v4-btn" onClick={async () => {
            const prev = await getMeta<Record<string, string>>("keys", {});
            await setMeta("keys", { ...prev, anthropic: anthropic.trim() });
            await refresh();
            flash(t("saved"));
          }}>{t("saveKeys")}</button>
          <div className="v4-btn-row" style={{ marginTop: 10 }}>
            <a className="v4-btn" href="#/bench">{t("bench")}</a>
            <a className="v4-btn" href="#/lab" data-testid="open-lab">Test lab</a>
          </div>
          <button className="v4-btn block danger" style={{ marginTop: 10 }} onClick={async () => {
            if (!confirm(t("resetAsk"))) return;
            await resetAll();
            location.hash = "#/";
            location.reload();
          }}><Icon name="trash" size={18} />{t("reset")}</button>
        </div>
      </details>
    </div>
  );
}
