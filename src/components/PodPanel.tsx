// "Echo Pod" screen: scan for the Bluetooth LE microphone, connect, and talk through it.
// Hold the pod button, speak, release: the words go into the diary exactly as if spoken to the phone.
import type { ScreenLang } from "../lib/types";
import { useEffect, useState } from "react";
import { Echo, type PodSpeech, type PodState } from "../native/echo";
import { usePodScan } from "../native/pod";
import { tr } from "../lib/i18n";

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
  if (s.phase === "listening") return tr({ en: "Pod is listening… release the button when done", hi: "Pod sun raha hai… bolkar button chhodiye", mr: "पॉड ऐकत आहे… बोलून झालं की बटण सोडा", kn: "ಪಾಡ್ ಕೇಳುತ್ತಿದೆ… ಮುಗಿದಾಗ ಬಟನ್ ಬಿಡಿ", ta: "பாட் கேட்கிறது… முடிந்ததும் பட்டனை விடுங்கள்", te: "పాడ్ వింటోంది… అయిపోయాక బటన్ వదలండి" });
  if (s.phase === "transcribing") return tr({ en: "Turning pod audio into words…", hi: "Pod ki aawaz likh raha hai…", mr: "पॉडचा आवाज लिहित आहे…", kn: "ಪಾಡ್ ಧ್ವನಿಯನ್ನು ಪದಗಳಾಗಿ ಮಾಡುತ್ತಿದೆ…", ta: "பாட் ஒலியை வார்த்தைகளாக மாற்றுகிறது…", te: "పాడ్ ఆడియోను మాటలుగా మారుస్తోంది…" });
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
    try { await Echo.podListen(); } catch { setTalking(false); }
  };
  // The pod finished listening (released, timed out or transcribed): the button goes back to "Talk".
  useEffect(() => { if (speech && speech.phase !== "listening") setTalking(false); }, [speech]);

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

      <p className={`pod-status pod-${state.state}`} data-testid="pod-status" role="status">
        <span className="pod-dot" aria-hidden /> {stateLine(state)}
        {connected && state.battery != null && <> · 🔋 {state.battery}%{state.charging ? " ⚡" : ""}</>}
      </p>
      {connected && state.micFault && <p className="v4-fine">{tr({ en: "The pod reports a microphone problem.", hi: "Pod ke mic mein dikkat hai.", mr: "पॉडच्या माइकमध्ये अडचण आहे.", kn: "ಪಾಡ್ ಮೈಕ್‌ನಲ್ಲಿ ತೊಂದರೆ ಇದೆ ಎನ್ನುತ್ತಿದೆ.", ta: "பாட் மைக்கில் பிரச்சனை என்கிறது.", te: "పాడ్ మైక్‌లో సమస్య ఉందని చెబుతోంది." })}</p>}
      {line && <p className="pod-speech" data-testid="pod-speech">{line}</p>}

      {native && (
        <div className="pod-actions">
          {!connected && (
            <button className="v4-text-btn primary" onClick={() => void scan()} disabled={state.state === "scanning"} data-testid="pod-scan">
              {state.state === "scanning" ? tr({ en: "Scanning…", hi: "Dhoondh raha hai…", mr: "शोधत आहे…", kn: "ಹುಡುಕುತ್ತಿದೆ…", ta: "தேடுகிறது…", te: "వెతుకుతోంది…" }) : tr({ en: "Scan for Echo Pod", hi: "Echo Pod dhoondhiye", mr: "Echo Pod शोधा", kn: "Echo Pod ಹುಡುಕಿ", ta: "Echo Pod தேடு", te: "Echo Pod వెతుకు" })}
            </button>
          )}
          {connected && (
            <>
              <button className="v4-text-btn primary" onClick={() => void talk()} data-testid="pod-talk">
                {talking ? tr({ en: "Done speaking", hi: "Bol liya", mr: "बोलून झालं", kn: "ಮಾತು ಮುಗಿಯಿತು", ta: "பேசி முடிந்தது", te: "మాట్లాడడం అయింది" }) : tr({ en: "Talk through the pod", hi: "Pod se boliye", mr: "पॉडमधून बोला", kn: "ಪಾಡ್ ಮೂಲಕ ಮಾತಾಡಿ", ta: "பாட் வழியாகப் பேசுங்கள்", te: "పాడ్ ద్వారా మాట్లాడండి" })}
              </button>
              <button className="v4-text-btn" onClick={() => void Echo.podFind()}>{tr({ en: "Find my pod (beep)", hi: "Pod dhoondho (beep)", mr: "पॉड शोधा (बीप)", kn: "ನನ್ನ ಪಾಡ್ ಹುಡುಕಿ (ಬೀಪ್)", ta: "என் பாடைக் கண்டுபிடி (பீப்)", te: "నా పాడ్ వెతుకు (బీప్)" })}</button>
            </>
          )}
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
                🎙️ {d.name} <span className="v4-fine">· {d.rssi > -60 ? tr({ en: "very close", hi: "bahut paas", mr: "अगदी जवळ", kn: "ತುಂಬಾ ಹತ್ತಿರ", ta: "மிக அருகில்", te: "చాలా దగ్గర" }) : d.rssi > -80 ? tr({ en: "near", hi: "paas", mr: "जवळ", kn: "ಹತ್ತಿರ", ta: "அருகில்", te: "దగ్గర" }) : tr({ en: "far", hi: "door", mr: "दूर", kn: "ದೂರ", ta: "தூரம்", te: "దూరం" })}</span>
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
        <li>{tr({ en: "One click starts listening; another click stops it.", hi: "Ek click se sunna shuru, dusre click se band.", mr: "एक क्लिक ऐकणं सुरू, दुसरा क्लिक बंद.", kn: "ಒಂದು ಕ್ಲಿಕ್ ಕೇಳಲು ಶುರು ಮಾಡುತ್ತದೆ; ಇನ್ನೊಂದು ಕ್ಲಿಕ್ ನಿಲ್ಲಿಸುತ್ತದೆ.", ta: "ஒரு கிளிக் கேட்கத் தொடங்கும்; இன்னொரு கிளிக் நிறுத்தும்.", te: "ఒక క్లిక్ వినడం మొదలుపెడుతుంది; ఇంకో క్లిక్ ఆపుతుంది." })}</li>
        <li>{tr({ en: "The app answers out loud and asks “Sahi hai?” as usual. Answer through the pod too.", hi: "App bolkar jawab deta hai aur “Sahi hai?” poochta hai. Jawab bhi pod se dijiye.", mr: "ॲप बोलून उत्तर देतो आणि “बरोबर आहे का?” विचारतो. उत्तरही पॉडमधून द्या.", kn: "ಆ್ಯಪ್ ಜೋರಾಗಿ ಉತ್ತರಿಸಿ ಎಂದಿನಂತೆ “ಸರಿನಾ?” ಎಂದು ಕೇಳುತ್ತದೆ. ಪಾಡ್ ಮೂಲಕವೇ ಉತ್ತರಿಸಿ.", ta: "ஆப் சத்தமாகப் பதில் சொல்லி வழக்கம்போல் “சரியா?” என்று கேட்கும். பாட் வழியாகவே பதில் சொல்லுங்கள்.", te: "యాప్ గట్టిగా జవాబు చెప్పి ఎప్పటిలాగే “సరేనా?” అని అడుగుతుంది. పాడ్ ద్వారానే జవాబు చెప్పండి." })}</li>
        <li>{tr({ en: "The pod reconnects by itself next time you open the app.", hi: "Agli baar app kholne par pod apne aap jud jayega.", mr: "पुढच्या वेळी ॲप उघडल्यावर पॉड आपोआप जोडला जाईल.", kn: "ಮುಂದಿನ ಸಲ ಆ್ಯಪ್ ತೆರೆದಾಗ ಪಾಡ್ ತಾನಾಗಿಯೇ ಸಂಪರ್ಕವಾಗುತ್ತದೆ.", ta: "அடுத்த முறை ஆப்பைத் திறக்கும்போது பாட் தானாக இணையும்.", te: "తర్వాతిసారి యాప్ తెరిచినప్పుడు పాడ్ దానంతట అదే కనెక్ట్ అవుతుంది." })}</li>
      </ul>
    </div>
  );
}
