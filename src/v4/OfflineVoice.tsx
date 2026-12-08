// Settings → "Without internet": what the phone can do with no network, and the two ways to make it better.
//  1. Save the app's fixed sentences in Sarvam's natural voice once (paid once, about ₹3–5 a language), so they
//     play from the phone offline instead of the phone's robotic voice.
//  2. In the Android app: download the phone's own offline voice and offline speech-recognition language packs.
import { useEffect, useRef, useState } from "react";
import type { Household, Lang, ScreenLang } from "../lib/types";
import { LANG_NAME_NATIVE, SPOKEN_LANGS } from "../lib/langs";
import { tr } from "../lib/i18n";
import { fixedSentences } from "../lib/offlinevoice";
import { getKeys, offlineVoiceNeeds, saveOfflineVoice, type Keys } from "../lib/upgrades";
import { Echo, isNative } from "../native/echo";
import { Icon } from "./icons";

type PhoneVoice = { lang: string; local: boolean; installed: boolean };
const CODES: ScreenLang[] = [...SPOKEN_LANGS, "en"];

async function phoneVoices(): Promise<PhoneVoice[]> {
  if (isNative()) {
    const { voices } = await Echo.getVoices();
    return voices.map((v) => ({ lang: v.lang, local: v.local, installed: v.installed ?? true }));
  }
  if (typeof speechSynthesis === "undefined") return [];
  return speechSynthesis.getVoices().map((v) => ({ lang: v.lang, local: v.localService, installed: true }));
}

/** An offline voice for this language is on the phone (Marathi may be read by a Hindi one: that counts too). */
export function hasOfflineVoice(voices: PhoneVoice[], l: ScreenLang): boolean {
  const ok = (code: string) => voices.some((v) => v.local && v.installed && v.lang.toLowerCase().replace("_", "-").startsWith(code));
  return ok(l) || (l === "mr" && ok("hi"));
}

