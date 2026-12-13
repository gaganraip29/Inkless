import { useEffect, useRef, useState } from "react";
import { LANG_NAME_NATIVE, MOSTLY_SPOKEN, SCREEN_LANGS } from "../lib/langs";
import type { EmployerLang, Household, ScreenLang, Worker } from "../lib/types";
import {
  db, exportAll, getMeta, parseBackup, planRestore, removeDemo, resetAll, restoreBackup, saveWorker, setMeta,
  type Backup, type RestorePlan,
} from "../lib/db";
import { DOMESTIC } from "../vocab/domestic";
import { speechSupported, voiceFor } from "../lib/speech";
import { getKeys } from "../lib/upgrades";
import { getQuality, setQuality, type Quality } from "../lib/quality";
import { SCREEN_LANG_LONG, SPOKEN_LANG_LABEL, screenLangLabel, t, getUi, tr } from "../lib/i18n";
import { getShell, setShell } from "../lib/shell";
import { householdLabel, taskLabelUi } from "../lib/phrases";
import { formatINR } from "../lib/numbers";
import { termsFor } from "../lib/payday";
import { monthKey } from "../lib/dates";
import { TestVoice } from "./TestVoice";
import { AddHouseForm } from "./Home";

export function Settings({ worker, households, onWorker, screen, onScreen, onDemo, demo }: {
  worker: Worker; households: Household[]; onWorker: (w: Worker) => void; screen: ScreenLang; onScreen: (s: ScreenLang) => void;
  onDemo: () => void; demo: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [keys, setKeys] = useState({ sarvam: "", anthropic: "" });
  const [quality, setQualityState] = useState<Quality>(getQuality());
  const [active, setActive] = useState({ sarvam: false, anthropic: false });
  const [restore, setRestore] = useState<{ backup: Backup; plan: RestorePlan; name: string } | null>(null);
  const [restoreErr, setRestoreErr] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    getMeta<{ sarvam?: string; anthropic?: string }>("keys", {}).then((k) => setKeys({ sarvam: k.sarvam ?? "", anthropic: k.anthropic ?? "" }));
    getKeys().then((k) => setActive({ sarvam: !!k.sarvam, anthropic: !!k.anthropic }));
  }, []);

  const setLang = async (language: ScreenLang) => {
    const w = { ...worker, language };
    await saveWorker(w);
    onWorker(w);
  };
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  const download = async () => {
    const blob = new Blob([await exportAll()], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `mera-hisaab-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
  };

  const pickFile = async (f: File | undefined) => {
    setRestore(null);
    setRestoreErr("");
    if (!f) return;
    const check = parseBackup(await f.text());
    if (!check.ok) { setRestoreErr(t("restoreBad")); return; }
    setRestore({ backup: check.backup, plan: await planRestore(check.backup), name: f.name });
  };
  const doRestore = async () => {
    if (!restore) return;
    try {
      await restoreBackup(restore.backup);
      setRestore(null);
      flash(t("restoreDone"));
    } catch {
      setRestoreErr(t("restoreFailed"));
    }
    if (fileRef.current) fileRef.current.value = "";
  };

  const real = households.filter((h) => !h.demo);
  const hasDemo = households.some((h) => h.demo);
  const hiVoice = voiceFor("hi");
  const mrVoice = voiceFor("mr");

  return (
    <div className="settings">
      <a href="#/" className="back">{t("back")}</a>
      <h1>{t("settingsTitle")}</h1>
      {msg && <div className="toast" role="status">{msg}</div>}

      <section className="card">
        <h2>{t("language")}{getUi() !== "en" ? " · Language" : ""}</h2>
        <div className="field">{screenLangLabel()}
          <div className="seg">
            {SCREEN_LANGS.map((l) => (
              <button key={l} className={`seg-btn ${screen === l ? "on" : ""}`} aria-pressed={screen === l} onClick={() => onScreen(l)} data-testid={`set-screen-${l}`}>{SCREEN_LANG_LONG[l]}</button>
            ))}
          </div>
        </div>
        <div className="field">{t("spokenLang")}
          <div className="seg">
            {MOSTLY_SPOKEN.map((l) => (
              <button key={l} className={`seg-btn ${worker.language === l ? "on" : ""}`} aria-pressed={worker.language === l} onClick={() => void setLang(l)} data-testid={`set-spoken-${l}`}>
                {SPOKEN_LANG_LABEL[l]}
              </button>
            ))}
          </div>
        </div>
        <label className="field">{t("yourName")}
          <input value={worker.name} placeholder="Sunita" onChange={(e) => { const w = { ...worker, name: e.target.value }; onWorker(w); void saveWorker(w); }} />
        </label>
        <div className="field">{t("voiceCheck")}
          <TestVoice lang={worker.language} />
        </div>
      </section>

      <section className="card">
        <h2>{t("householdsTitle")}</h2>
        {real.map((h) => <HouseholdEditor key={h.id} h={h} />)}
        <AddHouseForm onAdded={() => flash(t("saved"))} />
      </section>

      <section className="card">
        <h2>{t("dataTitle")}</h2>
        <p className="muted small">{t("backupExplain")}</p>
        <div className="row wrap">
          <button className="small-btn" onClick={() => void download()} data-testid="export">{t("exportBtn")}</button>
          <label className="small-btn file-btn">
            {t("restoreBtn")}
            <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => void pickFile(e.target.files?.[0])} data-testid="restore-file" />
          </label>
        </div>
        {restoreErr && <p className="voice-line warn" role="alert" data-testid="restore-error">{restoreErr}</p>}
        {restore && (
          <div className="restore-plan" data-testid="restore-plan">
            <p><b>{restore.name}</b>{restore.backup.exported_at ? ` · ${new Date(restore.backup.exported_at).toLocaleString()}` : ""}</p>
            <p>{t("restoreWill")}</p>
            <ul>
              <li>{restore.plan.households.add} {t("housesN")} ({restore.plan.households.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.entries.add} {t("entriesN")} ({restore.plan.entries.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.services.add} {({en:"service jobs",hi:"service kaam",mr:"सेवा कामे", kn: "ಸೇವಾ ಕೆಲಸಗಳು", ta: "சேவை வேலைகள்", te: "సేవా పనులు"})[screen]} ({restore.plan.services.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.payments.add} {t("paymentsN")} ({restore.plan.payments.keep} {t("alreadyHere")})</li>
            </ul>
            <p className="muted small">{t("restoreKeep")}</p>
            <div className="row">
              <button className="small-btn primary" onClick={() => void doRestore()} data-testid="restore-go">{t("restoreGo")}</button>
              <button className="small-btn" onClick={() => setRestore(null)}>{t("cancel")}</button>
            </div>
          </div>
        )}
        <div className="row wrap">
          <span className="muted small">{t("demoData")}:</span>
          {!demo && <button className="small-btn" onClick={onDemo}>🧪 {t("tryDemo")}</button>}
          {/* Older installs may still hold sample households inside the real diary; they can be removed. */}
          {hasDemo && <button className="small-btn" onClick={() => void removeDemo()}>{t("removeDemo")}</button>}
        </div>
      </section>

      <section className="card" data-testid="interface-choice">
        <h2>{tr({ en: "Layout", hi: "Layout", mr: "मांडणी", kn: "ವಿನ್ಯಾಸ", ta: "வடிவமைப்பு", te: "లేఅవుట్" })}</h2>
        <p className="muted small">{tr({ en: "Single mic: one button, answers in large type, pages by voice or from Menu. Classic: the earlier layout with a navigation bar.", hi: "Single mic: ek button, bade akshar mein jawab, pages awaaz se ya Menu se. Classic: pehle wala layout, navigation bar ke saath.", mr: "एक माइक: एकच बटण, मोठ्या अक्षरात उत्तर, पाने आवाजाने किंवा मेनूमधून. जुनी: आधीची मांडणी, नेव्हिगेशन पट्टीसह.", kn: "ಒಂದೇ ಮೈಕ್: ಒಂದು ಬಟನ್, ದೊಡ್ಡ ಅಕ್ಷರದಲ್ಲಿ ಉತ್ತರ, ಧ್ವನಿಯಿಂದ ಅಥವಾ ಮೆನುವಿನಿಂದ ಪುಟಗಳು. ಹಳೆಯದು: ನ್ಯಾವಿಗೇಷನ್ ಬಾರ್ ಇರುವ ಹಿಂದಿನ ವಿನ್ಯಾಸ.", ta: "ஒரே மைக்: ஒரு பட்டன், பெரிய எழுத்தில் பதில், குரல் அல்லது மெனு மூலம் பக்கங்கள். பழையது: வழிசெலுத்தல் பட்டையுடன் முந்தைய வடிவமைப்பு.", te: "ఒకే మైక్: ఒక బటన్, పెద్ద అక్షరాల్లో జవాబు, మాటతో లేదా మెనూ నుండి పేజీలు. పాతది: నావిగేషన్ బార్ ఉన్న పాత లేఅవుట్." })}</p>
        <div className="seg" role="group" aria-label={tr({ en: "Layout", hi: "Layout", mr: "मांडणी", kn: "ವಿನ್ಯಾಸ", ta: "வடிவமைப்பு", te: "లేఅవుట్" })}>
          <button className={`seg-btn ${getShell() === "v4" ? "on" : ""}`} aria-pressed={getShell() === "v4"} onClick={() => getShell() !== "v4" && setShell("v4")} data-testid="ui-v4">{tr({ en: "Single mic", hi: "Single mic", mr: "एक माइक", kn: "ಒಂದೇ ಮೈಕ್", ta: "ஒரே மைக்", te: "ఒకే మైక్" })}</button>
          <button className={`seg-btn ${getShell() === "v3" ? "on" : ""}`} aria-pressed={getShell() === "v3"} onClick={() => getShell() !== "v3" && setShell("v3")} data-testid="ui-v3">{tr({ en: "Classic", hi: "Classic", mr: "जुनी", kn: "ಹಳೆಯದು", ta: "பழையது", te: "పాతది" })}</button>
        </div>
      </section>

      <section className="card" data-testid="quality-choice">
        <h2>{tr({ en: "Cloud mode", hi: "Cloud mode", mr: "क्लाउड मोड", kn: "ಕ್ಲೌಡ್ ಮೋಡ್", ta: "கிளவுட் முறை", te: "క్లౌడ్ మోడ్" })}</h2>
        <p className="muted small">{tr({
          en: "Used only with a Sarvam key. Best: words appear while you speak, the answer comes faster, Sarvam's natural voice, and unclear sentences (other people talking) are double-checked — about ₹0.10 per entry. Low cost: for testing — the phone's own voice, the recording is sent once after you stop — about ₹0.05 per entry.",
          hi: "Sirf Sarvam key ke saath. Best: bolte samay shabd dikhte hain, jawab jaldi, Sarvam ki asli awaaz, aur saaf na ho to (beech mein koi aur bole) dobara jaanch — lagbhag ₹0.10 ek entry. Low cost: testing ke liye — phone ki apni awaaz, rukne ke baad ek baar bhejta hai — lagbhag ₹0.05 ek entry.",
          mr: "फक्त Sarvam key सोबत. Best: बोलताना शब्द दिसतात, उत्तर लवकर, Sarvam चा नैसर्गिक आवाज, आणि अस्पष्ट वाक्य (मध्ये दुसरं कोणी बोललं) पुन्हा तपासलं जातं — सुमारे ₹0.10 एक नोंद. Low cost: चाचणीसाठी — फोनचा स्वतःचा आवाज, थांबल्यावर एकदाच पाठवतं — सुमारे ₹0.05 एक नोंद.", kn: "Sarvam key ಇದ್ದಾಗ ಮಾತ್ರ. ಉತ್ತಮ: ಮಾತಾಡುವಾಗಲೇ ಪದಗಳು ಕಾಣುತ್ತವೆ, ಉತ್ತರ ಬೇಗ ಬರುತ್ತದೆ, Sarvam ನ ಸಹಜ ಧ್ವನಿ, ಮತ್ತು ಅಸ್ಪಷ್ಟ ವಾಕ್ಯಗಳನ್ನು (ಬೇರೆಯವರ ಮಾತು) ಮತ್ತೆ ಪರಿಶೀಲಿಸಲಾಗುತ್ತದೆ — ಪ್ರತಿ ನಮೂದಿಗೆ ಸುಮಾರು ₹0.10. ಕಡಿಮೆ ಖರ್ಚು: ಪರೀಕ್ಷೆಗೆ — ಫೋನಿನದೇ ಧ್ವನಿ, ನೀವು ನಿಲ್ಲಿಸಿದ ಮೇಲೆ ರೆಕಾರ್ಡಿಂಗ್ ಒಮ್ಮೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ — ಪ್ರತಿ ನಮೂದಿಗೆ ಸುಮಾರು ₹0.05.", ta: "Sarvam key இருந்தால் மட்டும். சிறந்தது: பேசும்போதே வார்த்தைகள் தெரியும், பதில் வேகமாக வரும், Sarvam-இன் இயல்பான குரல், தெளிவில்லாத வாக்கியங்கள் (மற்றவர்கள் பேசுவது) மீண்டும் சரிபார்க்கப்படும் — ஒரு பதிவுக்குச் சுமார் ₹0.10. குறைந்த செலவு: சோதனைக்கு — போனின் சொந்தக் குரல், நீங்கள் நிறுத்தியதும் பதிவு ஒருமுறை அனுப்பப்படும் — ஒரு பதிவுக்குச் சுமார் ₹0.05.", te: "Sarvam key ఉన్నప్పుడు మాత్రమే. ఉత్తమం: మాట్లాడుతుండగానే మాటలు కనిపిస్తాయి, జవాబు త్వరగా వస్తుంది, Sarvam సహజ గొంతు, అస్పష్టమైన వాక్యాలు (ఇతరులు మాట్లాడేవి) మళ్ళీ సరిచూస్తారు — ఒక నమోదుకు సుమారు ₹0.10. తక్కువ ఖర్చు: పరీక్షకు — ఫోన్ సొంత గొంతు, మీరు ఆపిన తర్వాత రికార్డింగ్ ఒకసారి పంపబడుతుంది — ఒక నమోదుకు సుమారు ₹0.05.",
        })}</p>
        <div className="seg" role="group" aria-label="Cloud mode">
          <button className={`seg-btn ${quality === "best" ? "on" : ""}`} aria-pressed={quality === "best"} onClick={() => { setQuality("best"); setQualityState("best"); }} data-testid="quality-best">⚡ Best</button>
          <button className={`seg-btn ${quality === "lowcost" ? "on" : ""}`} aria-pressed={quality === "lowcost"} onClick={() => { setQuality("lowcost"); setQualityState("lowcost"); }} data-testid="quality-lowcost">💰 Low cost</button>
        </div>
      </section>

      <details className="card advanced">
        <summary><b>🛠️ {t("advanced")}</b></summary>
        <h3>{t("diagnostics")}</h3>
        <p className="muted small">
          Speech recognition: {speechSupported() ? "yes" : "no (Chrome on Android recommended)"} ·
          Hindi voice: {hiVoice ? hiVoice.name : "none"} · Marathi voice: {mrVoice ? `${mrVoice.name}${mrVoice.lang.startsWith("hi") ? " (Hindi voice reading Marathi)" : ""}` : "none"} ·
          {navigator.onLine === false ? " offline" : " online"}
        </p>
        <h3>🔑 {t("keysTitle")}</h3>
        <p className="muted small">{t("keysExplain")}</p>
        <label className="field">Sarvam API key {active.sarvam && (keys.sarvam ? "(saved)" : "(from .env, dev server only)")}
          <input type="password" value={keys.sarvam} onChange={(e) => setKeys({ ...keys, sarvam: e.target.value })} autoComplete="off" />
        </label>
        <label className="field">Anthropic API key (optional, used only without a Sarvam key) {active.anthropic && "(saved)"}
          <input type="password" value={keys.anthropic} onChange={(e) => setKeys({ ...keys, anthropic: e.target.value })} autoComplete="off" />
        </label>
        <button className="small-btn primary" onClick={async () => {
          const prev = await getMeta<Record<string, string>>("keys", {});
          await setMeta("keys", { ...prev, sarvam: keys.sarvam.trim(), anthropic: keys.anthropic.trim() });
          const k = await getKeys();
          setActive({ sarvam: !!k.sarvam, anthropic: !!k.anthropic });
          flash(t("saved"));
        }}>{t("saveKeys")}</button>
        <div className="row wrap">
          <a className="small-btn" href="#/bench">{t("bench")}</a>
          <a className="small-btn" href="#/lab" data-testid="open-lab">🧪 Test lab</a>
          <button className="small-btn danger" onClick={async () => {
            if (!confirm(t("resetAsk"))) return;
            await resetAll();
            location.hash = "#/";
            location.reload();
          }}>{t("reset")}</button>
        </div>
      </details>
    </div>
  );
}

/** Name, spellings, summary language, tasks. Pay and leave terms are changed on the household page, with an effective month. */
export function HouseholdEditor({ h }: { h: Household }) {
  const [open, setOpen] = useState(false);
  const up = (patch: Partial<Household>) => void db.households.update(h.id, patch);
  const ui = getUi();
  return (
    <div className="hh-edit">
      <button className="entry-main" onClick={() => setOpen(!open)} aria-expanded={open}>
        <b>{householdLabel(h, ui)}</b> · ₹{formatINR(termsFor(h, monthKey(new Date())).monthly_pay)}{t("perMonth")} · {h.agreed_tasks.map((x) => DOMESTIC.tasks.find((d) => d.id === x)?.icon).join("")}
        <span className="muted"> {open ? "▲" : "▼"}</span>
      </button>
      {open && (
        <div className="hh-fields">
          <label className="field">{t("houseName")}<input value={h.display_name} onChange={(e) => up({ display_name: e.target.value })} /></label>
          <label className="field">{t("aliases")}
            <input value={h.aliases.join(", ")} onChange={(e) => up({ aliases: e.target.value.split(",").map((s) => s.trim().toLowerCase()).filter(Boolean) })} />
          </label>
          <label className="field">{t("employerLang")}
            <select value={h.employer_language} onChange={(e) => up({ employer_language: e.target.value as EmployerLang })}>
              {SCREEN_LANGS.map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
            </select>
          </label>
          <div className="task-picks">
            {DOMESTIC.tasks.map((tk) => (
              <label key={tk.id} className={`task-pick ${h.agreed_tasks.includes(tk.id) ? "on" : ""}`}>
                <input type="checkbox" checked={h.agreed_tasks.includes(tk.id)}
                  onChange={(e) => up({ agreed_tasks: e.target.checked ? [...h.agreed_tasks, tk.id] : h.agreed_tasks.filter((x) => x !== tk.id) })} />
                {tk.icon} {taskLabelUi(tk.id, ui)}
              </label>
            ))}
          </div>
          <div className="row wrap">
            <a className="small-btn" href={`#/house/${encodeURIComponent(h.id)}`}>📄 {t("changeTerms")}</a>
            <button className="small-btn danger" onClick={() => { if (confirm(t("removeHouseAsk"))) void db.households.delete(h.id); }}>{t("removeHouse")}</button>
          </div>
        </div>
      )}
    </div>
  );
}
