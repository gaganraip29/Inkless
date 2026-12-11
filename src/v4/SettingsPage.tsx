import { useEffect, useRef, useState } from "react";
import { LANG_NAME_EN, SPOKEN_LANGS } from "../lib/langs";
import { isEmployer, type Household, type ScreenLang, type Worker } from "../lib/types";
import { getMeta, removeDemo, resetAll, saveWorker, setMeta } from "../lib/db";
import { speechSupported, voiceFor } from "../lib/speech";
import { devSarvamKey, getKeys } from "../lib/upgrades";
import { getQuality, setQuality, type Quality } from "../lib/quality";
import { t, tr } from "../lib/i18n";
import { TestVoice } from "../components/TestVoice";
import { AddHouseForm } from "../components/Home";
import { HouseholdEditor } from "../components/Settings";
import { Icon } from "./icons";
import { categoriesOf, categoryOf } from "../lib/categories";
import { cloudConfigured, getSession, maskPhone } from "../lib/cloud";
import { OfflineVoice } from "./OfflineVoice";

/** Settings for her (blueprint Screen 23), in its groups: her name and language, the voice in plain words, her work
 *  and houses, her records (backup on its own page, #/backup), the account.
 *  Keys, cloud mode, costs and test tools are on the helper page (#/helper), linked only at the very bottom. */
