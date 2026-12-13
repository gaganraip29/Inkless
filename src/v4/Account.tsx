// Account: phone number + 6-digit PIN (or Google, on Android), and the cloud copy of the diary. Only shown when the build has a
// Supabase project (cloud.ts). The diary on the phone always works without it.
import { useEffect, useState } from "react";
import { tr } from "../lib/i18n";
import { deleteAccount, getSession, logout, maskPhone, onSession, pinAuth, type AuthError, type Session } from "../lib/cloud";
import { forgetSync } from "../lib/sync";
import { backupNow, lastBackupAt, restoreNow, type BackupFail } from "../lib/cloudBackup";
import { googleAvailable, signInWithGoogle } from "../native/google";
import { Icon } from "./icons";

type Tr6 = Parameters<typeof tr>[0];

const ERR: Record<AuthError, Tr6> = {
  bad_phone: { en: "Enter a 10-digit mobile number.", hi: "10 ank ka mobile number likhiye.", mr: "१० अंकी मोबाईल नंबर लिहा.", kn: "10 ಅಂಕಿಯ ಮೊಬೈಲ್ ನಂಬರ್ ಬರೆಯಿರಿ.", ta: "10 இலக்க மொபைல் எண்ணை எழுதுங்கள்.", te: "10 అంకెల మొబైల్ నంబర్ రాయండి." },
  bad_pin: { en: "The PIN must be 6 digits.", hi: "PIN 6 ank ka hona chahiye.", mr: "PIN ६ अंकी हवा.", kn: "PIN 6 ಅಂಕಿಗಳಿರಬೇಕು.", ta: "PIN 6 இலக்கமாக இருக்க வேண்டும்.", te: "PIN 6 అంకెలు ఉండాలి." },
  weak_pin: { en: "This PIN is too easy to guess. Choose another.", hi: "Yeh PIN aasaani se pata chal jayega. Doosra chuniye.", mr: "हा PIN सहज ओळखता येईल. दुसरा निवडा.", kn: "ಈ PIN ಸುಲಭವಾಗಿ ಊಹಿಸಬಹುದು. ಬೇರೆ ಆರಿಸಿ.", ta: "இந்த PIN எளிதில் ஊகிக்கலாம். வேறு தேர்ந்தெடுங்கள்.", te: "ఈ PIN సులభంగా ఊహించవచ్చు. వేరేది ఎంచుకోండి." },
  exists: { en: "This number already has an account. Log in instead.", hi: "Is number ka account pehle se hai. Login kijiye.", mr: "या नंबरचे खाते आधीच आहे. लॉग इन करा.", kn: "ಈ ನಂಬರಿಗೆ ಈಗಾಗಲೇ ಖಾತೆ ಇದೆ. ಲಾಗಿನ್ ಮಾಡಿ.", ta: "இந்த எண்ணுக்கு ஏற்கனவே கணக்கு உள்ளது. உள்நுழையுங்கள்.", te: "ఈ నంబర్‌కి ఇప్పటికే ఖాతా ఉంది. లాగిన్ అవ్వండి." },
  no_account: { en: "Phone number or PIN is wrong.", hi: "Phone number ya PIN galat hai.", mr: "फोन नंबर किंवा PIN चुकीचा आहे.", kn: "ಫೋನ್ ನಂಬರ್ ಅಥವಾ PIN ತಪ್ಪು.", ta: "போன் எண் அல்லது PIN தவறு.", te: "ఫోన్ నంబర్ లేదా PIN తప్పు." },
  wrong_pin: { en: "Phone number or PIN is wrong.", hi: "Phone number ya PIN galat hai.", mr: "फोन नंबर किंवा PIN चुकीचा आहे.", kn: "ಫೋನ್ ನಂಬರ್ ಅಥವಾ PIN ತಪ್ಪು.", ta: "போன் எண் அல்லது PIN தவறு.", te: "ఫోన్ నంబర్ లేదా PIN తప్పు." },
  locked: { en: "Too many wrong PINs. Try again later.", hi: "Bahut baar galat PIN. Thodi der baad koshish kijiye.", mr: "खूप वेळा चुकीचा PIN. थोड्या वेळाने प्रयत्न करा.", kn: "ತುಂಬಾ ಬಾರಿ ತಪ್ಪು PIN. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.", ta: "பல முறை தவறான PIN. சிறிது நேரம் கழித்து முயலுங்கள்.", te: "చాలాసార్లు తప్పు PIN. కొంత సేపటి తర్వాత ప్రయత్నించండి." },
  network: { en: "No internet. Try again when you are online.", hi: "Internet nahi hai. Online hone par phir koshish kijiye.", mr: "इंटरनेट नाही. ऑनलाइन झाल्यावर पुन्हा प्रयत्न करा.", kn: "ಇಂಟರ್ನೆಟ್ ಇಲ್ಲ. ಆನ್‌ಲೈನ್ ಆದಾಗ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", ta: "இணையம் இல்லை. இணைப்பு வந்ததும் மீண்டும் முயலுங்கள்.", te: "ఇంటర్నెట్ లేదు. ఆన్‌లైన్ అయ్యాక మళ్ళీ ప్రయత్నించండి." },
  server: { en: "The server did not answer. Try again in a while.", hi: "Server ne jawab nahi diya. Thodi der baad koshish kijiye.", mr: "सर्व्हरने उत्तर दिले नाही. थोड्या वेळाने प्रयत्न करा.", kn: "ಸರ್ವರ್ ಉತ್ತರಿಸಲಿಲ್ಲ. ಸ್ವಲ್ಪ ಸಮಯದ ನಂತರ ಪ್ರಯತ್ನಿಸಿ.", ta: "சர்வர் பதில் தரவில்லை. சிறிது நேரம் கழித்து முயலுங்கள்.", te: "సర్వర్ జవాబు ఇవ్వలేదు. కొంత సేపటి తర్వాత ప్రయత్నించండి." },
  not_configured: { en: "Cloud copy is not set up in this app.", hi: "Is app mein cloud copy chalu nahi hai.", mr: "या ॲपमध्ये क्लाउड प्रत सुरू नाही.", kn: "ಈ ಆ್ಯಪ್‌ನಲ್ಲಿ ಕ್ಲೌಡ್ ಪ್ರತಿ ಹೊಂದಿಸಿಲ್ಲ.", ta: "இந்த ஆப்பில் கிளவுட் நகல் அமைக்கப்படவில்லை.", te: "ఈ యాప్‌లో క్లౌడ్ కాపీ సెట్ చేయలేదు." },
};

