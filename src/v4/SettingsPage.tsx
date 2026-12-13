import { useEffect, useRef, useState } from "react";
import { LANG_NAME_EN, MOSTLY_SPOKEN, SCREEN_LANGS, SPOKEN_LANGS } from "../lib/langs";
import type { Household, ScreenLang, Worker } from "../lib/types";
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
import { OfflineVoice } from "./OfflineVoice";
import { readReplyLock, writeReplyLock } from "../lib/replyLang";
import { offlineMode, setOfflineMode, type OfflineMode } from "../lib/notes";
import { enginesOf, PARTY, primaryOf } from "../lib/categories";
import { Echo, isNative } from "../native/echo";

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
  const [replyLock, setReplyLock] = useState(readReplyLock);
  const [offline, setOffline] = useState<OfflineMode>(offlineMode);
  const pickOffline = (m: OfflineMode) => {
    setOffline(m);
    setOfflineMode(m);
    if (m === "later" && isNative()) void Echo.allowCalls().catch(() => undefined); // Android 13+: the call is a notification
  };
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
    flash(v ? tr({ en: "Key saved. The natural voice is on.", hi: "Key save ho gayi. Asli awaaz chalu hai.", mr: "Key जतन झाली. नैसर्गिक आवाज चालू आहे.", kn: "Key ಉಳಿಸಲಾಗಿದೆ. ಸಹಜ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ.", ta: "Key சேமிக்கப்பட்டது. இயல்பான குரல் இயங்குகிறது.", te: "Key సేవ్ అయింది. సహజ గొంతు ఆన్‌లో ఉంది." }) : t("saved"));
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
  const setLang = async (language: ScreenLang) => {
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

  return (
    <div className="v4-page v4-settings" data-testid="settings">
      {msg && <div className="toast" role="status">{msg}</div>}
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" })}</a>
      <h1>{t("settingsTitle")}</h1>

      {/* 1. The natural voice: what decides whether the phone sounds robotic. */}
      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "குரல்", te: "గొంతు" })}</p>
      <section className="v4-card" data-testid="voice-card">
        <div className="v4-voice-status">
          <span className={`kind-badge ${active ? "tone-in" : "tone-owed"}`} style={{ width: 48, height: 48 }} aria-hidden="true"><Icon name={active ? "check" : "speaker"} size={24} /></span>
          <div>
            <strong className={active ? "v4-status-ok" : "v4-status-warn"} data-testid="voice-state">
              {active === null ? "…" : active ? tr({ en: "Natural voice is on", hi: "Asli awaaz chalu hai", mr: "नैसर्गिक आवाज चालू आहे", kn: "ಸಹಜ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ", ta: "இயல்பான குரல் இயங்குகிறது", te: "సహజ గొంతు ఆన్‌లో ఉంది" }) : tr({ en: "Using the phone's own voice", hi: "Phone ki apni awaaz chal rahi hai", mr: "फोनचा स्वतःचा आवाज वापरला जात आहे", kn: "ಫೋನಿನದೇ ಧ್ವನಿ ಬಳಸುತ್ತಿದೆ", ta: "போனின் சொந்தக் குரல் பயன்படுகிறது", te: "ఫోన్ సొంత గొంతు వాడుతోంది" })}
            </strong>
            <p className="v4-fine">{active
              ? tr({ en: "Sarvam listens and speaks. Better for Hindi and Marathi.", hi: "Sarvam sunta aur bolta hai. Hindi aur Marathi ke liye behtar.", mr: "Sarvam ऐकतं आणि बोलतं. हिंदी-मराठीसाठी चांगलं.", kn: "Sarvam ಕೇಳುತ್ತದೆ ಮತ್ತು ಮಾತಾಡುತ್ತದೆ. ಭಾರತೀಯ ಭಾಷೆಗಳಿಗೆ ಉತ್ತಮ.", ta: "Sarvam கேட்கும், பேசும். இந்திய மொழிகளுக்குச் சிறந்தது.", te: "Sarvam వింటుంది, మాట్లాడుతుంది. భారతీయ భాషలకు మంచిది." })
              : tr({ en: "Paste your Sarvam key below for a natural voice and better listening.", hi: "Asli awaaz ke liye neeche Sarvam key paste kijiye.", mr: "नैसर्गिक आवाजासाठी खाली Sarvam key पेस्ट करा.", kn: "ಸಹಜ ಧ್ವನಿ ಮತ್ತು ಉತ್ತಮ ಕೇಳುವಿಕೆಗಾಗಿ ನಿಮ್ಮ Sarvam key ಕೆಳಗೆ ಹಾಕಿ.", ta: "இயல்பான குரலுக்கும் சிறந்த கேட்பதற்கும் உங்கள் Sarvam key-ஐக் கீழே ஒட்டுங்கள்.", te: "సహజ గొంతు, మెరుగైన వినికిడి కోసం మీ Sarvam key కింద పేస్ట్ చేయండి." })}</p>
          </div>
        </div>

        {saved.sarvam && (
          <div className="v4-key-saved">
            <Icon name="key" size={18} /><span>{tr({ en: "Sarvam key saved", hi: "Sarvam key save hai", mr: "Sarvam key जतन आहे", kn: "Sarvam key ಉಳಿಸಲಾಗಿದೆ", ta: "Sarvam key சேமிக்கப்பட்டது", te: "Sarvam key సేవ్ అయింది" })} <b>{masked}</b></span>
            <button className="v4-mini danger" onClick={() => void saveKey("")} data-testid="remove-key"><Icon name="trash" size={16} />{tr({ en: "Remove", hi: "Hatao", mr: "काढा", kn: "ತೆಗೆದುಹಾಕಿ", ta: "நீக்கு", te: "తీసివేయి" })}</button>
          </div>
        )}
        {fromEnv && <p className="v4-fine">{tr({ en: "Using the key from .env (this computer only). The phone app needs its own key.", hi: ".env ki key (sirf is computer par). Phone app ko apni key chahiye.", mr: ".env मधील key (फक्त या संगणकावर). फोन ॲपला स्वतःची key लागेल.", kn: ".env ನ key ಬಳಸುತ್ತಿದೆ (ಈ ಕಂಪ್ಯೂಟರ್‌ನಲ್ಲಿ ಮಾತ್ರ). ಫೋನ್ ಆ್ಯಪ್‌ಗೆ ತನ್ನದೇ key ಬೇಕು.", ta: ".env key பயன்படுகிறது (இந்தக் கணினியில் மட்டும்). போன் ஆப்புக்குத் தனி key தேவை.", te: ".env key వాడుతోంది (ఈ కంప్యూటర్‌లో మాత్రమే). ఫోన్ యాప్‌కి సొంత key కావాలి." })}</p>}

        <form onSubmit={(e) => { e.preventDefault(); if (sarvam.trim()) void saveKey(sarvam); }}>
          <label className="field">{saved.sarvam ? tr({ en: "Change the Sarvam key", hi: "Sarvam key badlein", mr: "Sarvam key बदला", kn: "Sarvam key ಬದಲಿಸಿ", ta: "Sarvam key-ஐ மாற்று", te: "Sarvam key మార్చు" }) : tr({ en: "Sarvam API key", hi: "Sarvam API key", mr: "Sarvam API key", kn: "Sarvam API key", ta: "Sarvam API key", te: "Sarvam API key" })}
            <input ref={keyRef} type="password" value={sarvam} onChange={(e) => setSarvam(e.target.value)} autoComplete="off" spellCheck={false}
              placeholder="sk_…" data-testid="sarvam-key" />
          </label>
          {pasteHint && <p className="v4-fine v4-status-warn" role="status">{tr({ en: "Press and hold inside the box, then tap Paste.", hi: "Box ke andar dabaakar rakhiye, phir Paste dabaiye.", mr: "बॉक्समध्ये दाबून ठेवा, मग Paste दाबा.", kn: "ಬಾಕ್ಸ್ ಒಳಗೆ ಒತ್ತಿ ಹಿಡಿದು, ನಂತರ Paste ಒತ್ತಿ.", ta: "பெட்டிக்குள் அழுத்திப் பிடித்து, பிறகு Paste தொடுங்கள்.", te: "బాక్స్ లోపల నొక్కి పట్టి, తర్వాత Paste నొక్కండి." })}</p>}
          <div className="v4-btn-row">
            <button type="button" className="v4-btn" onClick={() => void paste()} data-testid="paste-key"><Icon name="paste" size={18} />{tr({ en: "Paste", hi: "Paste", mr: "पेस्ट", kn: "ಪೇಸ್ಟ್", ta: "ஒட்டு", te: "పేస్ట్" })}</button>
            <button type="submit" className="v4-btn primary" disabled={!sarvam.trim()} data-testid="save-keys"><Icon name="check" size={18} />{tr({ en: "Save key", hi: "Key save karo", mr: "Key जतन करा", kn: "Key ಉಳಿಸಿ", ta: "Key சேமி", te: "Key సేవ్ చేయి" })}</button>
          </div>
          <p className="v4-fine"><Icon name="lock" size={14} /> {tr({ en: "The key stays on this phone. Get one free at dashboard.sarvam.ai.", hi: "Key isi phone par rehti hai. dashboard.sarvam.ai par muft milti hai.", mr: "Key याच फोनवर राहते. dashboard.sarvam.ai वर मोफत मिळते.", kn: "Key ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತದೆ. dashboard.sarvam.ai ನಲ್ಲಿ ಉಚಿತವಾಗಿ ಪಡೆಯಿರಿ.", ta: "Key இந்த போனிலேயே இருக்கும். dashboard.sarvam.ai-இல் இலவசமாகப் பெறுங்கள்.", te: "Key ఈ ఫోన్‌లోనే ఉంటుంది. dashboard.sarvam.ai లో ఉచితంగా పొందండి." })}</p>
        </form>

        <div className="field">{tr({ en: "Cloud mode", hi: "Cloud mode", mr: "क्लाउड मोड", kn: "ಕ್ಲೌಡ್ ಮೋಡ್", ta: "கிளவுட் முறை", te: "క్లౌడ్ మోడ్" })}
          <div className="v4-seg" role="group" aria-label="Cloud mode">
            <button className={quality === "best" ? "on" : ""} aria-pressed={quality === "best"} onClick={() => { setQuality("best"); setQualityState("best"); }} data-testid="quality-best"><Icon name="sparkle" size={16} />Best</button>
            <button className={quality === "lowcost" ? "on" : ""} aria-pressed={quality === "lowcost"} onClick={() => { setQuality("lowcost"); setQualityState("lowcost"); }} data-testid="quality-lowcost"><Icon name="coins" size={16} />Low cost</button>
          </div>
        </div>
        <p className="v4-fine">{quality === "best"
          ? tr({ en: "Best: words appear while you speak, Sarvam's natural voice, faster answers. About ₹0.10 per entry.", hi: "Best: bolte samay shabd dikhte hain, Sarvam ki asli awaaz, jaldi jawaab. Lagbhag ₹0.10 ek entry.", mr: "Best: बोलताना शब्द दिसतात, Sarvam चा नैसर्गिक आवाज, लवकर उत्तर. सुमारे ₹0.10 एक नोंद.", kn: "ಉತ್ತಮ: ಮಾತಾಡುವಾಗಲೇ ಪದಗಳು ಕಾಣುತ್ತವೆ, Sarvam ನ ಸಹಜ ಧ್ವನಿ, ಬೇಗ ಉತ್ತರ. ಪ್ರತಿ ನಮೂದಿಗೆ ಸುಮಾರು ₹0.10.", ta: "சிறந்தது: பேசும்போதே வார்த்தைகள் தெரியும், Sarvam-இன் இயல்பான குரல், வேகமான பதில். ஒரு பதிவுக்குச் சுமார் ₹0.10.", te: "ఉత్తమం: మాట్లాడుతుండగానే మాటలు కనిపిస్తాయి, Sarvam సహజ గొంతు, త్వరగా జవాబు. ఒక నమోదుకు సుమారు ₹0.10." })
          : tr({ en: "Low cost: the phone's own voice, the recording is sent once you stop. About ₹0.05 per entry.", hi: "Low cost: phone ki apni awaaz, rukne ke baad ek baar bhejta hai. Lagbhag ₹0.05 ek entry.", mr: "Low cost: फोनचा स्वतःचा आवाज, थांबल्यावर एकदाच पाठवतं. सुमारे ₹0.05 एक नोंद.", kn: "ಕಡಿಮೆ ಖರ್ಚು: ಫೋನಿನದೇ ಧ್ವನಿ, ನಿಲ್ಲಿಸಿದ ಮೇಲೆ ರೆಕಾರ್ಡಿಂಗ್ ಒಮ್ಮೆ ಕಳುಹಿಸಲಾಗುತ್ತದೆ. ಪ್ರತಿ ನಮೂದಿಗೆ ಸುಮಾರು ₹0.05.", ta: "குறைந்த செலவு: போனின் சொந்தக் குரல், நிறுத்தியதும் பதிவு ஒருமுறை அனுப்பப்படும். ஒரு பதிவுக்குச் சுமார் ₹0.05.", te: "తక్కువ ఖర్చు: ఫోన్ సొంత గొంతు, ఆపిన తర్వాత రికార్డింగ్ ఒకసారి పంపబడుతుంది. ఒక నమోదుకు సుమారు ₹0.05." })}</p>
        <div className="field">{t("voiceCheck")}<TestVoice lang={worker.language} /></div>
      </section>

      {/* 1b. No internet: natural voice saved on the phone, and the phone's own offline voice and listening. */}
      <p className="v4-group-title">{tr({ en: "Without internet", hi: "Bina internet", mr: "इंटरनेटशिवाय", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ", ta: "இணையம் இல்லாமல்", te: "ఇంటర్నెట్ లేకుండా" })}</p>
      <section className="v4-card" data-testid="offline-mode-card">
        <div className="field">{tr({ en: "When there is no internet, what I say", hi: "Internet na ho to meri baat", mr: "इंटरनेट नसताना मी सांगितलेलं", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಾಗ ನಾನು ಹೇಳಿದ್ದು", ta: "இணையம் இல்லாதபோது நான் சொல்வது", te: "ఇంటర్నెట్ లేనప్పుడు నేను చెప్పేది" })}
          <div className="v4-seg v4-seg-wrap">
            <button className={offline === "later" ? "on" : ""} aria-pressed={offline === "later"} onClick={() => pickOffline("later")} data-testid="offline-later">
              {tr({ en: "Keep my voice, call me back", hi: "Awaaz rakho, baad mein call karo", mr: "आवाज ठेवा, नंतर कॉल करा", kn: "ಧ್ವನಿ ಇಡಿ, ನಂತರ ಕಾಲ್ ಮಾಡಿ", ta: "குரலை வை, பிறகு அழை", te: "గొంతు దాచు, తర్వాత కాల్ చేయి" })}
            </button>
            <button className={offline === "now" ? "on" : ""} aria-pressed={offline === "now"} onClick={() => pickOffline("now")} data-testid="offline-now">
              {tr({ en: "Write it now on the phone", hi: "Abhi phone par likho", mr: "आत्ताच फोनवर लिहा", kn: "ಈಗಲೇ ಫೋನ್‌ನಲ್ಲಿ ಬರೆಯಿರಿ", ta: "இப்போதே போனில் எழுது", te: "ఇప్పుడే ఫోన్‌లో రాయి" })}
            </button>
          </div>
        </div>
        <p className="v4-fine">{offline === "later"
          ? tr({ en: "Best quality. Your own voice is kept on this phone. When the internet is back, the app calls you, reads it back and saves it only on your yes. When it rings, you can pick \"In 30 min\" or Reject.", hi: "Sabse sahi. Aapki awaaz phone mein rakhi jaati hai. Internet aate hi app call karke padh kar sunata hai, aapki haan par hi save. 30 min baad ya call kaat bhi sakti hain.", mr: "सर्वात अचूक. तुमचा आवाज फोनमध्ये ठेवला जातो. इंटरनेट आलं की ॲप कॉल करून वाचून दाखवतं, तुमच्या होकारावरच जतन. ३० मिनिटांनी किंवा कॉल नाकारू शकता.", kn: "ಅತ್ಯುತ್ತಮ ಗುಣಮಟ್ಟ. ನಿಮ್ಮ ಧ್ವನಿ ಫೋನ್‌ನಲ್ಲಿ ಇರುತ್ತದೆ. ಇಂಟರ್ನೆಟ್ ಬಂದಾಗ ಆ್ಯಪ್ ಕಾಲ್ ಮಾಡಿ ಓದಿ ಹೇಳುತ್ತದೆ, ನಿಮ್ಮ ಹೌದು ಮೇಲೆ ಮಾತ್ರ ಉಳಿಸುತ್ತದೆ. 30 ನಿಮಿಷ ನಂತರ ಅಥವಾ ಕಾಲ್ ತಿರಸ್ಕರಿಸಬಹುದು.", ta: "சிறந்த தரம். உங்கள் குரல் போனில் வைக்கப்படும். இணையம் வந்ததும் ஆப் அழைத்து படித்துக் காட்டும், உங்கள் சரி பின்தான் சேமிக்கும். 30 நிமிடம் கழித்து அல்லது நிராகரிக்கலாம்.", te: "అత్యుత్తమ నాణ్యత. మీ గొంతు ఫోన్‌లో దాచబడుతుంది. ఇంటర్నెట్ రాగానే యాప్ కాల్ చేసి చదివి వినిపిస్తుంది, మీ సరే తర్వాతే సేవ్. 30 నిమిషాల తర్వాత లేదా కాల్ తిరస్కరించవచ్చు." })
          : tr({ en: "Quicker, less exact: the phone's own offline listening writes it at once (needs the language pack).", hi: "Jaldi, par kam sahi: phone ki apni offline sunne ki suvidha turant likhti hai (bhasha pack chahiye).", mr: "जलद, पण कमी अचूक: फोनचं स्वतःचं ऑफलाइन ऐकणं लगेच लिहितं (भाषा पॅक लागतो).", kn: "ವೇಗ, ಆದರೆ ಕಡಿಮೆ ನಿಖರ: ಫೋನ್‌ನ ಆಫ್‌ಲೈನ್ ಕೇಳುವಿಕೆ ತಕ್ಷಣ ಬರೆಯುತ್ತದೆ (ಭಾಷಾ ಪ್ಯಾಕ್ ಬೇಕು).", ta: "வேகம், ஆனால் குறைந்த துல்லியம்: போனின் ஆஃப்லைன் கேட்பு உடனே எழுதும் (மொழி பேக் தேவை).", te: "వేగం, కానీ తక్కువ కచ్చితం: ఫోన్ సొంత ఆఫ్‌లైన్ వినికిడి వెంటనే రాస్తుంది (భాషా ప్యాక్ కావాలి)." })}</p>
      </section>
      <OfflineVoice households={households} language={worker.language} />

      {/* 2. Her and her languages. */}
      <p className="v4-group-title">{tr({ en: "You", hi: "Aap", mr: "तुम्ही", kn: "ನೀವು", ta: "நீங்கள்", te: "మీరు" })}</p>
      <section className="v4-card">
        <label className="field">{t("yourName")}
          <input value={worker.name} placeholder="Sunita" onChange={(e) => { const w = { ...worker, name: e.target.value }; onWorker(w); void saveWorker(w); }} data-testid="your-name" />
        </label>
        <div className="field">{tr({ en: "Screen text", hi: "Screen ke akshar", mr: "पडद्यावरची अक्षरे", kn: "ಪರದೆಯ ಅಕ್ಷರ", ta: "திரை எழுத்து", te: "స్క్రీన్ అక్షరాలు" })}
          <div className="v4-seg v4-seg-wrap">
            {SCREEN_LANGS.map((l) => (
              <button key={l} className={screen === l ? "on" : ""} aria-pressed={screen === l} onClick={() => onScreen(l)} data-testid={`set-screen-${l}`}>{SCREEN_LANG_LONG[l]}</button>
            ))}
          </div>
        </div>
        <div className="field">{tr({ en: "I mostly speak", hi: "Main zyaadatar bolti hoon", mr: "मी बहुतेक बोलते", kn: "ನಾನು ಹೆಚ್ಚಾಗಿ ಮಾತಾಡುವುದು", ta: "நான் பெரும்பாலும் பேசுவது", te: "నేను ఎక్కువగా మాట్లాడేది" })}
          <div className="v4-seg v4-seg-wrap">
            {MOSTLY_SPOKEN.map((l) => (
              <button key={l} className={worker.language === l ? "on" : ""} aria-pressed={worker.language === l} onClick={() => void setLang(l)} data-testid={`set-spoken-${l}`}>{SPOKEN_LANG_LABEL[l]}</button>
            ))}
          </div>
        </div>
        <label className="v4-check">
          <input type="checkbox" checked={replyLock} onChange={(e) => { setReplyLock(e.target.checked); writeReplyLock(e.target.checked); }} data-testid="reply-lock" />
          {tr({ en: "Always answer in this language", hi: "Hamesha isi bhasha mein jawaab do", mr: "नेहमी याच भाषेत उत्तर द्या", kn: "ಯಾವಾಗಲೂ ಇದೇ ಭಾಷೆಯಲ್ಲಿ ಉತ್ತರಿಸು", ta: "எப்போதும் இந்த மொழியிலேயே பதில் சொல்", te: "ఎప్పుడూ ఈ భాషలోనే జవాబు ఇవ్వు" })}
        </label>
        <p className="v4-fine">{replyLock
          ? tr({ en: "The app answers only in this language. To change it, choose another here or ask by voice.", hi: "App sirf isi bhasha mein jawaab dega. Badalne ke liye yahan chuniye ya bol kar kahiye.", mr: "ॲप फक्त याच भाषेत उत्तर देईल. बदलायला इथे निवडा किंवा बोलून सांगा.", kn: "ಆ್ಯಪ್ ಇದೇ ಭಾಷೆಯಲ್ಲಿ ಮಾತ್ರ ಉತ್ತರಿಸುತ್ತದೆ. ಬದಲಿಸಲು ಇಲ್ಲಿ ಆರಿಸಿ ಅಥವಾ ಹೇಳಿ.", ta: "ஆப் இந்த மொழியில் மட்டுமே பதில் சொல்லும். மாற்ற இங்கே தேர்ந்தெடுங்கள் அல்லது சொல்லுங்கள்.", te: "యాప్ ఈ భాషలో మాత్రమే జవాబు ఇస్తుంది. మార్చడానికి ఇక్కడ ఎంచుకోండి లేదా చెప్పండి." })
          : tr({ en: "Off: the app answers in the language of your last sentence.", hi: "Band: app aapke pichhle vaakya ki bhasha mein jawaab deta hai.", mr: "बंद: तुमच्या शेवटच्या वाक्याच्या भाषेत ॲप उत्तर देतं.", kn: "ಆಫ್: ನಿಮ್ಮ ಕೊನೆಯ ವಾಕ್ಯದ ಭಾಷೆಯಲ್ಲಿ ಆ್ಯಪ್ ಉತ್ತರಿಸುತ್ತದೆ.", ta: "அணைப்பு: உங்கள் கடைசி வாக்கியத்தின் மொழியில் ஆப் பதில் சொல்லும்.", te: "ఆఫ్: మీ చివరి వాక్యం భాషలో యాప్ జవాబు ఇస్తుంది." })}</p>
      </section>

      {/* 3. Houses (house work) or the people who pay fees: not in shop, repair or expense profiles. */}
      {(enginesOf(worker).has("salary") || enginesOf(worker).has("fees")) && <>
        <p className="v4-group-title">{enginesOf(worker).has("salary") ? t("householdsTitle") : tr(PARTY[primaryOf(worker).party].many)} ({real.length})</p>
        <section className="v4-card">
          {real.map((h) => <HouseholdEditor key={h.id} h={h} />)}
          <AddHouseForm onAdded={() => flash(t("saved"))} />
        </section>
      </>}

      {/* 4. Backup. */}
      <p className="v4-group-title">{t("dataTitle")}</p>
      <section className="v4-card">
        <p className="v4-fine">{t("backupExplain")}</p>
        <div className="v4-btn-row">
          <button className="v4-btn" onClick={() => void download()} data-testid="export"><Icon name="backup" size={18} />{tr({ en: "Save a backup", hi: "Backup banao", mr: "बॅकअप घ्या", kn: "ಬ್ಯಾಕಪ್ ಉಳಿಸಿ", ta: "பேக்கப் சேமி", te: "బ్యాకప్ సేవ్ చేయి" })}</button>
          <label className="v4-btn file-btn">
            <Icon name="arrowDown" size={18} />{tr({ en: "Restore", hi: "Wapas laao", mr: "परत आणा", kn: "ಮರಳಿ ತನ್ನಿ", ta: "மீட்டெடு", te: "తిరిగి తెచ్చు" })}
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
              <li>{restore.plan.services.add} {({ en: "service jobs", hi: "service kaam", mr: "सेवा कामे", kn: "ಸೇವಾ ಕೆಲಸಗಳು", ta: "சேவை வேலைகள்", te: "సేవా పనులు" })[screen]} ({restore.plan.services.keep} {t("alreadyHere")})</li>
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
          {!demo && <button className="v4-btn ghost" onClick={onDemo}><Icon name="sparkle" size={18} />{tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा", kn: "ಡೆಮೊ ಡೈರಿ ನೋಡಿ", ta: "டெமோ டைரியைப் பாருங்கள்", te: "డెమో డైరీ చూడండి" })}</button>}
          {hasDemo && <button className="v4-btn ghost" onClick={() => void removeDemo()}>{t("removeDemo")}</button>}
        </div>
      </section>

      {/* 5. For the team. */}
      <details className="v4-fold">
        <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="wrench" size={19} /></span>{t("advanced")}<Icon name="down" className="chev" /></summary>
        <div className="v4-fold-body">
          <p className="v4-fine">
            Speech recognition: {speechSupported() ? "yes" : "no"} · {SPOKEN_LANGS.map((l) => `${LANG_NAME_EN[l]} voice: ${voiceFor(l)?.name ?? "none"}`).join(" · ")} · {navigator.onLine === false ? "offline" : "online"}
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