export function SettingsPage({ worker, households, onWorker, onDemo, demo }: {
  worker: Worker; households: Household[]; onWorker: (w: Worker) => void; screen: ScreenLang; onScreen: (s: ScreenLang) => void;
  onDemo: () => void; demo: boolean;
}) {
  const [msg, setMsg] = useState("");
  const [active, setActive] = useState<boolean | null>(null);
  const refresh = async () => { setActive(!!(await getKeys()).sarvam); };
  useEffect(() => { void refresh(); }, []);
  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(""), 2500); };

  // Her houses only: never a spending head ("Ration") or someone she pays (blueprint §16.1 #5).
  const houses = households.filter((h) => !h.demo && isEmployer(h) && !h.id.startsWith("spend-"));
  const hasDemo = households.some((h) => h.demo);
  const work = categoriesOf(worker).map((c) => tr(categoryOf(c).name)).join(", ");

  return (
    <div className="v4-page v4-settings" data-testid="settings">
      {msg && <div className="toast" role="status">{msg}</div>}
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" })}</a>
      <h1>{t("settingsTitle")}</h1>


      {/* 1. Her: name and languages (the language page holds every language choice, once). */}
      <p className="v4-group-title">{tr({ en: "You", hi: "Aap", mr: "तुम्ही", kn: "ನೀವು", ta: "நீங்கள்", te: "మీరు" })}</p>
      <section className="v4-card">
        <label className="field">{t("yourName")}
          <input value={worker.name} placeholder="Sunita" onChange={(e) => { const w = { ...worker, name: e.target.value }; onWorker(w); void saveWorker(w); }} data-testid="your-name" />
        </label>
      </section>
      <div className="v4-group">
        <a className="v4-item" href="#/language" data-testid="settings-language">
          <span className="kind-badge tone-muted" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="globe" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}<small>{tr({ en: "Screen, what you speak, answers", hi: "Screen, aap kya bolti hain, jawaab", mr: "पडदा, तुम्ही काय बोलता, उत्तरे", kn: "ಪರದೆ, ನೀವು ಮಾತಾಡುವುದು, ಉತ್ತರಗಳು", ta: "திரை, நீங்கள் பேசுவது, பதில்கள்", te: "స్క్రీన్, మీరు మాట్లాడేది, జవాబులు" })}</small></span>
          <Icon name="right" className="chev" />
        </a>
      </div>

      {/* 2. The voice, in plain words: on or not, and a check. Keys and costs are on the helper page. */}
      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "குரல்", te: "గొంతు" })}</p>
      <section className="v4-card" data-testid="voice-card">
        <div className="v4-voice-status">
          <span className={`kind-badge ${active ? "tone-in" : "tone-muted"}`} style={{ width: 48, height: 48 }} aria-hidden="true"><Icon name={active ? "check" : "speaker"} size={24} /></span>
          <div>
            <strong className={active ? "v4-status-ok" : ""} data-testid="voice-state">
              {active === null ? "…" : active ? tr({ en: "Natural voice is on", hi: "Asli awaaz chalu hai", mr: "नैसर्गिक आवाज चालू आहे", kn: "ಸಹಜ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ", ta: "இயல்பான குரல் இயங்குகிறது", te: "సహజ గొంతు ఆన్‌లో ఉంది" }) : tr({ en: "Using the phone's own voice", hi: "Phone ki apni awaaz chal rahi hai", mr: "फोनचा स्वतःचा आवाज वापरला जात आहे", kn: "ಫೋನಿನದೇ ಧ್ವನಿ ಬಳಸುತ್ತಿದೆ", ta: "போனின் சொந்தக் குரல் பயன்படுகிறது", te: "ఫోన్ సొంత గొంతు వాడుతోంది" })}
            </strong>
            <p className="v4-fine">{active
              ? tr({ en: "Sarvam listens and speaks. Better for Hindi and Marathi.", hi: "Sarvam sunta aur bolta hai. Hindi aur Marathi ke liye behtar.", mr: "Sarvam ऐकतं आणि बोलतं. हिंदी-मराठीसाठी चांगलं.", kn: "Sarvam ಕೇಳುತ್ತದೆ ಮತ್ತು ಮಾತಾಡುತ್ತದೆ. ಭಾರತೀಯ ಭಾಷೆಗಳಿಗೆ ಉತ್ತಮ.", ta: "Sarvam கேட்கும், பேசும். இந்திய மொழிகளுக்குச் சிறந்தது.", te: "Sarvam వింటుంది, మాట్లాడుతుంది. భారతీయ భాషలకు మంచిది." })
              : tr({ en: "The person who set up your phone can turn on the natural voice.", hi: "Jisne phone set kiya, wo asli awaaz chalu kar sakte hain.", mr: "ज्यांनी फोन सेट केला ते नैसर्गिक आवाज चालू करू शकतात.", kn: "ಫೋನ್ ಸಿದ್ಧಪಡಿಸಿದವರು ಸಹಜ ಧ್ವನಿಯನ್ನು ಆನ್ ಮಾಡಬಹುದು.", ta: "போனை அமைத்தவர் இயல்பான குரலை இயக்கலாம்.", te: "ఫోన్ సెట్ చేసినవారు సహజ గొంతును ఆన్ చేయగలరు." })}</p>
          </div>
        </div>
        <div className="field">{t("voiceCheck")}<TestVoice lang={worker.language} /></div>
      </section>

      {/* 3. Work: her kinds of work and her houses. */}
      <p className="v4-group-title">{tr({ en: "Work", hi: "Kaam", mr: "काम", kn: "ಕೆಲಸ", ta: "வேலை", te: "పని" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/work" data-testid="settings-work">
          <span className="kind-badge tone-brand" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="briefcase" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "My work", hi: "Mera kaam", mr: "माझे काम", kn: "ನನ್ನ ಕೆಲಸ", ta: "என் வேலை", te: "నా పని" })}<small>{work}</small></span>
          <Icon name="right" className="chev" />
        </a>
      </div>
      <section className="v4-card">
        <h2 className="v4-card-title">{t("householdsTitle")} ({houses.length})</h2>
        {houses.map((h) => <HouseholdEditor key={h.id} h={h} />)}
        <AddHouseForm onAdded={() => flash(t("saved"))} />
      </section>

      {/* 4. Data: backup and restore on their own page; the demo diary. */}
      <p className="v4-group-title">{tr({ en: "Your records", hi: "Aapke records", mr: "तुमच्या नोंदी", kn: "ನಿಮ್ಮ ದಾಖಲೆಗಳು", ta: "உங்கள் பதிவுகள்", te: "మీ రికార్డులు" })}</p>
      <div className="v4-group">
        <a className="v4-item" href="#/backup" data-testid="settings-backup">
          <span className="kind-badge tone-in" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="backup" size={20} /></span>
          <span className="v4-item-main">{tr({ en: "Backup and restore", hi: "Backup aur wapas laana", mr: "बॅकअप आणि परत आणणे", kn: "ಬ್ಯಾಕಪ್ ಮತ್ತು ಮರಳಿ ತರುವುದು", ta: "பேக்கப் மற்றும் மீட்டெடுப்பு", te: "బ్యాకప్ మరియు తిరిగి తేవడం" })}<small>{tr({ en: "Where your diary is kept, and a copy of it", hi: "Diary kahan hai, aur uski copy", mr: "वही कुठे आहे, आणि तिची प्रत", kn: "ಡೈರಿ ಎಲ್ಲಿದೆ, ಮತ್ತು ಅದರ ಪ್ರತಿ", ta: "டைரி எங்கே, அதன் நகல்", te: "డైరీ ఎక్కడ ఉంది, దాని కాపీ" })}</small></span>
          <Icon name="right" className="chev" />
        </a>
        {!demo && <button className="v4-item" onClick={onDemo} data-testid="settings-demo"><span className="kind-badge tone-owed" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="sparkle" size={20} /></span><span className="v4-item-main">{tr({ en: "Try the demo diary", hi: "Demo diary dekho", mr: "डेमो वही पाहा", kn: "ಡೆಮೊ ಡೈರಿ ನೋಡಿ", ta: "டெமோ டைரியைப் பாருங்கள்", te: "డెమో డైరీ చూడండి" })}<small>{tr({ en: "Sample records; yours are not touched", hi: "Namoone ke records; aapke records nahi badlenge", mr: "नमुना नोंदी; तुमच्या नोंदी बदलणार नाहीत", kn: "ಮಾದರಿ ದಾಖಲೆಗಳು; ನಿಮ್ಮವು ಬದಲಾಗುವುದಿಲ್ಲ", ta: "மாதிரிப் பதிவுகள்; உங்களுடையவை மாறாது", te: "నమూనా రికార్డులు; మీవి మారవు" })}</small></span><Icon name="right" className="chev" /></button>}
        {hasDemo && <button className="v4-item" onClick={() => void removeDemo()}><span className="kind-badge tone-muted" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="trash" size={20} /></span><span className="v4-item-main">{t("removeDemo")}</span></button>}
      </div>

      {/* 5. Account, when this build has one. */}
      {cloudConfigured() && <>
        <p className="v4-group-title">{tr({ en: "Account", hi: "Account", mr: "खाते", kn: "ಖಾತೆ", ta: "கணக்கு", te: "ఖాతా" })}</p>
        <div className="v4-group">
          <a className="v4-item" href="#/account" data-testid="settings-account">
            <span className="kind-badge tone-muted" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="user" size={20} /></span>
            <span className="v4-item-main">{tr({ en: "Account and online copy", hi: "Account aur online copy", mr: "खाते आणि ऑनलाइन प्रत", kn: "ಖಾತೆ ಮತ್ತು ಆನ್‌ಲೈನ್ ಪ್ರತಿ", ta: "கணக்கு மற்றும் ஆன்லைன் நகல்", te: "ఖాతా మరియు ఆన్‌లైన్ కాపీ" })}<small>{getSession() ? maskPhone(getSession()!.phone) : tr({ en: "Not logged in", hi: "Login nahi", mr: "लॉग इन नाही", kn: "ಲಾಗಿನ್ ಆಗಿಲ್ಲ", ta: "உள்நுழையவில்லை", te: "లాగిన్ కాలేదు" })}</small></span>
            <Icon name="right" className="chev" />
          </a>
        </div>
      </>}

      <a className="v4-helper-link" href="#/helper" data-testid="open-helper"><Icon name="wrench" size={16} />{tr({ en: "Advanced (for the person who sets up the phone)", hi: "Advanced (phone set karne walon ke liye)", mr: "प्रगत (फोन सेट करणाऱ्यांसाठी)", kn: "ಸುಧಾರಿತ (ಫೋನ್ ಸಿದ್ಧಪಡಿಸುವವರಿಗೆ)", ta: "மேம்பட்டவை (போனை அமைப்பவருக்கு)", te: "అధునాతనం (ఫోన్ సెట్ చేసేవారికి)" })}</a>
    </div>
  );
}

