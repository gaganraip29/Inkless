// Backup and recovery (blueprint Screen 24) and Help (Screen 22's "Help and support"), opened from More and Settings.
import { useEffect, useRef, useState } from "react";
import { exportAll, getMeta, parseBackup, planRestore, restoreBackup, setMeta, type Backup, type RestorePlan } from "../lib/db";
import { cloudConfigured, getSession, maskPhone } from "../lib/cloud";
import { lastSyncAt } from "../lib/sync";
import { categoriesOf, categoryOf } from "../lib/categories";
import { dateLocale } from "../lib/langs";
import { getUi, t, tr } from "../lib/i18n";
import { isEmployer, type Household, type ScreenLang, type Worker } from "../lib/types";
import { householdLabel } from "../lib/phrases";
import { examples } from "./Today";
import { Icon } from "./icons";

type Tr = Record<ScreenLang, string>;
const LAST_FILE = "last_backup_file";

const B = {
  title: { en: "Backup and restore", hi: "Backup aur wapas laana", mr: "बॅकअप आणि परत आणणे", kn: "ಬ್ಯಾಕಪ್ ಮತ್ತು ಮರಳಿ ತರುವುದು", ta: "பேக்கப் மற்றும் மீட்டெடுப்பு", te: "బ్యాకప్ మరియు తిరిగి తేవడం" },
  where: { en: "Where your diary is", hi: "Aapki diary kahan hai", mr: "तुमची वही कुठे आहे", kn: "ನಿಮ್ಮ ಡೈರಿ ಎಲ್ಲಿದೆ", ta: "உங்கள் டைரி எங்கே உள்ளது", te: "మీ డైరీ ఎక్కడ ఉంది" },
  phone: { en: "On this phone", hi: "Isi phone par", mr: "याच फोनवर", kn: "ಈ ಫೋನಿನಲ್ಲಿ", ta: "இந்த போனில்", te: "ఈ ఫోన్‌లో" },
  phoneSub: { en: "Always. It works without internet.", hi: "Hamesha. Bina internet bhi chalti hai.", mr: "नेहमी. इंटरनेटशिवायही चालते.", kn: "ಯಾವಾಗಲೂ. ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆಯೂ ನಡೆಯುತ್ತದೆ.", ta: "எப்போதும். இணையம் இல்லாமலும் இயங்கும்.", te: "ఎప్పుడూ. ఇంటర్నెట్ లేకపోయినా పనిచేస్తుంది." },
  online: { en: "Online copy", hi: "Online copy", mr: "ऑनलाइन प्रत", kn: "ಆನ್‌ಲೈನ್ ಪ್ರತಿ", ta: "ஆன்லைன் நகல்", te: "ఆన్‌లైన్ కాపీ" },
  onlineOff: { en: "None: you are not logged in, so the diary is only on this phone.", hi: "Nahi hai: aap login nahi hain, diary sirf is phone par hai.", mr: "नाही: तुम्ही लॉग इन नाही, वही फक्त याच फोनवर आहे.", kn: "ಇಲ್ಲ: ನೀವು ಲಾಗಿನ್ ಆಗಿಲ್ಲ, ಡೈರಿ ಈ ಫೋನಿನಲ್ಲಿ ಮಾತ್ರ.", ta: "இல்லை: நீங்கள் உள்நுழையவில்லை, டைரி இந்த போனில் மட்டும்.", te: "లేదు: మీరు లాగిన్ కాలేదు, డైరీ ఈ ఫోన్‌లో మాత్రమే." },
  onlineNever: { en: "Logged in, not saved online yet.", hi: "Login hai, abhi online save nahi hua.", mr: "लॉग इन आहे, अजून ऑनलाइन जतन झाले नाही.", kn: "ಲಾಗಿನ್ ಆಗಿದೆ, ಇನ್ನೂ ಆನ್‌ಲೈನ್ ಉಳಿಸಿಲ್ಲ.", ta: "உள்நுழைந்துள்ளீர்கள், இன்னும் ஆன்லைனில் சேமிக்கவில்லை.", te: "లాగిన్ అయ్యారు, ఇంకా ఆన్‌లైన్‌లో సేవ్ కాలేదు." },
  onlineAt: { en: "Last saved online", hi: "Online aakhri baar save", mr: "शेवटचे ऑनलाइन जतन", kn: "ಕೊನೆಯ ಆನ್‌ಲೈನ್ ಉಳಿಕೆ", ta: "கடைசியாக ஆன்லைனில் சேமித்தது", te: "చివరిగా ఆన్‌లైన్‌లో సేవ్" },
  account: { en: "Account and online copy", hi: "Account aur online copy", mr: "खाते आणि ऑनलाइन प्रत", kn: "ಖಾತೆ ಮತ್ತು ಆನ್‌ಲೈನ್ ಪ್ರತಿ", ta: "கணக்கு மற்றும் ஆன்லைன் நகல்", te: "ఖాతా మరియు ఆన్‌లైన్ కాపీ" },
  file: { en: "Backup file", hi: "Backup file", mr: "बॅकअप फाइल", kn: "ಬ್ಯಾಕಪ್ ಫೈಲ್", ta: "பேக்கப் கோப்பு", te: "బ్యాకప్ ఫైల్" },
  fileWhat: { en: "One file with all your records: people, work, udhaar and money. No passwords or settings.", hi: "Ek file mein aapke saare records: log, kaam, udhaar aur paise. Koi password ya setting nahi.", mr: "एका फाइलमध्ये तुमच्या सगळ्या नोंदी: लोक, काम, उधारी आणि पैसे. पासवर्ड किंवा सेटिंग नाही.", kn: "ಒಂದು ಫೈಲ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಎಲ್ಲಾ ದಾಖಲೆಗಳು: ಜನ, ಕೆಲಸ, ಸಾಲ ಮತ್ತು ಹಣ. ಪಾಸ್‌ವರ್ಡ್ ಅಥವಾ ಸೆಟ್ಟಿಂಗ್ ಇಲ್ಲ.", ta: "ஒரே கோப்பில் உங்கள் எல்லாப் பதிவுகளும்: ஆட்கள், வேலை, கடன், பணம். கடவுச்சொல் அல்லது அமைப்பு இல்லை.", te: "ఒకే ఫైల్‌లో మీ అన్ని రికార్డులు: మనుషులు, పని, అప్పు, డబ్బు. పాస్‌వర్డ్ లేదా సెట్టింగ్ లేదు." },
  keepIt: { en: "Keep the file somewhere safe off this phone, for example send it to yourself on WhatsApp.", hi: "File ko is phone ke bahar kahin surakshit rakhiye, jaise khud ko WhatsApp par bhej dijiye.", mr: "फाइल या फोनबाहेर सुरक्षित ठेवा, उदा. स्वतःला WhatsApp वर पाठवा.", kn: "ಫೈಲ್ ಅನ್ನು ಈ ಫೋನಿನ ಹೊರಗೆ ಸುರಕ್ಷಿತವಾಗಿ ಇಡಿ, ಉದಾ. ನಿಮಗೇ WhatsApp ನಲ್ಲಿ ಕಳುಹಿಸಿ.", ta: "கோப்பை இந்த போனுக்கு வெளியே பாதுகாப்பாக வையுங்கள், உதா. உங்களுக்கே WhatsApp-இல் அனுப்புங்கள்.", te: "ఫైల్‌ను ఈ ఫోన్ బయట సురక్షితంగా ఉంచండి, ఉదా. మీకే WhatsApp లో పంపుకోండి." },
  lastFile: { en: "Last backup file made", hi: "Aakhri backup file bani", mr: "शेवटची बॅकअप फाइल बनली", kn: "ಕೊನೆಯ ಬ್ಯಾಕಪ್ ಫೈಲ್ ಮಾಡಿದ್ದು", ta: "கடைசி பேக்கப் கோப்பு உருவானது", te: "చివరి బ్యాకప్ ఫైల్ తయారైంది" },
  noFile: { en: "No backup file made on this phone yet.", hi: "Is phone par abhi tak koi backup file nahi bani.", mr: "या फोनवर अजून बॅकअप फाइल बनली नाही.", kn: "ಈ ಫೋನಿನಲ್ಲಿ ಇನ್ನೂ ಬ್ಯಾಕಪ್ ಫೈಲ್ ಮಾಡಿಲ್ಲ.", ta: "இந்த போனில் இன்னும் பேக்கப் கோப்பு உருவாக்கவில்லை.", te: "ఈ ఫోన్‌లో ఇంకా బ్యాకప్ ఫైల్ తయారు కాలేదు." },
  make: { en: "Make a backup file now", hi: "Abhi backup file banao", mr: "आत्ता बॅकअप फाइल बनवा", kn: "ಈಗ ಬ್ಯಾಕಪ್ ಫೈಲ್ ಮಾಡಿ", ta: "இப்போது பேக்கப் கோப்பு உருவாக்கு", te: "ఇప్పుడు బ్యాకప్ ఫైల్ తయారు చేయి" },
  made: { en: "The file is ready. Check your downloads, then keep it safe.", hi: "File taiyaar hai. Downloads mein dekhiye, phir surakshit rakhiye.", mr: "फाइल तयार आहे. डाउनलोड्स मध्ये पाहा, मग सुरक्षित ठेवा.", kn: "ಫೈಲ್ ಸಿದ್ಧವಾಗಿದೆ. ಡೌನ್‌ಲೋಡ್ಸ್‌ನಲ್ಲಿ ನೋಡಿ, ನಂತರ ಸುರಕ್ಷಿತವಾಗಿ ಇಡಿ.", ta: "கோப்பு தயார். பதிவிறக்கங்களில் பார்த்து, பாதுகாப்பாக வையுங்கள்.", te: "ఫైల్ సిద్ధంగా ఉంది. డౌన్‌లోడ్స్‌లో చూసి, సురక్షితంగా ఉంచండి." },
  makeFailed: { en: "The backup file could not be made. Nothing was lost. Try again.", hi: "Backup file nahi ban payi. Kuch nahi gaya. Phir koshish kijiye.", mr: "बॅकअप फाइल बनली नाही. काही गेले नाही. पुन्हा प्रयत्न करा.", kn: "ಬ್ಯಾಕಪ್ ಫೈಲ್ ಮಾಡಲಾಗಲಿಲ್ಲ. ಏನೂ ಕಳೆದಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.", ta: "பேக்கப் கோப்பு உருவாகவில்லை. எதுவும் இழக்கவில்லை. மீண்டும் முயலுங்கள்.", te: "బ్యాకప్ ఫైల్ తయారు కాలేదు. ఏదీ పోలేదు. మళ్ళీ ప్రయత్నించండి." },
  retry: { en: "Try again", hi: "Phir koshish karo", mr: "पुन्हा प्रयत्न करा", kn: "ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ", ta: "மீண்டும் முயல்", te: "మళ్ళీ ప్రయత్నించు" },
  restoreTitle: { en: "Bring back from a file", hi: "File se wapas laao", mr: "फाइलमधून परत आणा", kn: "ಫೈಲ್‌ನಿಂದ ಮರಳಿ ತನ್ನಿ", ta: "கோப்பிலிருந்து மீட்டெடு", te: "ఫైల్ నుండి తిరిగి తెచ్చు" },
  restoreWhat: { en: "Pick a backup file. You will see what it adds before anything changes. Nothing already here is removed.", hi: "Backup file chuniye. Kuch badalne se pehle dikhega ki kya judega. Jo yahan hai wo nahi hatega.", mr: "बॅकअप फाइल निवडा. काही बदलण्याआधी काय जोडले जाईल ते दिसेल. इथले काही काढले जाणार नाही.", kn: "ಬ್ಯಾಕಪ್ ಫೈಲ್ ಆರಿಸಿ. ಏನಾದರೂ ಬದಲಾಗುವ ಮೊದಲು ಏನು ಸೇರುತ್ತದೆ ಎಂದು ಕಾಣುತ್ತದೆ. ಇಲ್ಲಿರುವುದು ಅಳಿಸುವುದಿಲ್ಲ.", ta: "பேக்கப் கோப்பைத் தேர்ந்தெடுங்கள். எதுவும் மாறும் முன் என்ன சேரும் என்று தெரியும். இங்குள்ளது நீக்கப்படாது.", te: "బ్యాకప్ ఫైల్ ఎంచుకోండి. ఏదైనా మారే ముందు ఏమి చేరుతుందో కనిపిస్తుంది. ఇక్కడ ఉన్నది తీసివేయబడదు." },
  pick: { en: "Choose backup file", hi: "Backup file chuno", mr: "बॅकअप फाइल निवडा", kn: "ಬ್ಯಾಕಪ್ ಫೈಲ್ ಆರಿಸಿ", ta: "பேக்கப் கோப்பைத் தேர்ந்தெடு", te: "బ్యాకప్ ఫైల్ ఎంచుకో" },
  jobs: { en: "udhaar, jobs and sales", hi: "udhaar, kaam aur bikri", mr: "उधारी, कामे आणि विक्री", kn: "ಸಾಲ, ಕೆಲಸ ಮತ್ತು ಮಾರಾಟ", ta: "கடன், வேலை, விற்பனை", te: "అప్పు, పనులు, అమ్మకాలు" },
  money: { en: "money in and out", hi: "paise aaye-gaye", mr: "आलेले-गेलेले पैसे", kn: "ಬಂದ-ಹೋದ ಹಣ", ta: "வந்த-போன பணம்", te: "వచ్చిన-వెళ్ళిన డబ్బు" },
} satisfies Record<string, Tr>;

