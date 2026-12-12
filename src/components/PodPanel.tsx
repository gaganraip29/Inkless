// "Echo Pod" screen: scan for the Bluetooth LE microphone, connect, and talk through it.
// Hold the pod button, speak, release: the words go into the diary exactly as if spoken to the phone.
import type { ScreenLang } from "../lib/types";
import { useEffect, useRef, useState } from "react";
import { Echo, type PodSpeech, type PodState } from "../native/echo";
import { usePodScan } from "../native/pod";
import { tr } from "../lib/i18n";
import { Icon } from "../v4/icons";

function stateLine(s: PodState): string {
  switch (s.state) {
    case "connected":
      return tr({ en: `Connected to ${s.name ?? "Echo Pod"}`, hi: `${s.name ?? "Echo Pod"} se juda hai`, mr: `${s.name ?? "Echo Pod"} जोडलेला आहे`, kn: `${s.name ?? "Echo Pod"} ಗೆ ಸಂಪರ್ಕವಾಗಿದೆ`, ta: `${s.name ?? "Echo Pod"} இணைக்கப்பட்டது`, te: `${s.name ?? "Echo Pod"} కి కనెక్ట్ అయింది` });
    case "connecting":
      return tr({ en: `Connecting to ${s.name ?? "Echo Pod"}… keep it near the phone`, hi: `${s.name ?? "Echo Pod"} se jud raha hai… phone ke paas rakhiye`, mr: `${s.name ?? "Echo Pod"} जोडत आहे… फोनजवळ ठेवा`, kn: `${s.name ?? "Echo Pod"} ಗೆ ಸಂಪರ್ಕಿಸುತ್ತಿದೆ… ಫೋನಿನ ಹತ್ತಿರ ಇಡಿ`, ta: `${s.name ?? "Echo Pod"} இணைக்கிறது… போன் அருகில் வையுங்கள்`, te: `${s.name ?? "Echo Pod"} కి కనెక్ట్ అవుతోంది… ఫోన్ దగ్గర ఉంచండి` });
    case "scanning":
      return tr({ en: "Looking for Echo Pods nearby…", hi: "Paas ke Echo Pod dhoondh raha hai…", mr: "जवळचे Echo Pod शोधत आहे…", kn: "ಹತ್ತಿರದ Echo Pod ಹುಡುಕುತ್ತಿದೆ…", ta: "அருகிலுள்ள Echo Pod தேடுகிறது…", te: "దగ్గర్లో Echo Pod వెతుకుతోంది…" });
    case "bluetooth-off":
      return tr({ en: "Bluetooth is off. Turn it on to use the pod.", hi: "Bluetooth band hai. Pod ke liye chalu kariye.", mr: "ब्लूटूथ बंद आहे. पॉडसाठी चालू करा.", kn: "Bluetooth ಆಫ್ ಆಗಿದೆ. ಪಾಡ್ ಬಳಸಲು ಆನ್ ಮಾಡಿ.", ta: "Bluetooth ஆஃப் ஆக உள்ளது. பாடைப் பயன்படுத்த ஆன் செய்யுங்கள்.", te: "Bluetooth ఆఫ్ ఉంది. పాడ్ వాడడానికి ఆన్ చేయండి." });
    case "unsupported":
      return tr({ en: "The Echo Pod works in the Android app.", hi: "Echo Pod Android app mein chalta hai.", mr: "Echo Pod Android ॲपमध्ये चालतो.", kn: "Echo Pod Android ಆ್ಯಪ್‌ನಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತದೆ.", ta: "Echo Pod Android ஆப்பில் வேலை செய்யும்.", te: "Echo Pod Android యాప్‌లో పని చేస్తుంది." });
    default:
      return tr({ en: "No pod connected", hi: "Koi pod juda nahi", mr: "कोणताही पॉड जोडलेला नाही", kn: "ಯಾವ ಪಾಡ್ ಸಂಪರ್ಕವಾಗಿಲ್ಲ", ta: "எந்த பாடும் இணைக்கப்படவில்லை", te: "ఏ పాడ్ కనెక్ట్ కాలేదు" });
  }
}