/** Helper settings (#/helper): for the person who sets up the phone, never on her own Settings page (blueprint §5 Screen 23). */
export function HelperPage({ worker, households }: { worker: Worker; households: Household[] }) {
  const [msg, setMsg] = useState("");
  const [sarvam, setSarvam] = useState("");
  const [saved, setSaved] = useState({ sarvam: "", anthropic: "" });
  const [anthropic, setAnthropic] = useState("");
  const [active, setActive] = useState<boolean | null>(null);
  const [quality, setQualityState] = useState<Quality>(getQuality());
  const [pasteHint, setPasteHint] = useState(false);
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
  const fromEnv = active && !saved.sarvam && !!devSarvamKey();
  const masked = saved.sarvam ? `•••• ${saved.sarvam.slice(-4)}` : "";

  return (
    <div className="v4-page v4-settings" data-testid="helper-settings">
      {msg && <div className="toast" role="status">{msg}</div>}
      <a className="v4-back" href="#/settings"><Icon name="left" size={20} />{t("settingsTitle")}</a>
      <h1>{tr({ en: "Helper settings", hi: "Helper settings", mr: "मदतनीस सेटिंग्ज", kn: "ಸಹಾಯಕರ ಸೆಟ್ಟಿಂಗ್‌ಗಳು", ta: "உதவியாளர் அமைப்புகள்", te: "సహాయకుల సెట్టింగ్‌లు" })}</h1>
      <p className="v4-fine">{tr({ en: "For the person who sets up this phone: the voice service key, its cost, and test tools.", hi: "Phone set karne walon ke liye: awaaz service ki key, uska kharcha, aur test tools.", mr: "फोन सेट करणाऱ्यांसाठी: आवाज सेवेची key, तिचा खर्च आणि चाचणी साधने.", kn: "ಫೋನ್ ಸಿದ್ಧಪಡಿಸುವವರಿಗೆ: ಧ್ವನಿ ಸೇವೆಯ key, ಅದರ ಖರ್ಚು ಮತ್ತು ಪರೀಕ್ಷಾ ಸಾಧನಗಳು.", ta: "போனை அமைப்பவருக்கு: குரல் சேவை key, அதன் செலவு, சோதனைக் கருவிகள்.", te: "ఫోన్ సెట్ చేసేవారికి: గొంతు సేవ key, దాని ఖర్చు, పరీక్ష సాధనాలు." })}</p>

      <p className="v4-group-title">{tr({ en: "Natural voice (Sarvam)", hi: "Asli awaaz (Sarvam)", mr: "नैसर्गिक आवाज (Sarvam)", kn: "ಸಹಜ ಧ್ವನಿ (Sarvam)", ta: "இயல்பான குரல் (Sarvam)", te: "సహజ గొంతు (Sarvam)" })}</p>
      <section className="v4-card" data-testid="helper-voice">
        <div className="v4-voice-status">
          <span className={`kind-badge ${active ? "tone-in" : "tone-owed"}`} style={{ width: 48, height: 48 }} aria-hidden="true"><Icon name={active ? "check" : "speaker"} size={24} /></span>
          <div>
            <strong className={active ? "v4-status-ok" : "v4-status-warn"} data-testid="helper-voice-state">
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
      </section>

      {/* 1b. No internet: natural voice saved on the phone, and the phone's own offline voice and listening. */}
      <p className="v4-group-title">{tr({ en: "Without internet", hi: "Bina internet", mr: "इंटरनेटशिवाय", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ", ta: "இணையம் இல்லாமல்", te: "ఇంటర్నెట్ లేకుండా" })}</p>
      <OfflineVoice households={households} language={worker.language} />

      {/* 5. For the team. */}
      <details className="v4-fold" open>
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