export const BACKUP_ERR: Record<BackupFail, Tr6> = {
  signed_out: ERR.not_configured,
  demo: { en: "Not saved while the demo diary is open.", hi: "Demo diary khuli hai, abhi save nahi hoga.", mr: "डेमो वही उघडी आहे, आत्ता जतन होणार नाही.", kn: "ಡೆಮೊ ಡೈರಿ ತೆರೆದಿರುವಾಗ ಉಳಿಸುವುದಿಲ್ಲ.", ta: "டெமோ டைரி திறந்திருக்கும்போது சேமிக்காது.", te: "డెమో డైరీ తెరిచి ఉన్నప్పుడు సేవ్ కాదు." },
  other_owner: { en: "This phone's diary belongs to another account. Log in to that account, or delete the diary first.", hi: "Is phone ki diary doosre account ki hai. Usi account se login kijiye.", mr: "या फोनवरची वही दुसऱ्या खात्याची आहे. त्या खात्याने लॉग इन करा.", kn: "ಈ ಫೋನಿನ ಡೈರಿ ಬೇರೆ ಖಾತೆಯದು. ಆ ಖಾತೆಗೆ ಲಾಗಿನ್ ಮಾಡಿ.", ta: "இந்த போனின் டைரி வேறு கணக்கைச் சேர்ந்தது. அந்தக் கணக்கில் உள்நுழையுங்கள்.", te: "ఈ ఫోన్ డైరీ వేరే ఖాతాది. ఆ ఖాతాతో లాగిన్ అవ్వండి." },
  empty: { en: "There is nothing on this phone to back up yet.", hi: "Is phone par abhi backup ke liye kuch nahi hai.", mr: "या फोनवर अजून बॅकअपसाठी काही नाही.", kn: "ಈ ಫೋನಿನಲ್ಲಿ ಬ್ಯಾಕಪ್ ಮಾಡಲು ಇನ್ನೂ ಏನೂ ಇಲ್ಲ.", ta: "இந்த போனில் பேக்கப் எடுக்க இன்னும் எதுவும் இல்லை.", te: "ఈ ఫోన్‌లో బ్యాకప్ చేయడానికి ఇంకా ఏమీ లేదు." },
  newer: { en: "There is already a backup in your account.", hi: "Aapke account mein pehle se backup hai.", mr: "तुमच्या खात्यात आधीच बॅकअप आहे.", kn: "ನಿಮ್ಮ ಖಾತೆಯಲ್ಲಿ ಈಗಾಗಲೇ ಬ್ಯಾಕಪ್ ಇದೆ.", ta: "உங்கள் கணக்கில் ஏற்கனவே பேக்கப் உள்ளது.", te: "మీ ఖాతాలో ఇప్పటికే బ్యాకప్ ఉంది." },
  none: { en: "There is no backup in this account yet.", hi: "Is account mein abhi koi backup nahi hai.", mr: "या खात्यात अजून बॅकअप नाही.", kn: "ಈ ಖಾತೆಯಲ್ಲಿ ಇನ್ನೂ ಬ್ಯಾಕಪ್ ಇಲ್ಲ.", ta: "இந்தக் கணக்கில் இன்னும் பேக்கப் இல்லை.", te: "ఈ ఖాతాలో ఇంకా బ్యాకప్ లేదు." },
  not_set_up: { en: "Backup is not set up on the server yet.", hi: "Server par backup abhi chalu nahi hua hai.", mr: "सर्व्हरवर बॅकअप अजून सुरू नाही.", kn: "ಸರ್ವರ್‌ನಲ್ಲಿ ಬ್ಯಾಕಪ್ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ.", ta: "சர்வரில் பேக்கப் இன்னும் அமைக்கப்படவில்லை.", te: "సర్వర్‌లో బ్యాకప్ ఇంకా సిద్ధం కాలేదు." },
  too_big: { en: "The backup is too large for the server.", hi: "Backup server ke liye bahut bada hai.", mr: "बॅकअप सर्व्हरसाठी खूप मोठा आहे.", kn: "ಬ್ಯಾಕಪ್ ಸರ್ವರ್‌ಗೆ ತುಂಬಾ ದೊಡ್ಡದಾಗಿದೆ.", ta: "பேக்கப் சர்வருக்கு மிகப் பெரியது.", te: "బ్యాకప్ సర్వర్‌కు చాలా పెద్దది." },
  offline: ERR.network,
  server: ERR.server,
};