const stamp = (at: string) => new Date(at).toLocaleString(dateLocale(getUi()), { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

/** #/backup: where the diary is kept, the backup file, the online copy, and restoring, each said separately and honestly. */
export function BackupPage() {
  const [lastFile, setLastFile] = useState<string | null>(null);
  const [online, setOnline] = useState<string | null>(null);
  const [made, setMade] = useState<"ok" | "failed" | null>(null);
  const [busy, setBusy] = useState(false);
  const [restore, setRestore] = useState<{ backup: Backup; plan: RestorePlan; name: string } | null>(null);
  const [restoreMsg, setRestoreMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const session = getSession();
  const cloud = cloudConfigured();
  useEffect(() => { void getMeta<string | null>(LAST_FILE, null).then(setLastFile); }, []);
  useEffect(() => { if (session) void lastSyncAt().then(setOnline); }, [session]);

  // The file is handed to the browser to save; what is recorded is that it was made, not that it is safe somewhere.
  const make = async () => {
    setBusy(true); setMade(null);
    try {
      const blob = new Blob([await exportAll()], { type: "application/json" });
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob);
      a.download = `mera-hisaab-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
      const at = new Date().toISOString();
      await setMeta(LAST_FILE, at);
      setLastFile(at); setMade("ok");
    } catch { setMade("failed"); }
    finally { setBusy(false); }
  };
  const pickFile = async (f: File | undefined) => {
    setRestore(null); setRestoreMsg(null);
    if (!f) return;
    const check = parseBackup(await f.text());
    if (!check.ok) { setRestoreMsg({ ok: false, text: t("restoreBad") }); return; }
    setRestore({ backup: check.backup, plan: await planRestore(check.backup), name: f.name });
  };
  const doRestore = async () => {
    if (!restore) return;
    try { await restoreBackup(restore.backup); setRestore(null); setRestoreMsg({ ok: true, text: t("restoreDone") }); }
    catch { setRestoreMsg({ ok: false, text: t("restoreFailed") }); }
    if (fileRef.current) fileRef.current.value = "";
  };

  return (
    <div className="v4-page" data-testid="backup-page">
      <a className="v4-back" href="#/settings"><Icon name="left" size={20} />{t("settingsTitle")}</a>
      <h1 className="v4-h1-icon"><Icon name="backup" size={26} />{tr(B.title)}</h1>

      <p className="v4-group-title">{tr(B.where)}</p>
      <div className="v4-group" data-testid="backup-where">
        <div className="v4-item static">
          <span className="kind-badge tone-in" style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="phone" size={20} /></span>
          <span className="v4-item-main">{tr(B.phone)}<small>{tr(B.phoneSub)}</small></span>
        </div>
        {cloud && (
          <a className="v4-item" href="#/account" data-testid="backup-online">
            <span className={`kind-badge ${session && online ? "tone-in" : "tone-owed"}`} style={{ width: 40, height: 40 }} aria-hidden="true"><Icon name="cloud" size={20} /></span>
            <span className="v4-item-main">{tr(B.online)}
              <small className={session && online ? "v4-status-ok" : "v4-status-warn"}>
                {!session ? tr(B.onlineOff) : online ? `${maskPhone(session.phone)} · ${tr(B.onlineAt)}: ${stamp(online)}` : tr(B.onlineNever)}
              </small>
            </span>
            <Icon name="right" className="chev" />
          </a>
        )}
      </div>

      <p className="v4-group-title">{tr(B.file)}</p>
      <section className="v4-card">
        <p className="v4-fine">{tr(B.fileWhat)}</p>
        <p className="v4-backup-last" data-testid="backup-last">
          <Icon name="clock" size={18} />{lastFile ? `${tr(B.lastFile)}: ${stamp(lastFile)}` : tr(B.noFile)}
        </p>
        <button className="v4-btn primary block" onClick={() => void make()} disabled={busy} data-testid="export"><Icon name="backup" size={18} />{tr(B.make)}</button>
        {made === "ok" && <p className="v4-note" role="status" data-testid="backup-made"><Icon name="check" size={18} /><span className="v4-note-text">{tr(B.made)}</span></p>}
        {made === "failed" && (
          <p className="v4-note warn" role="alert" data-testid="backup-failed"><Icon name="info" size={18} /><span className="v4-note-text">{tr(B.makeFailed)}</span>
            <button className="v4-link" onClick={() => void make()}>{tr(B.retry)}</button></p>
        )}
        <p className="v4-fine">{tr(B.keepIt)}</p>
      </section>

      <p className="v4-group-title">{tr(B.restoreTitle)}</p>
      <section className="v4-card">
        <p className="v4-fine">{tr(B.restoreWhat)}</p>
        <label className="v4-btn block file-btn">
          <Icon name="arrowDown" size={18} />{tr(B.pick)}
          <input ref={fileRef} type="file" accept="application/json,.json" onChange={(e) => void pickFile(e.target.files?.[0])} data-testid="restore-file" />
        </label>
        {restoreMsg && <p className={`v4-note ${restoreMsg.ok ? "" : "warn"}`} role={restoreMsg.ok ? "status" : "alert"} data-testid={restoreMsg.ok ? "restore-done" : "restore-error"}><Icon name={restoreMsg.ok ? "check" : "info"} size={18} /><span className="v4-note-text">{restoreMsg.text}</span></p>}
        {restore && (
          <div className="restore-plan" data-testid="restore-plan">
            <p><b>{restore.name}</b>{restore.backup.exported_at ? ` · ${stamp(restore.backup.exported_at)}` : ""}</p>
            <p>{t("restoreWill")}</p>
            <ul>
              <li>{restore.plan.households.add} {t("housesN")} ({restore.plan.households.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.entries.add} {t("entriesN")} ({restore.plan.entries.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.services.add} {tr(B.jobs)} ({restore.plan.services.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.payments.add} {t("paymentsN")} ({restore.plan.payments.keep} {t("alreadyHere")})</li>
              <li>{restore.plan.ledger.add} {tr(B.money)} ({restore.plan.ledger.keep} {t("alreadyHere")})</li>
            </ul>
            <p className="v4-fine">{t("restoreKeep")}</p>
            <div className="v4-btn-row">
              <button className="v4-btn primary" onClick={() => void doRestore()} data-testid="restore-go">{t("restoreGo")}</button>
              <button className="v4-btn" onClick={() => setRestore(null)}>{t("cancel")}</button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

const H = {
  title: { en: "Help", hi: "Madad", mr: "मदत", kn: "ಸಹಾಯ", ta: "உதவி", te: "సహాయం" },
  write: { en: "Writing something down", hi: "Kuch likhna ho to", mr: "काही लिहायचे असेल तर", kn: "ಏನಾದರೂ ಬರೆಯಬೇಕಾದರೆ", ta: "ஏதாவது எழுத வேண்டுமானால்", te: "ఏదైనా రాయాలంటే" },
  writeHow: { en: "Tap the big mic and say it the way you would tell a person. The app reads it back; it is saved only when you say yes.", hi: "Bada mic dabaiye aur waise boliye jaise kisi insaan ko batate hain. App sunakar poochhega; aapke haan kehne par hi save hoga.", mr: "मोठा माइक दाबा आणि माणसाला सांगता तसे बोला. ॲप वाचून विचारेल; तुम्ही हो म्हटल्यावरच जतन होईल.", kn: "ದೊಡ್ಡ ಮೈಕ್ ಒತ್ತಿ, ಒಬ್ಬ ವ್ಯಕ್ತಿಗೆ ಹೇಳುವಂತೆ ಹೇಳಿ. ಆ್ಯಪ್ ಓದಿ ಕೇಳುತ್ತದೆ; ನೀವು ಹೌದು ಎಂದಾಗ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ.", ta: "பெரிய மைக்கைத் தொட்டு, ஒருவரிடம் சொல்வது போல் சொல்லுங்கள். ஆப் படித்துக் கேட்கும்; நீங்கள் ஆம் சொன்னால் மட்டுமே சேமிக்கப்படும்.", te: "పెద్ద మైక్ నొక్కి, ఒక మనిషికి చెప్పినట్టు చెప్పండి. యాప్ చదివి అడుగుతుంది; మీరు అవును అంటేనే సేవ్ అవుతుంది." },
  ask: { en: "Asking about money", hi: "Hisaab poochhna ho to", mr: "हिशोब विचारायचा असेल तर", kn: "ಲೆಕ್ಕ ಕೇಳಬೇಕಾದರೆ", ta: "கணக்கு கேட்க வேண்டுமானால்", te: "లెక్క అడగాలంటే" },
  askHow: { en: "Ask with the mic too. The answer is spoken and shown, with the entries it comes from.", hi: "Mic se hi poochhiye. Jawaab bolkar aur likhkar aata hai, jin entries se bana wo bhi.", mr: "माइकनेच विचारा. उत्तर बोलून आणि लिहून येते, कोणत्या नोंदींवरून तेही.", kn: "ಮೈಕ್‌ನಲ್ಲೇ ಕೇಳಿ. ಉತ್ತರ ಹೇಳಿ ತೋರಿಸಲಾಗುತ್ತದೆ, ಯಾವ ನಮೂದುಗಳಿಂದ ಎಂದೂ.", ta: "மைக்கிலேயே கேளுங்கள். பதில் சொல்லப்பட்டு, எந்தப் பதிவுகளிலிருந்து என்றும் காட்டப்படும்.", te: "మైక్‌తోనే అడగండి. జవాబు చెప్పి, ఏ నమోదుల నుండి వచ్చిందో కూడా చూపిస్తుంది." },
  wrong: { en: "If something is wrong", hi: "Galti ho jaaye to", mr: "चूक झाली तर", kn: "ತಪ್ಪಾದರೆ", ta: "தவறு நடந்தால்", te: "తప్పు జరిగితే" },
  wrongHow: { en: "Before saving, tap Change. After saving, open it from All entries: you can correct it or delete it, and a deleted entry can be brought back.", hi: "Save se pehle Badlo dabaiye. Save ke baad Saari entries se kholiye: sudhaar sakte hain ya hata sakte hain, aur hatai hui entry wapas aa sakti hai.", mr: "जतन करण्याआधी बदला दाबा. जतन केल्यानंतर सर्व नोंदी मधून उघडा: दुरुस्त करू शकता किंवा काढू शकता, काढलेली नोंद परत आणता येते.", kn: "ಉಳಿಸುವ ಮೊದಲು ಬದಲಿಸಿ ಒತ್ತಿ. ಉಳಿಸಿದ ನಂತರ ಎಲ್ಲಾ ನಮೂದುಗಳಿಂದ ತೆರೆಯಿರಿ: ಸರಿಪಡಿಸಬಹುದು ಅಥವಾ ಅಳಿಸಬಹುದು, ಅಳಿಸಿದ್ದನ್ನು ಮರಳಿ ತರಬಹುದು.", ta: "சேமிக்கும் முன் மாற்று தொடுங்கள். சேமித்த பிறகு எல்லாப் பதிவுகளிலிருந்து திறங்கள்: திருத்தலாம் அல்லது நீக்கலாம், நீக்கியதைத் திரும்பக் கொண்டு வரலாம்.", te: "సేవ్ చేసే ముందు మార్చు నొక్కండి. సేవ్ తర్వాత అన్ని నమోదుల నుండి తెరవండి: సరిచేయవచ్చు లేదా తొలగించవచ్చు, తొలగించినది తిరిగి తేవచ్చు." },
  noVoice: { en: "If you cannot speak right now", hi: "Abhi bol nahi sakte to", mr: "आत्ता बोलता येत नसेल तर", kn: "ಈಗ ಮಾತಾಡಲಾಗದಿದ್ದರೆ", ta: "இப்போது பேச முடியாவிட்டால்", te: "ఇప్పుడు మాట్లాడలేకపోతే" },
  noVoiceHow: { en: "Every entry can also be made by tapping, and every answer is also written on screen. Under More, Type instead of speaking.", hi: "Har entry dabakar bhi ho sakti hai, aur har jawaab screen par likha bhi aata hai. Aur mein, bolne ki jagah likhiye.", mr: "प्रत्येक नोंद दाबूनही करता येते, आणि प्रत्येक उत्तर पडद्यावर लिहूनही येते. अधिक मध्ये, बोलण्याऐवजी लिहा.", kn: "ಪ್ರತಿ ನಮೂದನ್ನು ಒತ್ತಿಯೂ ಮಾಡಬಹುದು, ಪ್ರತಿ ಉತ್ತರ ಪರದೆಯ ಮೇಲೆ ಬರೆದೂ ಬರುತ್ತದೆ. ಇನ್ನಷ್ಟು ಒಳಗೆ, ಮಾತಾಡುವ ಬದಲು ಬರೆಯಿರಿ.", ta: "ஒவ்வொரு பதிவையும் தொட்டும் செய்யலாம், ஒவ்வொரு பதிலும் திரையில் எழுதியும் வரும். மேலும் பகுதியில், பேசுவதற்குப் பதில் எழுதுங்கள்.", te: "ప్రతి నమోదు నొక్కి కూడా చేయవచ్చు, ప్రతి జవాబు స్క్రీన్‌పై రాసి కూడా వస్తుంది. మరిన్ని లో, మాట్లాడే బదులు రాయండి." },
  data: { en: "Your records", hi: "Aapke records", mr: "तुमच्या नोंदी", kn: "ನಿಮ್ಮ ದಾಖಲೆಗಳು", ta: "உங்கள் பதிவுகள்", te: "మీ రికార్డులు" },
  dataHow: { en: "They stay on this phone. See Backup and restore to keep a copy.", hi: "Ye isi phone par rehte hain. Copy rakhne ke liye Backup dekhiye.", mr: "त्या याच फोनवर राहतात. प्रत ठेवण्यासाठी बॅकअप पाहा.", kn: "ಅವು ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತವೆ. ಪ್ರತಿ ಇಡಲು ಬ್ಯಾಕಪ್ ನೋಡಿ.", ta: "அவை இந்த போனிலேயே இருக்கும். நகல் வைக்க பேக்கப் பாருங்கள்.", te: "అవి ఈ ఫోన్‌లోనే ఉంటాయి. కాపీ కోసం బ్యాకప్ చూడండి." },
  say: { en: "For example, say", hi: "Jaise boliye", mr: "उदाहरणार्थ बोला", kn: "ಉದಾಹರಣೆಗೆ ಹೇಳಿ", ta: "உதாரணமாகச் சொல்லுங்கள்", te: "ఉదాహరణకు చెప్పండి" },
} satisfies Record<string, Tr>;

// Spoken examples for the kinds of work whose words the house examples do not cover (as she would say them).
const SAY: Partial<Record<string, string[]>> = {
  credit: ["Ramesh ne 200 ka udhaar liya", "Ramesh ne 100 lauta diye", "Ramesh ka kitna baaki hai?"],
  jobs: ["Activa ki servicing 700, 500 mile", "Activa ke 200 aur mile", "Aaj kitna kamaaya?"],
  spend: ["Ration pe 400 kharch kiye", "Is mahine kitna kharch hua?"],
};

/** #/help: four short answers and sentences to try, for her kind of work. No tutorial, no jargon. */
export function HelpPage({ worker, households }: { worker: Worker; households: Household[] }) {
  const l = getUi();
  const engine = categoryOf(categoriesOf(worker)[0] ?? "house_help").engine;
  const house = households.find((h) => !h.demo && isEmployer(h));
  const tries = (engine === "salary" || engine === "fees") ? examples(l, house ? householdLabel(house, l) : "Sharma ji") : SAY[engine] ?? [];
  const item = (icon: Parameters<typeof Icon>[0]["name"], title: Tr, body: Tr, extra?: React.ReactNode) => (
    <section className="v4-card v4-help-item">
      <h2 className="v4-card-title"><span className="kind-badge tone-brand" style={{ width: 38, height: 38 }} aria-hidden="true"><Icon name={icon} size={19} /></span>{tr(title)}</h2>
      <p>{tr(body)}</p>
      {extra}
    </section>
  );
  return (
    <div className="v4-page" data-testid="help-page">
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "More", hi: "Aur", mr: "अधिक", kn: "ಇನ್ನಷ್ಟು", ta: "மேலும்", te: "మరిన్ని" })}</a>
      <h1 className="v4-h1-icon"><Icon name="info" size={26} />{tr(H.title)}</h1>
      {item("mic", H.write, H.writeHow, tries.length > 0 && (
        <>
          <p className="v4-fine">{tr(H.say)}:</p>
          <ul className="v4-help-say" data-testid="help-examples">{tries.slice(0, 3).map((q) => <li key={q}>“{q}”</li>)}</ul>
        </>
      ))}
      {item("speaker", H.ask, H.askHow)}
      {item("edit", H.wrong, H.wrongHow)}
      {item("keyboard", H.noVoice, H.noVoiceHow)}
      {item("lock", H.data, H.dataHow, <a className="v4-link" href="#/backup" data-testid="help-backup"><Icon name="backup" size={18} />{tr(B.title)}</a>)}
    </div>
  );
}