function speechLine(s: PodSpeech | null): string | null {
  if (!s) return null;
  if (s.phase === "listening") return tr({ en: "Pod is listening… speak now", hi: "Pod sun raha hai… boliye", mr: "पॉड ऐकत आहे… बोला", kn: "ಪಾಡ್ ಕೇಳುತ್ತಿದೆ… ಈಗ ಮಾತಾಡಿ", ta: "பாட் கேட்கிறது… இப்போது பேசுங்கள்", te: "పాడ్ వింటోంది… ఇప్పుడు మాట్లాడండి" });
  if (s.phase === "transcribing" || s.phase === "audio") return tr({ en: "Turning pod audio into words…", hi: "Pod ki aawaz likh raha hai…", mr: "पॉडचा आवाज लिहित आहे…", kn: "ಪಾಡ್ ಧ್ವನಿಯನ್ನು ಪದಗಳಾಗಿ ಮಾಡುತ್ತಿದೆ…", ta: "பாட் ஒலியை வார்த்தைகளாக மாற்றுகிறது…", te: "పాడ్ ఆడియోను మాటలుగా మారుస్తోంది…" });
  if (s.phase === "done") return `“${s.text}”`;
  return null;
}

const SCAN_ERRORS: Record<string, Record<ScreenLang, string>> = {
  "not-allowed": { en: "Allow Bluetooth (Nearby devices) and microphone for Mera Hisaab, then scan again.", hi: "Mera Hisaab ko Bluetooth (Nearby devices) aur mic ki anumati dijiye, phir scan kariye.", mr: "Mera Hisaab ला ब्लूटूथ (Nearby devices) आणि माइकची परवानगी द्या, मग पुन्हा शोधा.", kn: "Mera Hisaab ಗೆ Bluetooth (ಹತ್ತಿರದ ಸಾಧನಗಳು) ಮತ್ತು ಮೈಕ್ ಅನುಮತಿ ಕೊಡಿ, ನಂತರ ಮತ್ತೆ ಹುಡುಕಿ.", ta: "Mera Hisaab-க்கு Bluetooth (அருகிலுள்ள சாதனங்கள்) மற்றும் மைக் அனுமதி கொடுங்கள், பிறகு மீண்டும் தேடுங்கள்.", te: "Mera Hisaab కి Bluetooth (దగ్గరి పరికరాలు), మైక్ అనుమతి ఇవ్వండి, తర్వాత మళ్ళీ వెతకండి." },
  "bluetooth-off": { en: "Turn Bluetooth on, then scan again.", hi: "Bluetooth chalu kariye, phir scan kariye.", mr: "ब्लूटूथ चालू करा, मग पुन्हा शोधा.", kn: "Bluetooth ಆನ್ ಮಾಡಿ, ನಂತರ ಮತ್ತೆ ಹುಡುಕಿ.", ta: "Bluetooth ஆன் செய்து, மீண்டும் தேடுங்கள்.", te: "Bluetooth ఆన్ చేసి, మళ్ళీ వెతకండి." },
};