/** Google's "G", as its sign-in button rules ask. */
const GoogleG = () => (
  <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
);

/** Create an account or log in. */
export function AccountForm({ onDone, startWith = "signup" }: { onDone: (s: Session) => void; startWith?: "signup" | "login" }) {
  const [mode, setMode] = useState<"signup" | "login">(startWith);
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [pin2, setPin2] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string>("");
  const signup = mode === "signup";

  const go = async () => {
    if (busy) return;
    if (signup && pin !== pin2) {
      setErr(tr({ en: "The two PINs are not the same.", hi: "Dono PIN alag hain.", mr: "दोन्ही PIN वेगळे आहेत.", kn: "ಎರಡೂ PIN ಬೇರೆ ಇವೆ.", ta: "இரண்டு PIN-களும் வேறு.", te: "రెండు PINలు వేరుగా ఉన్నాయి." }));
      return;
    }
    setBusy(true);
    setErr("");
    const r = await pinAuth(mode, phone, pin);
    setBusy(false);
    if (r.ok) { onDone(r.session); return; }
    let msg = tr(ERR[r.error]);
    if (r.error === "wrong_pin" && r.triesLeft) msg += ` ${tr({ en: `${r.triesLeft} tries left.`, hi: `${r.triesLeft} koshish baaki.`, mr: `${r.triesLeft} प्रयत्न बाकी.`, kn: `${r.triesLeft} ಪ್ರಯತ್ನ ಬಾಕಿ.`, ta: `${r.triesLeft} முயற்சிகள் மீதம்.`, te: `${r.triesLeft} ప్రయత్నాలు మిగిలాయి.` })}`;
    if (r.error === "locked" && r.retryAfter) msg += ` (${Math.ceil(r.retryAfter / 60)} min)`;
    setErr(msg);
    if (r.error === "exists") setMode("login");
  };

  const google = async () => {
    if (busy) return;
    setBusy(true);
    setErr("");
    const r = await signInWithGoogle();
    setBusy(false);
    if (r.ok) { onDone(r.session); return; }
    if (r.error === "cancelled") setErr(tr({ en: "Google sign-in was not finished. Try again.", hi: "Google login poora nahi hua. Dobara koshish kijiye.", mr: "Google लॉग इन पूर्ण झाले नाही. पुन्हा प्रयत्न करा.", kn: "Google ಲಾಗಿನ್ ಪೂರ್ಣವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", ta: "Google உள்நுழைவு முடியவில்லை. மீண்டும் முயலுங்கள்.", te: "Google లాగిన్ పూర్తి కాలేదు. మళ్ళీ ప్రయత్నించండి." }));
    else if (r.error === "no_account") setErr(tr({ en: "Add a Google account to this phone, then try again.", hi: "Is phone mein Google account jodiye, phir koshish kijiye.", mr: "या फोनवर Google खाते जोडा, मग पुन्हा प्रयत्न करा.", kn: "ಈ ಫೋನಿಗೆ Google ಖಾತೆ ಸೇರಿಸಿ, ನಂತರ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", ta: "இந்த போனில் Google கணக்கைச் சேர்த்து, மீண்டும் முயலுங்கள்.", te: "ఈ ఫోన్‌లో Google ఖాతా జోడించి, మళ్ళీ ప్రయత్నించండి." }));
    else setErr(tr(ERR[r.error]));
  };

  return (
    <form className="v4-account-form" onSubmit={(e) => { e.preventDefault(); void go(); }} data-testid="account-form">
      {googleAvailable() && (
        <>
          <button type="button" className="v4-btn block" onClick={() => void google()} disabled={busy} data-testid="acct-google">
            <GoogleG />{tr({ en: "Continue with Google", hi: "Google se aage badhiye", mr: "Google ने पुढे जा", kn: "Google ಮೂಲಕ ಮುಂದುವರಿಯಿರಿ", ta: "Google மூலம் தொடரவும்", te: "Google తో కొనసాగండి" })}
          </button>
          <p className="v4-fine" style={{ textAlign: "center" }}>{tr({ en: "or use your phone number", hi: "ya apna phone number likhiye", mr: "किंवा तुमचा फोन नंबर वापरा", kn: "ಅಥವಾ ನಿಮ್ಮ ಫೋನ್ ನಂಬರ್ ಬಳಸಿ", ta: "அல்லது உங்கள் போன் எண்ணைப் பயன்படுத்தவும்", te: "లేదా మీ ఫోన్ నంబర్ వాడండి" })}</p>
        </>
      )}
      <div className="v4-seg" role="tablist">
        <button type="button" role="tab" aria-selected={signup} className={signup ? "on" : ""} onClick={() => { setMode("signup"); setErr(""); }} data-testid="acct-signup">
          {tr({ en: "New account", hi: "Naya account", mr: "नवीन खाते", kn: "ಹೊಸ ಖಾತೆ", ta: "புதிய கணக்கு", te: "కొత్త ఖాతా" })}</button>
        <button type="button" role="tab" aria-selected={!signup} className={!signup ? "on" : ""} onClick={() => { setMode("login"); setErr(""); }} data-testid="acct-login">
          {tr({ en: "I have an account", hi: "Mera account hai", mr: "माझे खाते आहे", kn: "ನನ್ನ ಖಾತೆ ಇದೆ", ta: "எனக்குக் கணக்கு உள்ளது", te: "నాకు ఖాతా ఉంది" })}</button>
      </div>
      <label className="house-field">
        <span><Icon name="phone" size={18} /> {tr({ en: "Mobile number", hi: "Mobile number", mr: "मोबाईल नंबर", kn: "ಮೊಬೈಲ್ ನಂಬರ್", ta: "மொபைல் எண்", te: "మొబైల్ నంబర్" })}</span>
        <span className="v4-phone"><b>+91</b><input type="tel" inputMode="numeric" autoComplete="tel-national" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="98765 43210" maxLength={14} data-testid="acct-phone" /></span>
      </label>
      <label className="house-field">
        <span><Icon name="lock" size={18} /> {signup ? tr({ en: "Choose a 6-digit PIN", hi: "6 ank ka PIN chuniye", mr: "६ अंकी PIN निवडा", kn: "6 ಅಂಕಿಯ PIN ಆರಿಸಿ", ta: "6 இலக்க PIN தேர்ந்தெடுங்கள்", te: "6 అంకెల PIN ఎంచుకోండి" }) : tr({ en: "Your 6-digit PIN", hi: "Aapka 6 ank ka PIN", mr: "तुमचा ६ अंकी PIN", kn: "ನಿಮ್ಮ 6 ಅಂಕಿಯ PIN", ta: "உங்கள் 6 இலக்க PIN", te: "మీ 6 అంకెల PIN" })}</span>
        <input type="password" inputMode="numeric" autoComplete={signup ? "new-password" : "current-password"} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="v4-pin" data-testid="acct-pin" />
      </label>
      {signup && (
        <label className="house-field">
          <span>{tr({ en: "PIN again", hi: "PIN dobara", mr: "PIN पुन्हा", kn: "PIN ಮತ್ತೊಮ್ಮೆ", ta: "PIN மீண்டும்", te: "PIN మళ్ళీ" })}</span>
          <input type="password" inputMode="numeric" autoComplete="new-password" value={pin2} onChange={(e) => setPin2(e.target.value.replace(/\D/g, "").slice(0, 6))} maxLength={6} className="v4-pin" data-testid="acct-pin2" />
        </label>
      )}
      {err && <p className="v4-note" role="alert" data-testid="acct-error"><Icon name="info" size={18} />{err}</p>}
      <button className="v4-btn primary block" type="submit" disabled={busy || phone.replace(/\D/g, "").length < 10 || pin.length !== 6} data-testid="acct-go">
        {busy ? "…" : signup ? tr({ en: "Create account", hi: "Account banaiye", mr: "खाते तयार करा", kn: "ಖಾತೆ ಮಾಡಿ", ta: "கணக்கை உருவாக்கு", te: "ఖాతా సృష్టించు" }) : tr({ en: "Log in", hi: "Login", mr: "लॉग इन", kn: "ಲಾಗಿನ್", ta: "உள்நுழை", te: "లాగిన్" })}
      </button>
      {signup && <p className="v4-fine">{tr({ en: "Remember your PIN. If you forget it, a helper can reset it; your diary on this phone is never lost.", hi: "PIN yaad rakhiye. Bhool gayi to madadgaar reset kar sakta hai; phone ki diary kabhi nahi khoti.", mr: "PIN लक्षात ठेवा. विसरलात तर मदतनीस तो बदलू शकतो; फोनवरची वही कधीच हरवत नाही.", kn: "PIN ನೆನಪಿಡಿ. ಮರೆತರೆ ಸಹಾಯಕರು ಬದಲಿಸಬಹುದು; ಫೋನಿನ ಡೈರಿ ಎಂದಿಗೂ ಕಳೆಯುವುದಿಲ್ಲ.", ta: "PIN-ஐ நினைவில் வையுங்கள். மறந்தால் உதவியாளர் மாற்றலாம்; போனில் உள்ள டைரி தொலையாது.", te: "PIN గుర్తుంచుకోండి. మర్చిపోతే సహాయకులు మార్చగలరు; ఫోన్‌లోని డైరీ ఎప్పుడూ పోదు." })}</p>}
    </form>
  );
}

