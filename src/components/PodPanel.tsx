// "Echo Pod" screen: scan for the Bluetooth LE microphone, connect, and talk through it.
// Hold the pod button, speak, release: the words go into the diary exactly as if spoken to the phone.
import { useEffect, useState } from "react";
import { Echo, type PodSpeech, type PodState } from "../native/echo";
import { usePodScan } from "../native/pod";
import { tr } from "../lib/i18n";

function stateLine(s: PodState): string {
  switch (s.state) {
    case "connected":
      return tr({ en: `Connected to ${s.name ?? "Echo Pod"}`, hi: `${s.name ?? "Echo Pod"} se juda hai`, mr: `${s.name ?? "Echo Pod"} जोडलेला आहे` });
    case "connecting":
      return tr({ en: `Connecting to ${s.name ?? "Echo Pod"}… keep it near the phone`, hi: `${s.name ?? "Echo Pod"} se jud raha hai… phone ke paas rakhiye`, mr: `${s.name ?? "Echo Pod"} जोडत आहे… फोनजवळ ठेवा` });
    case "scanning":
      return tr({ en: "Looking for Echo Pods nearby…", hi: "Paas ke Echo Pod dhoondh raha hai…", mr: "जवळचे Echo Pod शोधत आहे…" });
    case "bluetooth-off":
      return tr({ en: "Bluetooth is off. Turn it on to use the pod.", hi: "Bluetooth band hai. Pod ke liye chalu kariye.", mr: "ब्लूटूथ बंद आहे. पॉडसाठी चालू करा." });
    case "unsupported":
      return tr({ en: "The Echo Pod works in the Android app.", hi: "Echo Pod Android app mein chalta hai.", mr: "Echo Pod Android ॲपमध्ये चालतो." });
    default:
      return tr({ en: "No pod connected", hi: "Koi pod juda nahi", mr: "कोणताही पॉड जोडलेला नाही" });
  }
}

function speechLine(s: PodSpeech | null): string | null {
  if (!s) return null;
  if (s.phase === "listening") return tr({ en: "Pod is listening… release the button when done", hi: "Pod sun raha hai… bolkar button chhodiye", mr: "पॉड ऐकत आहे… बोलून झालं की बटण सोडा" });
  if (s.phase === "transcribing") return tr({ en: "Turning pod audio into words…", hi: "Pod ki aawaz likh raha hai…", mr: "पॉडचा आवाज लिहित आहे…" });
  if (s.phase === "done") return `“${s.text}”`;
  return null;
}