export function PodPanel({ native, state, speech }: { native: boolean; state: PodState; speech: PodSpeech | null }) {
  const { found, error, scan } = usePodScan(native);
  const [talking, setTalking] = useState(false);
  const connected = state.state === "connected";
  const line = speechLine(speech);

  const talk = async () => {
    if (talking) { setTalking(false); await Echo.podStopListen(); return; }
    setTalking(true);
    try { await Echo.podListen({ auto: true }); } catch { setTalking(false); } // stops by itself when she has finished
  };

  // Speaker: replies on the pod, and how loud. The slider sends its value once it stops moving.
  const [volume, setVolume] = useState<number>(state.volume ?? 70);
  const volTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => { if (state.volume != null) setVolume(state.volume); }, [state.volume]);
  const changeVolume = (v: number) => {
    setVolume(v);
    clearTimeout(volTimer.current);
    volTimer.current = setTimeout(() => void Echo.podSettings({ volume: v }).catch(() => undefined), 250);
  };
  // The pod finished listening (released, timed out or transcribed): the button goes back to "Talk".
  useEffect(() => { if (speech && speech.phase !== "listening") setTalking(false); }, [speech]);

  // Pod commands with the screen off: Android's battery saver must leave the app running. null = not known yet.
  const [free, setFree] = useState<boolean | null>(null);
  const checkFree = () => Echo.podBackground().then((r) => { setFree(r.unrestricted); return r.unrestricted; }, () => null);
  useEffect(() => {
    if (!native) return;
    void checkFree();
    const onShow = () => { if (document.visibilityState === "visible") void checkFree(); };
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, [native]);
  const allowFree = async () => {
    await Echo.podAllowBackground().catch(() => undefined);
    // Android's dialog sits over the app: look again every second until she has answered it (or 30 s pass).
    for (let i = 0; i < 30; i++) {
      await new Promise((r) => setTimeout(r, 1_000));
      if (await checkFree()) return;
    }
  };

  return (
    <div className="v4-menu pod-panel" data-testid="pod-panel">
      <h1>{tr({ en: "Echo Pod", hi: "Echo Pod", mr: "Echo Pod", kn: "Echo Pod", ta: "Echo Pod", te: "Echo Pod" })}</h1>
      <p className="v4-fine">
        {tr({
          en: "A small Bluetooth microphone for your wrist or collar. Hold its button, speak, and let go: the words go into your diary.",
          hi: "Kalai ya collar par chhota Bluetooth mic. Button dabaakar boliye aur chhod dijiye: baat diary mein chali jayegi.",
          mr: "मनगटावर किंवा कॉलरवर लावायचा छोटा ब्लूटूथ माइक. बटण दाबून बोला आणि सोडा: तुमचं बोलणं वहीत जाईल.", kn: "ಮಣಿಕಟ್ಟು ಅಥವಾ ಕಾಲರ್‌ಗೆ ಹಾಕುವ ಸಣ್ಣ Bluetooth ಮೈಕ್. ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮಾತಾಡಿ, ನಂತರ ಬಿಡಿ: ಮಾತುಗಳು ಡೈರಿಗೆ ಹೋಗುತ್ತವೆ.", ta: "மணிக்கட்டு அல்லது காலரில் அணியும் சிறிய Bluetooth மைக். பட்டனை அழுத்திப் பிடித்துப் பேசி, பிறகு விடுங்கள்: வார்த்தைகள் டைரிக்குப் போகும்.", te: "మణికట్టుకు లేదా కాలర్‌కు పెట్టుకునే చిన్న Bluetooth మైక్. బటన్ నొక్కి పట్టి మాట్లాడి, తర్వాత వదలండి: మాటలు డైరీలోకి వెళ్తాయి.",
        })}
      </p>

      <section className={`pod-card pod-${state.state}`} data-keep-icon>
        <span className="pod-orb" aria-hidden="true"><Icon name="bluetooth" size={30} /></span>
        <div className="pod-card-main">
          <p className="pod-status" data-testid="pod-status" role="status">
            <span className="pod-dot" aria-hidden /> {stateLine(state)}
          </p>
          {connected && state.battery != null && (
            <p className="pod-battery">
              {state.charging && <Icon name="bolt" size={16} />}
              {tr({ en: "Battery", hi: "Battery", mr: "बॅटरी", kn: "ಬ್ಯಾಟರಿ", ta: "பேட்டரி", te: "బ్యాటరీ" })} {state.battery}%
            </p>
          )}
        </div>
        {connected && state.micFault && <p className="v4-fine pod-wide">{tr({ en: "The pod reports a microphone problem.", hi: "Pod ke mic mein dikkat hai.", mr: "पॉडच्या माइकमध्ये अडचण आहे.", kn: "ಪಾಡ್ ಮೈಕ್‌ನಲ್ಲಿ ತೊಂದರೆ ಇದೆ ಎನ್ನುತ್ತಿದೆ.", ta: "பாட் மைக்கில் பிரச்சனை என்கிறது.", te: "పాడ్ మైక్‌లో సమస్య ఉందని చెబుతోంది." })}</p>}
        {line && <p className="pod-speech pod-wide" data-testid="pod-speech">{line}</p>}

        {native && (
          <div className="pod-actions pod-wide">
            {!connected && (
              <button className="v4-text-btn primary" onClick={() => void scan()} disabled={state.state === "scanning"} data-testid="pod-scan">
                <Icon name="search" size={18} />
                {state.state === "scanning" ? tr({ en: "Scanning…", hi: "Dhoondh raha hai…", mr: "शोधत आहे…", kn: "ಹುಡುಕುತ್ತಿದೆ…", ta: "தேடுகிறது…", te: "వెతుకుతోంది…" }) : tr({ en: "Scan for Echo Pod", hi: "Echo Pod dhoondhiye", mr: "Echo Pod शोधा", kn: "Echo Pod ಹುಡುಕಿ", ta: "Echo Pod தேடு", te: "Echo Pod వెతుకు" })}
              </button>
            )}
            {connected && (
              <>
                <button className="v4-text-btn primary" onClick={() => void talk()} data-testid="pod-talk">
                  <Icon name="mic" size={18} />
                  {talking ? tr({ en: "Done speaking", hi: "Bol liya", mr: "बोलून झालं", kn: "ಮಾತು ಮುಗಿಯಿತು", ta: "பேசி முடிந்தது", te: "మాట్లాడడం అయింది" }) : tr({ en: "Talk through the pod", hi: "Pod se boliye", mr: "पॉडमधून बोला", kn: "ಪಾಡ್ ಮೂಲಕ ಮಾತಾಡಿ", ta: "பாட் வழியாகப் பேசுங்கள்", te: "పాడ్ ద్వారా మాట్లాడండి" })}
                </button>
                <button className="v4-text-btn" onClick={() => void Echo.podFind()}>{tr({ en: "Find my pod (beep)", hi: "Pod dhoondho (beep)", mr: "पॉड शोधा (बीप)", kn: "ನನ್ನ ಪಾಡ್ ಹುಡುಕಿ (ಬೀಪ್)", ta: "என் பாடைக் கண்டுபிடி (பீப்)", te: "నా పాడ్ వెతుకు (బీప్)" })}</button>
              </>
            )}
          </div>
        )}

        {/* Phone in the pocket, screen off: the pod still works once Android's battery saver lets the app run. */}
        {native && free !== null && (free ? (
          <p className="pod-free is-ok pod-wide" data-testid="pod-background">
            <Icon name="check" size={18} />{tr({ en: "Works with the screen off", hi: "Screen band hone par bhi chalega", mr: "स्क्रीन बंद असतानाही चालेल", kn: "ಪರದೆ ಆಫ್ ಆಗಿದ್ದರೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ", ta: "திரை அணைந்திருந்தாலும் வேலை செய்யும்", te: "స్క్రీన్ ఆఫ్‌లో ఉన్నా పనిచేస్తుంది" })}
          </p>
        ) : (
          <div className="pod-free pod-wide" data-testid="pod-background">
            <button className="v4-text-btn" onClick={() => void allowFree()} data-testid="pod-allow-background">
              <Icon name="bolt" size={18} />{tr({ en: "Let it work with the screen off", hi: "Screen band hone par bhi chalne do", mr: "स्क्रीन बंद असतानाही चालू द्या", kn: "ಪರದೆ ಆಫ್ ಆಗಿದ್ದರೂ ಕೆಲಸ ಮಾಡಲು ಬಿಡಿ", ta: "திரை அணைந்திருந்தாலும் வேலை செய்ய விடுங்கள்", te: "స్క్రీన్ ఆఫ్‌లో ఉన్నా పనిచేయనివ్వండి" })}
            </button>
            <small>{tr({ en: "Android asks once: tap Allow.", hi: "Android ek baar poochhega: Allow dabaiye.", mr: "Android एकदा विचारेल: Allow दाबा.", kn: "Android ಒಮ್ಮೆ ಕೇಳುತ್ತದೆ: Allow ಒತ್ತಿ.", ta: "Android ஒரு முறை கேட்கும்: Allow தொடுங்கள்.", te: "Android ఒకసారి అడుగుతుంది: Allow నొక్కండి." })}</small>
          </div>
        ))}
      </section>

      {native && connected && (
        <div className="pod-speaker" data-testid="pod-speaker">
          <label className="pod-switch">
            <input
              type="checkbox"
              checked={state.speakerMode === true}
              onChange={(e) => void Echo.podSettings({ speaker: e.target.checked }).catch(() => undefined)}
              data-testid="pod-speaker-toggle"
            />{" "}
            {tr({ en: "Speak replies on the pod", hi: "Jawab pod se boliye", mr: "उत्तरं पॉडवर ऐकवा", kn: "ಉತ್ತರಗಳನ್ನು ಪಾಡ್‌ನಲ್ಲಿ ಕೇಳಿಸು", ta: "பதில்களை பாடில் ஒலிக்கவும்", te: "జవాబులు పాడ్‌లో వినిపించు" })}
          </label>
          {state.speakerMode && (
            <label className="pod-volume">
              {tr({ en: "Volume", hi: "Aawaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "ஒலி அளவு", te: "శబ్దం" })} {volume}%
              <input type="range" min={10} max={100} step={5} value={volume} onChange={(e) => changeVolume(Number(e.target.value))} data-testid="pod-volume" />
            </label>
          )}
          {state.speakerMode && (
            <button className="v4-text-btn" onClick={() => void Echo.podChime().catch(() => undefined)} data-testid="pod-chime">
              {tr({ en: "Test sound", hi: "Aawaz jaanchiye", mr: "आवाज तपासा", kn: "ಧ್ವನಿ ಪರೀಕ್ಷೆ", ta: "ஒலி சோதனை", te: "శబ్ద పరీక్ష" })}
            </button>
          )}
          {state.firmware != null && state.firmware > 0 && state.firmware < 5 && (
            <p className="v4-fine">{tr({ en: `The pod has old software (v${state.firmware}). Update it to v5 for clean sound and one-press listening.`, hi: `Pod mein purana software hai (v${state.firmware}). Saaf aawaz ke liye v5 daaliye.`, mr: `पॉडमध्ये जुनं सॉफ्टवेअर आहे (v${state.firmware}). स्वच्छ आवाजासाठी v5 टाका.`, kn: `ಪಾಡ್‌ನಲ್ಲಿ ಹಳೆಯ ಸಾಫ್ಟ್‌ವೇರ್ ಇದೆ (v${state.firmware}). ಸ್ಪಷ್ಟ ಧ್ವನಿಗೆ v5 ಹಾಕಿ.`, ta: `பாடில் பழைய மென்பொருள் உள்ளது (v${state.firmware}). தெளிவான ஒலிக்கு v5 போடுங்கள்.`, te: `పాడ్‌లో పాత సాఫ్ట్‌వేర్ ఉంది (v${state.firmware}). స్పష్టమైన శబ్దానికి v5 వేయండి.` })}</p>
          )}
        </div>
      )}

      {native && (
        <div className="pod-actions">
          {(connected || state.state === "connecting" || state.saved) && (
            <button className="v4-text-btn" onClick={() => void Echo.podDisconnect()} data-testid="pod-forget">
              {tr({ en: "Disconnect and forget", hi: "Hataiye", mr: "काढून टाका", kn: "ಸಂಪರ್ಕ ತೆಗೆದು ಮರೆತುಬಿಡಿ", ta: "இணைப்பைத் துண்டித்து மறந்துவிடு", te: "కనెక్షన్ తీసేసి మర్చిపో" })}
            </button>
          )}
        </div>
      )}

      {error && <p className="v4-fine pod-error" role="alert">{tr(SCAN_ERRORS[error] ?? { en: `Scan failed (${error}).`, hi: `Scan nahi hua (${error}).`, mr: `शोध अयशस्वी (${error}).`, kn: `ಹುಡುಕಾಟ ವಿಫಲವಾಯಿತು (${error}).`, ta: `தேடல் தோல்வியடைந்தது (${error}).`, te: `వెతకడం విఫలమైంది (${error}).` })}</p>}

      {!connected && found.length > 0 && (
        <ul className="v4-menu-list pod-found" data-testid="pod-found">
          {found.map((d) => (
            <li key={d.address}>
              <button className="v4-link" onClick={() => void Echo.podConnect({ address: d.address, name: d.name })}>
                <Icon name="mic" size={18} /> {d.name} <span className="v4-fine">· {d.rssi > -60 ? tr({ en: "very close", hi: "bahut paas", mr: "अगदी जवळ", kn: "ತುಂಬಾ ಹತ್ತಿರ", ta: "மிக அருகில்", te: "చాలా దగ్గర" }) : d.rssi > -80 ? tr({ en: "near", hi: "paas", mr: "जवळ", kn: "ಹತ್ತಿರ", ta: "அருகில்", te: "దగ్గర" }) : tr({ en: "far", hi: "door", mr: "दूर", kn: "ದೂರ", ta: "தூரம்", te: "దూరం" })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!connected && state.state !== "scanning" && native && found.length === 0 && !error && (
        <p className="v4-fine">{tr({ en: "Switch the pod on (its light blinks), keep it next to the phone, then scan.", hi: "Pod chalu kariye (light jhapakti hai), phone ke paas rakhiye, phir dhoondhiye.", mr: "पॉड चालू करा (दिवा लुकलुकतो), फोनजवळ ठेवा, मग शोधा.", kn: "ಪಾಡ್ ಆನ್ ಮಾಡಿ (ಅದರ ಲೈಟ್ ಮಿನುಗುತ್ತದೆ), ಫೋನಿನ ಪಕ್ಕ ಇಡಿ, ನಂತರ ಹುಡುಕಿ.", ta: "பாடை ஆன் செய்யுங்கள் (அதன் விளக்கு மின்னும்), போன் அருகில் வைத்து, பிறகு தேடுங்கள்.", te: "పాడ్ ఆన్ చేయండి (దాని లైట్ మెరుస్తుంది), ఫోన్ పక్కన ఉంచి, తర్వాత వెతకండి." })}</p>
      )}

      <h2>{tr({ en: "How to use it", hi: "Kaise use karein", mr: "कसं वापरायचं", kn: "ಹೇಗೆ ಬಳಸುವುದು", ta: "எப்படிப் பயன்படுத்துவது", te: "ఎలా వాడాలి" })}</h2>
      <ul className="v4-fine pod-help">
        <li>{tr({ en: "Hold the pod button and speak, e.g. “Sharma ji, jhaadu-bartan ho gaya”. Let go when done.", hi: "Pod ka button dabaakar boliye, jaise “Sharma ji, jhaadu-bartan ho gaya”. Bolkar chhod dijiye.", mr: "पॉडचं बटण दाबून बोला, उदा. “शर्मा जी, झाडू-भांडी झाली”. बोलून झालं की सोडा.", kn: "ಪಾಡ್ ಬಟನ್ ಒತ್ತಿ ಹಿಡಿದು ಮಾತಾಡಿ, ಉದಾ. “ಶರ್ಮಾ ಮನೆ, ಕಸ ಪಾತ್ರೆ ಆಯ್ತು”. ಮುಗಿದಾಗ ಬಿಡಿ.", ta: "பாட் பட்டனை அழுத்திப் பிடித்துப் பேசுங்கள், எ.கா. “சர்மா வீட்டில் பெருக்கல், பாத்திரம் முடிந்தது”. முடிந்ததும் விடுங்கள்.", te: "పాడ్ బటన్ నొక్కి పట్టి మాట్లాడండి, ఉదా. “శర్మ ఇంట్లో ఊడ్చడం, గిన్నెలు అయ్యాయి”. అయిపోయాక వదలండి." })}</li>
        <li>{tr({ en: "One press: it listens until you stop speaking (1 buzz to start, 2 when done).", hi: "Ek baar dabaiye: aap bolna band karein tab tak sunta hai (shuru par 1 buzz, khatam par 2).", mr: "एकदा दाबा: तुम्ही बोलणं थांबवेपर्यंत ऐकतो (सुरुवातीला 1 कंप, झाल्यावर 2).", kn: "ಒಮ್ಮೆ ಒತ್ತಿ: ನೀವು ಮಾತು ನಿಲ್ಲಿಸುವವರೆಗೆ ಕೇಳುತ್ತದೆ (ಶುರುವಿಗೆ 1 ಕಂಪನ, ಮುಗಿದಾಗ 2).", ta: "ஒரு முறை அழுத்துங்கள்: நீங்கள் பேசி முடிக்கும் வரை கேட்கும் (தொடக்கத்தில் 1 அதிர்வு, முடிந்ததும் 2).", te: "ఒకసారి నొక్కండి: మీరు మాట్లాడడం ఆపేవరకు వింటుంది (మొదట్లో 1 వైబ్రేషన్, అయ్యాక 2)." })}</li>
        <li>{tr({ en: "The app answers on the pod and asks “Sahi hai?”. Just answer: the pod is already listening.", hi: "App pod par jawab deta hai aur “Sahi hai?” poochta hai. Bas jawab dijiye: pod sun raha hota hai.", mr: "ॲप पॉडवर उत्तर देतो आणि “बरोबर आहे का?” विचारतो. फक्त उत्तर द्या: पॉड ऐकत असतो.", kn: "ಆ್ಯಪ್ ಪಾಡ್‌ನಲ್ಲಿ ಉತ್ತರಿಸಿ “ಸರಿನಾ?” ಎಂದು ಕೇಳುತ್ತದೆ. ಸುಮ್ಮನೆ ಉತ್ತರಿಸಿ: ಪಾಡ್ ಕೇಳುತ್ತಿರುತ್ತದೆ.", ta: "ஆப் பாடில் பதில் சொல்லி “சரியா?” என்று கேட்கும். பதில் சொல்லுங்கள்: பாட் ஏற்கனவே கேட்டுக்கொண்டிருக்கும்.", te: "యాప్ పాడ్‌లో జవాబు చెప్పి “సరేనా?” అని అడుగుతుంది. జవాబు చెప్పండి: పాడ్ ఇప్పటికే వింటూ ఉంటుంది." })}</li>
        <li>{tr({ en: "Press twice: hear the last answer again. Press while it talks: it stops.", hi: "Do baar dabaiye: pichhla jawab phir suniye. Bolte waqt dabaiye: chup ho jayega.", mr: "दोनदा दाबा: मागचं उत्तर पुन्हा ऐका. बोलत असताना दाबा: थांबेल.", kn: "ಎರಡು ಸಲ ಒತ್ತಿ: ಕೊನೆಯ ಉತ್ತರ ಮತ್ತೆ ಕೇಳಿ. ಮಾತಾಡುವಾಗ ಒತ್ತಿ: ನಿಲ್ಲುತ್ತದೆ.", ta: "இரண்டு முறை அழுத்துங்கள்: கடைசி பதிலை மீண்டும் கேளுங்கள். பேசும்போது அழுத்தினால்: நின்றுவிடும்.", te: "రెండుసార్లు నొక్కండి: చివరి జవాబు మళ్ళీ వినండి. మాట్లాడుతున్నప్పుడు నొక్కితే: ఆగిపోతుంది." })}</li>
        <li>{tr({ en: "Press three times: replies on the pod speaker on / off. Hold 15 seconds to switch the pod off; press to switch it on.", hi: "Teen baar dabaiye: pod ke speaker par jawab chalu / band. Pod band karne ke liye 15 second dabaaye rakhiye; chalu karne ke liye ek baar dabaiye.", mr: "तीनदा दाबा: पॉडच्या स्पीकरवर उत्तरं चालू / बंद. पॉड बंद करायला 15 सेकंद दाबून ठेवा; चालू करायला एकदा दाबा.", kn: "ಮೂರು ಸಲ ಒತ್ತಿ: ಪಾಡ್ ಸ್ಪೀಕರ್‌ನಲ್ಲಿ ಉತ್ತರ ಆನ್ / ಆಫ್. ಪಾಡ್ ಆಫ್ ಮಾಡಲು 15 ಸೆಕೆಂಡ್ ಒತ್ತಿ ಹಿಡಿಯಿರಿ; ಆನ್ ಮಾಡಲು ಒಮ್ಮೆ ಒತ್ತಿ.", ta: "மூன்று முறை அழுத்துங்கள்: பாட் ஸ்பீக்கரில் பதில் ஆன் / ஆஃப். பாடை அணைக்க 15 விநாடி அழுத்திப் பிடியுங்கள்; இயக்க ஒரு முறை அழுத்துங்கள்.", te: "మూడుసార్లు నొక్కండి: పాడ్ స్పీకర్‌లో జవాబులు ఆన్ / ఆఫ్. పాడ్ ఆపడానికి 15 సెకన్లు నొక్కి పట్టండి; ఆన్ చేయడానికి ఒకసారి నొక్కండి." })}</li>
        <li>{tr({ en: "Phone in your pocket, screen off: the pod still works. If your phone stops it, open Settings > Battery > Mera Hisaab and allow background activity.", hi: "Phone jeb mein, screen band: pod phir bhi chalta hai. Agar phone use rok de, to Settings > Battery > Mera Hisaab mein background activity allow kariye.", mr: "फोन खिशात, स्क्रीन बंद: पॉड तरीही चालतो. फोनने थांबवल्यास Settings > Battery > Mera Hisaab मध्ये background activity allow करा.", kn: "ಫೋನ್ ಜೇಬಿನಲ್ಲಿ, ಪರದೆ ಆಫ್: ಪಾಡ್ ಆದರೂ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಫೋನ್ ನಿಲ್ಲಿಸಿದರೆ Settings > Battery > Mera Hisaab ನಲ್ಲಿ background activity allow ಮಾಡಿ.", ta: "போன் பாக்கெட்டில், திரை அணைந்து: பாட் அப்போதும் வேலை செய்யும். போன் நிறுத்தினால் Settings > Battery > Mera Hisaab-ல் background activity-ஐ allow செய்யுங்கள்.", te: "ఫోన్ జేబులో, స్క్రీన్ ఆఫ్: పాడ్ అయినా పనిచేస్తుంది. ఫోన్ ఆపేస్తే Settings > Battery > Mera Hisaab లో background activity allow చేయండి." })}</li>
        <li>{tr({ en: "The pod reconnects by itself next time you open the app.", hi: "Agli baar app kholne par pod apne aap jud jayega.", mr: "पुढच्या वेळी ॲप उघडल्यावर पॉड आपोआप जोडला जाईल.", kn: "ಮುಂದಿನ ಸಲ ಆ್ಯಪ್ ತೆರೆದಾಗ ಪಾಡ್ ತಾನಾಗಿಯೇ ಸಂಪರ್ಕವಾಗುತ್ತದೆ.", ta: "அடுத்த முறை ஆப்பைத் திறக்கும்போது பாட் தானாக இணையும்.", te: "తర్వాతిసారి యాప్ తెరిచినప్పుడు పాడ్ దానంతట అదే కనెక్ట్ అవుతుంది." })}</li>
      </ul>
    </div>
  );
}