/** More → Account: who is logged in, the last backup, back up, restore, log out, delete the cloud copy. */
export function AccountPage() {
  const [s, setS] = useState<Session | null>(getSession());
  const [at, setAt] = useState<string | null>(null);
  const [msg, setMsg] = useState("");
  const [busy, setBusy] = useState(false);
  const [askDelete, setAskDelete] = useState(false);
  useEffect(() => onSession(setS), []);
  useEffect(() => { void lastBackupAt().then(setAt); }, [s]);

  /** A backup made on another phone, waiting for her word before it is replaced. */
  const [older, setOlder] = useState<string | null>(null);

  const backup = async (replace = false) => {
    setBusy(true);
    setOlder(null);
    setMsg("");
    const r = await backupNow(replace);
    setBusy(false);
    if (r.ok) { setAt(r.at); setMsg(tr({ en: "Saved to the cloud.", hi: "Cloud mein save ho gaya.", mr: "क्लाउडवर जतन झाले.", kn: "ಕ್ಲೌಡ್‌ಗೆ ಉಳಿಸಲಾಗಿದೆ.", ta: "கிளவுடில் சேமிக்கப்பட்டது.", te: "క్లౌడ్‌లో సేవ్ అయింది." })); }
    else if (r.reason === "newer") setOlder(r.at ?? "");
    else setMsg(tr(BACKUP_ERR[r.reason]));
  };

  const restore = async () => {
    setBusy(true);
    setOlder(null);
    setMsg("");
    const r = await restoreNow();
    setBusy(false);
    if (!r.ok) { setMsg(tr(BACKUP_ERR[r.reason])); return; }
    const done = r.added
      ? tr({ en: `Restored ${r.added} entries.`, hi: `${r.added} entry wapas aa gayi.`, mr: `${r.added} नोंदी परत आल्या.`, kn: `${r.added} ನಮೂದುಗಳು ಮರಳಿ ಬಂದವು.`, ta: `${r.added} பதிவுகள் மீட்கப்பட்டன.`, te: `${r.added} ఎంట్రీలు తిరిగి వచ్చాయి.` })
      : tr({ en: "Everything in the backup is already on this phone.", hi: "Backup ka sab kuch pehle se is phone par hai.", mr: "बॅकअपमधलं सगळं आधीच या फोनवर आहे.", kn: "ಬ್ಯಾಕಪ್‌ನಲ್ಲಿರುವುದೆಲ್ಲ ಈಗಾಗಲೇ ಈ ಫೋನಿನಲ್ಲಿದೆ.", ta: "பேக்கப்பில் உள்ள அனைத்தும் ஏற்கனவே இந்த போனில் உள்ளன.", te: "బ్యాకప్‌లోని అన్నీ ఇప్పటికే ఈ ఫోన్‌లో ఉన్నాయి." });
    const left = r.skipped ? " " + tr({ en: `${r.skipped} profile(s) did not fit: a phone keeps 5.`, hi: `${r.skipped} profile nahi aa payi: ek phone mein 5 hi rehti hain.`, mr: `${r.skipped} प्रोफाइल बसली नाही: फोनवर ५ च राहतात.`, kn: `${r.skipped} ಪ್ರೊಫೈಲ್ ಸೇರಲಿಲ್ಲ: ಫೋನಿನಲ್ಲಿ 5 ಮಾತ್ರ.`, ta: `${r.skipped} சுயவிவரம் சேரவில்லை: போனில் 5 மட்டுமே.`, te: `${r.skipped} ప్రొఫైల్ పట్టలేదు: ఫోన్‌లో 5 మాత్రమే.` }) : "";
    setMsg(done + left);
    // The screens read the diary and the profile list again.
    setTimeout(() => window.location.reload(), 2000);
  };

  return (
    <div className="v4-page" data-testid="account-page">
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
      <h1><Icon name="cloud" size={26} /> {tr({ en: "Account and online copy", hi: "Account aur online copy", mr: "खाते आणि ऑनलाइन प्रत", kn: "ಖಾತೆ ಮತ್ತು ಆನ್‌ಲೈನ್ ಪ್ರತಿ", ta: "கணக்கு மற்றும் ஆன்லைன் நகல்", te: "ఖాతా మరియు ఆన్‌లైన్ కాపీ" })}</h1>
      {!s ? (
        <section className="v4-card">
          <p className="v4-fine">{tr({ en: "Keep a safe copy of your diary. If the phone is lost or changed, log in on the new phone and tap Restore backup.", hi: "Diary ki surakshit copy rakhiye. Phone kho jaye ya badle, naye phone par login karke Backup wapas laiye dabaiye.", mr: "वहीची सुरक्षित प्रत ठेवा. फोन हरवला किंवा बदलला तर नवीन फोनवर लॉग इन करून बॅकअप परत आणा दाबा.", kn: "ಡೈರಿಯ ಸುರಕ್ಷಿತ ಪ್ರತಿ ಇಡಿ. ಫೋನ್ ಕಳೆದರೆ ಅಥವಾ ಬದಲಾದರೆ, ಹೊಸ ಫೋನಿನಲ್ಲಿ ಲಾಗಿನ್ ಮಾಡಿ ಬ್ಯಾಕಪ್ ಮರಳಿ ತನ್ನಿ ಒತ್ತಿ.", ta: "டைரியின் பாதுகாப்பான நகலை வையுங்கள். போன் தொலைந்தால் அல்லது மாறினால், புதிய போனில் உள்நுழைந்து பேக்கப்பை மீட்டெடு அழுத்துங்கள்.", te: "డైరీ సురక్షిత కాపీ ఉంచుకోండి. ఫోన్ పోయినా మారినా, కొత్త ఫోన్‌లో లాగిన్ అయ్యి బ్యాకప్ తిరిగి తెండి నొక్కండి." })}</p>
          <AccountForm startWith="login" onDone={() => setMsg("")} />
        </section>
      ) : (
        <>
          <section className="v4-card" data-testid="account-on">
            <div className="v4-row">
              <span className="kind-badge tone-in" style={{ width: 44, height: 44 }} aria-hidden="true"><Icon name="cloud" size={22} /></span>
              <span className="v4-row-main">
                <span className="v4-row-title">{s.phone ? maskPhone(s.phone) : s.email ?? "Google"}</span>
                <span className="v4-row-sub">{at ? `${tr({ en: "Last saved to cloud", hi: "Cloud mein aakhri save", mr: "शेवटचे क्लाउड जतन", kn: "ಕೊನೆಯ ಕ್ಲೌಡ್ ಉಳಿಕೆ", ta: "கடைசி கிளவுட் சேமிப்பு", te: "చివరి క్లౌడ్ సేవ్" })}: ${new Date(at).toLocaleString()}` : tr({ en: "Not saved to cloud yet", hi: "Abhi cloud mein save nahi", mr: "अजून क्लाउडवर जतन नाही", kn: "ಇನ್ನೂ ಕ್ಲೌಡ್‌ಗೆ ಉಳಿಸಿಲ್ಲ", ta: "இன்னும் கிளவுடில் சேமிக்கவில்லை", te: "ఇంకా క్లౌడ్‌లో సేవ్ కాలేదు" })}</span>
              </span>
            </div>
            <div className="v4-btn-row">
              <button className="v4-btn primary" onClick={() => void backup()} disabled={busy} data-testid="sync-now"><Icon name="backup" size={18} />{tr({ en: "Back up now", hi: "Abhi backup lijiye", mr: "आत्ता बॅकअप घ्या", kn: "ಈಗ ಬ್ಯಾಕಪ್ ಮಾಡಿ", ta: "இப்போது பேக்கப் எடு", te: "ఇప్పుడు బ్యాకప్ చేయండి" })}</button>
              <button className="v4-btn" onClick={() => void logout().then(forgetSync)} data-testid="logout"><Icon name="logout" size={18} />{tr({ en: "Log out", hi: "Logout", mr: "लॉग आउट", kn: "ಲಾಗ್ ಔಟ್", ta: "வெளியேறு", te: "లాగ్ అవుట్" })}</button>
            </div>
            <button className="v4-btn block" style={{ marginTop: 10 }} onClick={() => void restore()} disabled={busy} data-testid="restore-backup"><Icon name="backup" size={18} />{tr({ en: "Restore backup", hi: "Backup wapas laiye", mr: "बॅकअप परत आणा", kn: "ಬ್ಯಾಕಪ್ ಮರಳಿ ತನ್ನಿ", ta: "பேக்கப்பை மீட்டெடு", te: "బ్యాకప్ తిరిగి తెండి" })}</button>
            {older !== null && (
              <div className="v4-note" role="alert" data-testid="backup-replace">
                <p>{older
                  ? tr({ en: `There is already a backup from ${new Date(older).toLocaleString()}. Replace it with what is on this phone?`, hi: `${new Date(older).toLocaleString()} ka backup pehle se hai. Ise is phone ke data se badal dein?`, mr: `${new Date(older).toLocaleString()} चा बॅकअप आधीच आहे. या फोनच्या माहितीने बदलू?`, kn: `${new Date(older).toLocaleString()} ರ ಬ್ಯಾಕಪ್ ಈಗಾಗಲೇ ಇದೆ. ಈ ಫೋನಿನ ಮಾಹಿತಿಯಿಂದ ಬದಲಿಸಲೇ?`, ta: `${new Date(older).toLocaleString()} பேக்கப் ஏற்கனவே உள்ளது. இந்த போனில் உள்ளதைக் கொண்டு மாற்றவா?`, te: `${new Date(older).toLocaleString()} బ్యాకప్ ఇప్పటికే ఉంది. ఈ ఫోన్‌లోని వాటితో మార్చాలా?` })
                  : tr(BACKUP_ERR.newer)}</p>
                <div className="v4-btn-row">
                  <button className="v4-btn danger" onClick={() => void backup(true)} disabled={busy} data-testid="backup-replace-yes">{tr({ en: "Yes, replace", hi: "Haan, badal do", mr: "हो, बदला", kn: "ಹೌದು, ಬದಲಿಸಿ", ta: "ஆம், மாற்று", te: "అవును, మార్చండి" })}</button>
                  <button className="v4-btn" onClick={() => setOlder(null)}>{tr({ en: "Cancel", hi: "Rehne do", mr: "रद्द", kn: "ರದ್ದು", ta: "ரத்து", te: "రద్దు" })}</button>
                </div>
              </div>
            )}
            {msg && <p className="v4-fine" role="status" data-testid="sync-msg">{msg}</p>}
            <p className="v4-fine">{tr({ en: "Nothing is uploaded until you tap Back up now.", hi: "Jab tak aap Abhi backup lijiye na dabayein, kuch upload nahi hota.", mr: "तुम्ही बॅकअप दाबेपर्यंत काहीही अपलोड होत नाही.", kn: "ನೀವು ಬ್ಯಾಕಪ್ ಒತ್ತುವವರೆಗೆ ಏನೂ ಅಪ್‌ಲೋಡ್ ಆಗುವುದಿಲ್ಲ.", ta: "நீங்கள் பேக்கப் அழுத்தும் வரை எதுவும் பதிவேற்றப்படாது.", te: "మీరు బ్యాకప్ నొక్కే వరకు ఏదీ అప్‌లోడ్ కాదు." })}</p>
          </section>
          <p className="v4-fine">{s.phone ? tr({ en: "Your diary stays on this phone and works without internet. The cloud copy is kept in India, locked to your number: other users cannot see it.", hi: "Diary isi phone par rehti hai aur bina internet chalti hai. Cloud copy Bharat mein rehti hai, aapke number se bandh: doosre log nahi dekh sakte.", mr: "वही याच फोनवर राहते आणि इंटरनेटशिवाय चालते. क्लाउड प्रत भारतात असते, तुमच्या नंबरशी बांधलेली: इतर लोक पाहू शकत नाहीत.", kn: "ಡೈರಿ ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತದೆ, ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಕ್ಲೌಡ್ ಪ್ರತಿ ಭಾರತದಲ್ಲಿದೆ, ನಿಮ್ಮ ನಂಬರಿಗೆ ಮಾತ್ರ: ಬೇರೆಯವರು ನೋಡಲಾಗದು.", ta: "டைரி இந்த போனிலேயே இருக்கும், இணையம் இல்லாமல் வேலை செய்யும். கிளவுட் நகல் இந்தியாவில் உள்ளது, உங்கள் எண்ணுக்கு மட்டும்: மற்றவர்கள் பார்க்க முடியாது.", te: "డైరీ ఈ ఫోన్‌లోనే ఉంటుంది, ఇంటర్నెట్ లేకుండా పని చేస్తుంది. క్లౌడ్ కాపీ భారతదేశంలో ఉంటుంది, మీ నంబర్‌కే: ఇతరులు చూడలేరు." }) : tr({ en: "Your diary stays on this phone and works without internet. The cloud copy is kept in India, locked to your Google account: other users cannot see it.", hi: "Diary isi phone par rehti hai aur bina internet chalti hai. Cloud copy Bharat mein rehti hai, aapke Google account se bandh: doosre log nahi dekh sakte.", mr: "वही याच फोनवर राहते आणि इंटरनेटशिवाय चालते. क्लाउड प्रत भारतात असते, तुमच्या Google खात्याशी बांधलेली: इतरांना दिसत नाही.", kn: "ಡೈರಿ ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತದೆ ಮತ್ತು ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆ ಕೆಲಸ ಮಾಡುತ್ತದೆ. ಕ್ಲೌಡ್ ಪ್ರತಿ ಭಾರತದಲ್ಲಿದೆ, ನಿಮ್ಮ Google ಖಾತೆಗೆ ಲಾಕ್ ಆಗಿದೆ: ಬೇರೆಯವರು ನೋಡಲಾರರು.", ta: "டைரி இந்த போனிலேயே இருக்கும், இணையம் இல்லாமலும் இயங்கும். கிளவுட் நகல் இந்தியாவில் உள்ளது, உங்கள் Google கணக்குடன் பூட்டப்பட்டது: மற்றவர்கள் பார்க்க முடியாது.", te: "డైరీ ఈ ఫోన్‌లోనే ఉంటుంది, ఇంటర్నెట్ లేకుండా పనిచేస్తుంది. క్లౌడ్ కాపీ భారత్‌లో ఉంటుంది, మీ Google ఖాతాకు లాక్ చేయబడింది: ఇతరులు చూడలేరు." })}</p>
          <details className="v4-fold">
            <summary><span className="kind-badge tone-muted" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name="trash" size={19} /></span>{tr({ en: "Delete my account", hi: "Mera account mitao", mr: "माझे खाते पुसा", kn: "ನನ್ನ ಖಾತೆ ಅಳಿಸಿ", ta: "என் கணக்கை நீக்கு", te: "నా ఖాతా తొలగించు" })}<Icon name="down" className="chev" /></summary>
            <div className="v4-fold-body">
              <p>{tr({ en: "This deletes the account and the cloud copy for ever. The diary on this phone is kept.", hi: "Isse account aur cloud copy hamesha ke liye mit jayegi. Phone ki diary rahegi.", mr: "यामुळे खाते आणि क्लाउड प्रत कायमची पुसली जाईल. फोनवरची वही राहील.", kn: "ಇದು ಖಾತೆ ಮತ್ತು ಕ್ಲೌಡ್ ಪ್ರತಿಯನ್ನು ಶಾಶ್ವತವಾಗಿ ಅಳಿಸುತ್ತದೆ. ಫೋನಿನ ಡೈರಿ ಉಳಿಯುತ್ತದೆ.", ta: "இது கணக்கையும் கிளவுட் நகலையும் நிரந்தரமாக நீக்கும். போனில் உள்ள டைரி இருக்கும்.", te: "ఇది ఖాతాను, క్లౌడ్ కాపీని శాశ్వతంగా తొలగిస్తుంది. ఫోన్‌లోని డైరీ ఉంటుంది." })}</p>
              {!askDelete
                ? <button className="v4-btn danger" onClick={() => setAskDelete(true)} data-testid="delete-account">{tr({ en: "Delete account", hi: "Account mitao", mr: "खाते पुसा", kn: "ಖಾತೆ ಅಳಿಸಿ", ta: "கணக்கை நீக்கு", te: "ఖాతా తొలగించు" })}</button>
                : <div className="v4-btn-row">
                    <button className="v4-btn danger" disabled={busy} data-testid="delete-account-yes" onClick={async () => {
                      setBusy(true);
                      const ok = await deleteAccount();
                      setBusy(false);
                      if (ok) await forgetSync();
                      setMsg(ok ? tr({ en: "Account deleted.", hi: "Account mit gaya.", mr: "खाते पुसले.", kn: "ಖಾತೆ ಅಳಿಸಲಾಗಿದೆ.", ta: "கணக்கு நீக்கப்பட்டது.", te: "ఖాతా తొలగించబడింది." }) : tr(ERR.server));
                    }}>{tr({ en: "Yes, delete for ever", hi: "Haan, hamesha ke liye mitao", mr: "हो, कायमचे पुसा", kn: "ಹೌದು, ಶಾಶ್ವತವಾಗಿ ಅಳಿಸಿ", ta: "ஆம், நிரந்தரமாக நீக்கு", te: "అవును, శాశ్వతంగా తొలగించు" })}</button>
                    <button className="v4-btn" onClick={() => setAskDelete(false)}>{tr({ en: "Cancel", hi: "Rehne do", mr: "रद्द", kn: "ರದ್ದು", ta: "ரத்து", te: "రద్దు" })}</button>
                  </div>}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