const SCAN_ERRORS: Record<string, { en: string; hi: string; mr: string }> = {
  "not-allowed": { en: "Allow Bluetooth (Nearby devices) and microphone for Mera Hisaab, then scan again.", hi: "Mera Hisaab ko Bluetooth (Nearby devices) aur mic ki anumati dijiye, phir scan kariye.", mr: "Mera Hisaab ला ब्लूटूथ (Nearby devices) आणि माइकची परवानगी द्या, मग पुन्हा शोधा." },
  "bluetooth-off": { en: "Turn Bluetooth on, then scan again.", hi: "Bluetooth chalu kariye, phir scan kariye.", mr: "ब्लूटूथ चालू करा, मग पुन्हा शोधा." },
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
      <h1>{tr({ en: "Echo Pod", hi: "Echo Pod", mr: "Echo Pod" })}</h1>
      <p className="v4-fine">
        {tr({
          en: "A small Bluetooth microphone for your wrist or collar. Hold its button, speak, and let go: the words go into your diary.",
          hi: "Kalai ya collar par chhota Bluetooth mic. Button dabaakar boliye aur chhod dijiye: baat diary mein chali jayegi.",
          mr: "मनगटावर किंवा कॉलरवर लावायचा छोटा ब्लूटूथ माइक. बटण दाबून बोला आणि सोडा: तुमचं बोलणं वहीत जाईल.",
        })}
      </p>

      <p className={`pod-status pod-${state.state}`} data-testid="pod-status" role="status">
        <span className="pod-dot" aria-hidden /> {stateLine(state)}
        {connected && state.battery != null && <> · 🔋 {state.battery}%{state.charging ? " ⚡" : ""}</>}
      </p>
      {connected && state.micFault && <p className="v4-fine">{tr({ en: "The pod reports a microphone problem.", hi: "Pod ke mic mein dikkat hai.", mr: "पॉडच्या माइकमध्ये अडचण आहे." })}</p>}
      {line && <p className="pod-speech" data-testid="pod-speech">{line}</p>}

      {native && (
        <div className="pod-actions">
          {!connected && (
            <button className="v4-text-btn primary" onClick={() => void scan()} disabled={state.state === "scanning"} data-testid="pod-scan">
              {state.state === "scanning" ? tr({ en: "Scanning…", hi: "Dhoondh raha hai…", mr: "शोधत आहे…" }) : tr({ en: "Scan for Echo Pod", hi: "Echo Pod dhoondhiye", mr: "Echo Pod शोधा" })}
            </button>
          )}
          {connected && (
            <>
              <button className="v4-text-btn primary" onClick={() => void talk()} data-testid="pod-talk">
                {talking ? tr({ en: "Done speaking", hi: "Bol liya", mr: "बोलून झालं" }) : tr({ en: "Talk through the pod", hi: "Pod se boliye", mr: "पॉडमधून बोला" })}
              </button>
              <button className="v4-text-btn" onClick={() => void Echo.podFind()}>{tr({ en: "Find my pod (beep)", hi: "Pod dhoondho (beep)", mr: "पॉड शोधा (बीप)" })}</button>
            </>
          )}
          {(connected || state.state === "connecting" || state.saved) && (
            <button className="v4-text-btn" onClick={() => void Echo.podDisconnect()} data-testid="pod-forget">
              {tr({ en: "Disconnect and forget", hi: "Hataiye", mr: "काढून टाका" })}
            </button>
          )}
        </div>
      )}

      {error && <p className="v4-fine pod-error" role="alert">{tr(SCAN_ERRORS[error] ?? { en: `Scan failed (${error}).`, hi: `Scan nahi hua (${error}).`, mr: `शोध अयशस्वी (${error}).` })}</p>}

      {!connected && found.length > 0 && (
        <ul className="v4-menu-list pod-found" data-testid="pod-found">
          {found.map((d) => (
            <li key={d.address}>
              <button className="v4-link" onClick={() => void Echo.podConnect({ address: d.address, name: d.name })}>
                🎙️ {d.name} <span className="v4-fine">· {d.rssi > -60 ? tr({ en: "very close", hi: "bahut paas", mr: "अगदी जवळ" }) : d.rssi > -80 ? tr({ en: "near", hi: "paas", mr: "जवळ" }) : tr({ en: "far", hi: "door", mr: "दूर" })}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      {!connected && state.state !== "scanning" && native && found.length === 0 && !error && (
        <p className="v4-fine">{tr({ en: "Switch the pod on (its light blinks), keep it next to the phone, then scan.", hi: "Pod chalu kariye (light jhapakti hai), phone ke paas rakhiye, phir dhoondhiye.", mr: "पॉड चालू करा (दिवा लुकलुकतो), फोनजवळ ठेवा, मग शोधा." })}</p>
      )}

      <h2>{tr({ en: "How to use it", hi: "Kaise use karein", mr: "कसं वापरायचं" })}</h2>
      <ul className="v4-fine pod-help">
        <li>{tr({ en: "Hold the pod button and speak, e.g. “Sharma ji, jhaadu-bartan ho gaya”. Let go when done.", hi: "Pod ka button dabaakar boliye, jaise “Sharma ji, jhaadu-bartan ho gaya”. Bolkar chhod dijiye.", mr: "पॉडचं बटण दाबून बोला, उदा. “शर्मा जी, झाडू-भांडी झाली”. बोलून झालं की सोडा." })}</li>
        <li>{tr({ en: "One click starts listening; another click stops it.", hi: "Ek click se sunna shuru, dusre click se band.", mr: "एक क्लिक ऐकणं सुरू, दुसरा क्लिक बंद." })}</li>
        <li>{tr({ en: "The app answers out loud and asks “Sahi hai?” as usual. Answer through the pod too.", hi: "App bolkar jawab deta hai aur “Sahi hai?” poochta hai. Jawab bhi pod se dijiye.", mr: "ॲप बोलून उत्तर देतो आणि “बरोबर आहे का?” विचारतो. उत्तरही पॉडमधून द्या." })}</li>
        <li>{tr({ en: "The pod reconnects by itself next time you open the app.", hi: "Agli baar app kholne par pod apne aap jud jayega.", mr: "पुढच्या वेळी ॲप उघडल्यावर पॉड आपोआप जोडला जाईल." })}</li>
      </ul>
    </div>
  );
}