export function OfflineVoice({ households, language }: { households: Household[]; language: Lang }) {
  const [lang, setLang] = useState<ScreenLang>(language);
  const [keys, setKeys] = useState<Keys | null>(null);
  const [need, setNeed] = useState<{ total: number; missing: string[]; rupees: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [failed, setFailed] = useState(false);
  const [voices, setVoices] = useState<PhoneVoice[] | null>(null);
  const abort = useRef<AbortController | null>(null);
  const native = isNative();

  const refresh = async (l = lang) => {
    const k = await getKeys();
    setKeys(k);
    const sentences = fixedSentences(l, households);
    if (!k.sarvam) { setNeed({ total: sentences.length, missing: sentences, rupees: 0 }); return; }
    const n = await offlineVoiceNeeds(sentences, l, k);
    setNeed({ total: sentences.length, missing: n.missing, rupees: n.rupees });
  };
  useEffect(() => { setFailed(false); void refresh(lang); }, [lang, households.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!native) return;
    const read = () => void phoneVoices().then(setVoices).catch(() => setVoices([]));
    read();
    // Coming back from Android's download screen: read the voices again.
    const onShow = () => { if (document.visibilityState === "visible") read(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [native]);
  useEffect(() => () => abort.current?.abort(), []);

  const save = async () => {
    if (!keys?.sarvam || !need?.missing.length) return;
    const ac = new AbortController();
    abort.current = ac;
    setFailed(false);
    setProgress({ done: 0, total: need.missing.length });
    const r = await saveOfflineVoice(need.missing, lang, keys, (done, total) => setProgress({ done, total }), ac.signal);
    setProgress(null);
    setFailed(r.failed);
    await refresh();
  };

  const saved = need ? need.total - need.missing.length : 0;
  const online = typeof navigator === "undefined" || navigator.onLine !== false;

  return (
    <section className="v4-card" data-testid="offline-voice">
      <h2 className="v4-card-title">{tr({ en: "Natural voice, saved on the phone", hi: "Asli awaaz, phone mein save", mr: "नैसर्गिक आवाज, फोनमध्ये जतन", kn: "ಸಹಜ ಧ್ವನಿ, ಫೋನಿನಲ್ಲಿ ಉಳಿಸಿದ್ದು", ta: "இயல்பான குரல், போனில் சேமித்தது", te: "సహజ గొంతు, ఫోన్‌లో సేవ్ చేసింది" })}</h2>
      <p className="v4-fine">{tr({
        en: "Fixed sentences (Saved, Shall I save it?, help…) then play in the natural voice even with no internet. Sentences with a new amount or name use the phone's voice.",
        hi: "Tay vaakya (Likh liya, Likh doon?, madad…) bina internet ke bhi asli awaaz mein bolenge. Naye rakam ya naam wale vaakya phone ki awaaz mein.",
        mr: "ठरलेली वाक्यं (लिहून ठेवलं, लिहू का?, मदत…) इंटरनेट नसतानाही नैसर्गिक आवाजात ऐकू येतील. नवी रक्कम किंवा नाव असलेली वाक्यं फोनच्या आवाजात.",
        kn: "ಸ್ಥಿರ ವಾಕ್ಯಗಳು (ಬರೆದುಕೊಂಡೆ, ಬರೆಯಲಾ?, ಸಹಾಯ…) ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದಿದ್ದರೂ ಸಹಜ ಧ್ವನಿಯಲ್ಲಿ ಕೇಳುತ್ತವೆ. ಹೊಸ ಮೊತ್ತ ಅಥವಾ ಹೆಸರಿರುವ ವಾಕ್ಯಗಳು ಫೋನಿನ ಧ್ವನಿಯಲ್ಲಿ.",
        ta: "நிலையான வாக்கியங்கள் (எழுதிக்கொண்டேன், எழுதட்டுமா?, உதவி…) இணையம் இல்லாவிட்டாலும் இயல்பான குரலில் ஒலிக்கும். புதிய தொகை அல்லது பெயர் உள்ள வாக்கியங்கள் போனின் குரலில்.",
        te: "స్థిర వాక్యాలు (రాసుకున్నాను, రాయనా?, సహాయం…) ఇంటర్నెట్ లేకపోయినా సహజ గొంతులో వినిపిస్తాయి. కొత్త మొత్తం లేదా పేరు ఉన్న వాక్యాలు ఫోన్ గొంతులో.",
      })}</p>
      <label className="field">{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}
        <select value={lang} onChange={(e) => setLang(e.target.value as ScreenLang)} data-testid="offline-lang">
          {CODES.map((c) => <option key={c} value={c}>{LANG_NAME_NATIVE[c]}</option>)}
        </select>
      </label>
      {need && (
        <p className="v4-fine" data-testid="offline-count">{tr({
          en: `${saved} of ${need.total} sentences saved`, hi: `${need.total} mein se ${saved} vaakya save`, mr: `${need.total} पैकी ${saved} वाक्यं जतन`,
          kn: `${need.total} ರಲ್ಲಿ ${saved} ವಾಕ್ಯ ಉಳಿಸಲಾಗಿದೆ`, ta: `${need.total} இல் ${saved} வாக்கியங்கள் சேமிக்கப்பட்டன`, te: `${need.total} లో ${saved} వాక్యాలు సేవ్ అయ్యాయి`,
        })}</p>
      )}
      {!keys?.sarvam ? (
        <p className="v4-fine">{tr({ en: "Needs the Sarvam key (above) and internet, once.", hi: "Ek baar Sarvam key (upar) aur internet chahiye.", mr: "एकदा Sarvam key (वर) आणि इंटरनेट लागेल.", kn: "ಒಮ್ಮೆ Sarvam key (ಮೇಲೆ) ಮತ್ತು ಇಂಟರ್ನೆಟ್ ಬೇಕು.", ta: "ஒருமுறை Sarvam key (மேலே) மற்றும் இணையம் தேவை.", te: "ఒకసారి Sarvam key (పైన), ఇంటర్నెట్ కావాలి." })}</p>
      ) : need && need.missing.length === 0 ? (
        <p className="v4-status-ok"><Icon name="check" size={16} /> {tr({ en: "All saved", hi: "Sab save hai", mr: "सगळं जतन आहे", kn: "ಎಲ್ಲಾ ಉಳಿಸಲಾಗಿದೆ", ta: "அனைத்தும் சேமிக்கப்பட்டன", te: "అన్నీ సేవ్ అయ్యాయి" })}</p>
      ) : progress ? (
        <div className="v4-btn-row">
          <span className="v4-fine" data-testid="offline-progress">{progress.done} / {progress.total}…</span>
          <button className="v4-btn" onClick={() => abort.current?.abort()}>{tr({ en: "Stop", hi: "Roko", mr: "थांबवा", kn: "ನಿಲ್ಲಿಸಿ", ta: "நிறுத்து", te: "ఆపు" })}</button>
        </div>
      ) : (
        <button className="v4-btn primary" disabled={!online || !need} onClick={() => void save()} data-testid="offline-save">
          <Icon name="backup" size={18} />
          {tr({ en: `Save for offline · about ₹${need?.rupees ?? 0}`, hi: `Offline ke liye save karo · lagbhag ₹${need?.rupees ?? 0}`, mr: `ऑफलाइनसाठी जतन करा · सुमारे ₹${need?.rupees ?? 0}`, kn: `ಆಫ್‌ಲೈನ್‌ಗಾಗಿ ಉಳಿಸಿ · ಸುಮಾರು ₹${need?.rupees ?? 0}`, ta: `ஆஃப்லைனுக்குச் சேமி · சுமார் ₹${need?.rupees ?? 0}`, te: `ఆఫ్‌లైన్ కోసం సేవ్ చేయి · సుమారు ₹${need?.rupees ?? 0}` })}
        </button>
      )}
      {failed && <p className="v4-status-warn">{tr({ en: "Stopped: check the internet and the Sarvam key.", hi: "Ruk gaya: internet aur Sarvam key dekhiye.", mr: "थांबलं: इंटरनेट आणि Sarvam key तपासा.", kn: "ನಿಂತಿತು: ಇಂಟರ್ನೆಟ್ ಮತ್ತು Sarvam key ನೋಡಿ.", ta: "நின்றது: இணையத்தையும் Sarvam key-யையும் பாருங்கள்.", te: "ఆగింది: ఇంటర్నెట్, Sarvam key చూడండి." })}</p>}

      {native && (
        <>
          <h2 className="v4-card-title" style={{ marginTop: 18 }}>{tr({ en: "Phone voice without internet", hi: "Bina internet phone ki awaaz", mr: "इंटरनेटशिवाय फोनचा आवाज", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಫೋನಿನ ಧ್ವನಿ", ta: "இணையம் இல்லாமல் போனின் குரல்", te: "ఇంటర్నెట్ లేకుండా ఫోన్ గొంతు" })}</h2>
          <ul className="v4-offline-langs" data-testid="phone-voices">
            {CODES.map((c) => {
              const ok = voices ? hasOfflineVoice(voices, c) : null;
              return (
                <li key={c}>
                  <span>{LANG_NAME_NATIVE[c]}</span>
                  <span className={ok ? "v4-status-ok" : "v4-status-warn"}>{ok === null ? "…" : ok
                    ? tr({ en: "Ready", hi: "Taiyaar", mr: "तयार", kn: "ಸಿದ್ಧ", ta: "தயார்", te: "సిద్ధం" })
                    : tr({ en: "Not downloaded", hi: "Download nahi", mr: "डाउनलोड नाही", kn: "ಡೌನ್‌ಲೋಡ್ ಆಗಿಲ್ಲ", ta: "பதிவிறக்கவில்லை", te: "డౌన్‌లోడ్ కాలేదు" })}</span>
                </li>
              );
            })}
          </ul>
          <button className="v4-btn" onClick={() => void Echo.openVoiceSetup({ what: "tts-install" })} data-testid="voice-download">
            <Icon name="speaker" size={18} />{tr({ en: "Download voices", hi: "Awaaz download karo", mr: "आवाज डाउनलोड करा", kn: "ಧ್ವನಿ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ", ta: "குரலைப் பதிவிறக்கு", te: "గొంతు డౌన్‌లోడ్ చేయి" })}
          </button>

          <h2 className="v4-card-title" style={{ marginTop: 18 }}>{tr({ en: "Listening without internet", hi: "Bina internet sunna", mr: "इंटरनेटशिवाय ऐकणं", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಕೇಳುವುದು", ta: "இணையம் இல்லாமல் கேட்பது", te: "ఇంటర్నెట్ లేకుండా వినడం" })}</h2>
          <p className="v4-fine">{tr({
            en: "Download your language under 'Offline speech recognition' (Google). Then the mic works with no internet.",
            hi: "Google ke 'Offline speech recognition' mein apni bhasha download kijiye. Phir bina internet mic chalega.",
            mr: "Google च्या 'Offline speech recognition' मध्ये तुमची भाषा डाउनलोड करा. मग इंटरनेटशिवाय माइक चालेल.",
            kn: "Google ನ 'Offline speech recognition' ನಲ್ಲಿ ನಿಮ್ಮ ಭಾಷೆ ಡೌನ್‌ಲೋಡ್ ಮಾಡಿ. ಆಗ ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಮೈಕ್ ಕೆಲಸ ಮಾಡುತ್ತದೆ.",
            ta: "Google-இன் 'Offline speech recognition'-இல் உங்கள் மொழியைப் பதிவிறக்குங்கள். பிறகு இணையம் இல்லாமல் மைக் வேலை செய்யும்.",
            te: "Google 'Offline speech recognition' లో మీ భాష డౌన్‌లోడ్ చేయండి. అప్పుడు ఇంటర్నెట్ లేకుండా మైక్ పనిచేస్తుంది.",
          })}</p>
          <button className="v4-btn" onClick={() => void Echo.openVoiceSetup({ what: "voice-input" })} data-testid="listen-setup">
            <Icon name="mic" size={18} />{tr({ en: "Open voice settings", hi: "Voice settings kholo", mr: "व्हॉइस सेटिंग्ज उघडा", kn: "ಧ್ವನಿ ಸೆಟ್ಟಿಂಗ್ಸ್ ತೆರೆಯಿರಿ", ta: "குரல் அமைப்புகளைத் திற", te: "వాయిస్ సెట్టింగ్స్ తెరువు" })}
          </button>
        </>
      )}
    </section>
  );
}
