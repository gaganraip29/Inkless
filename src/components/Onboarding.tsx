import { useState } from "react";
import { LANG_NAME_EN, LANG_NAME_NATIVE, SCREEN_LANGS, SPOKEN_LANGS } from "../lib/langs";
import { examples } from "../v4/Today";
import { useLiveQuery } from "dexie-react-hooks";
import { db, firstRun } from "../lib/db";
import type { Lang, ScreenLang, Worker } from "../lib/types";
import { SCREEN_LANG_LONG, tr } from "../lib/i18n";
import { HouseSetup } from "./HouseSetup";
import { Icon, KindBadge } from "../v4/icons";

// First use, one question per screen:
//   1. Language: what the screen shows (English unless she picks another) and what she usually speaks.
//      (Replies always follow the language she actually speaks; this only seeds the first guess.)
//   2. Her houses: the names (and pay) of the homes she works at. That is all a diary needs.
//   3. Ready: exactly what to say, with her own first house in the example.
// No sample households are added; sample data only ever comes from an explicit "Try the demo".
export function Onboarding({ screen, onScreen, onDone }: { screen: ScreenLang; onScreen: (s: ScreenLang) => void; onDone: (w: Worker) => void }) {
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [spoken, setSpoken] = useState<Lang | null>(null);
  const [busy, setBusy] = useState(false);
  const houses = useLiveQuery(() => db.households.toArray().then((all) => all.filter((h) => !h.demo && h.role !== "person")), [], []);

  const start = async () => {
    if (!spoken) return;
    setBusy(true);
    onDone(await firstRun(spoken, screen));
  };

  const progress = (n: number) => (
    <>
      <div className="ob-dots" aria-hidden="true">{[1, 2, 3].map((i) => <i key={i} className={i <= n ? "on" : ""} />)}</div>
      <p className="ob-step" data-testid="ob-step">{tr({ en: `Step ${n} of 3`, hi: `Step ${n} / 3`, mr: `पायरी ${n} / 3`, kn: `ಹಂತ ${n} / 3`, ta: `படி ${n} / 3`, te: `దశ ${n} / 3` })}</p>
    </>
  );
  const next = tr({ en: "Next", hi: "Aage", mr: "पुढे", kn: "ಮುಂದೆ", ta: "அடுத்து", te: "తర్వాత" });
  const back = tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" });
  const first = [...houses].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.display_name ?? ({ hi: "Sharma ji", mr: "शर्मा काकू", kn: "ಶರ್ಮಾ", ta: "சர்மா", te: "శర్మ" } as Record<Lang, string>)[spoken ?? "hi"];

  return (
    <div className="onboard ob" data-testid="onboarding">
      {step === 1 && (
        <section>
          {progress(1)}
          <div className="ob-hero" aria-hidden="true"><Icon name="rupee" size={44} /></div>
          <h1 className="ob-title">Mera Hisaab</h1>
          <p className="ob-hint">{tr({ en: "Your work and pay diary. Just speak, it writes it down.", hi: "Kaam aur paise ki diary. Bas boliye, yeh likh lega.", mr: "कामाची आणि पगाराची डायरी. फक्त बोला, ती लिहून घेईल.", kn: "ನಿಮ್ಮ ಕೆಲಸ ಮತ್ತು ಸಂಬಳದ ಡೈರಿ. ಮಾತಾಡಿ ಸಾಕು, ಅದು ಬರೆದುಕೊಳ್ಳುತ್ತದೆ.", ta: "உங்கள் வேலை மற்றும் சம்பள டைரி. பேசினால் போதும், அது எழுதிக்கொள்ளும்.", te: "మీ పని మరియు జీతం డైరీ. మాట్లాడితే చాలు, అది రాసుకుంటుంది." })}</p>

          <p className="onboard-q"><Icon name="globe" size={20} />{tr({ en: "Screen language", hi: "Screen ki bhasha · Screen language", mr: "पडद्याची भाषा · Screen language", kn: "ಪರದೆಯ ಭಾಷೆ", ta: "திரை மொழி", te: "స్క్రీన్ భాష" })}</p>
          <div className="seg ob-seg" role="radiogroup" aria-label="Screen language">
            {SCREEN_LANGS.map((l) => (
              <button key={l} role="radio" aria-checked={screen === l} className={`seg-btn ${screen === l ? "on" : ""}`} onClick={() => onScreen(l)} data-testid={`screen-${l}`}>
                <span className="ob-radio" aria-hidden="true">{screen === l && <Icon name="check" size={16} />}</span>
                {SCREEN_LANG_LONG[l]}
              </button>
            ))}
          </div>

          <p className="onboard-q"><Icon name="mic" size={20} />{tr({ en: "You will mostly speak in", hi: "Aap zyaadatar kis bhasha mein bolengi?", mr: "तुम्ही बहुतेक कोणत्या भाषेत बोलणार?", kn: "ನೀವು ಹೆಚ್ಚಾಗಿ ಮಾತಾಡುವ ಭಾಷೆ", ta: "நீங்கள் பெரும்பாலும் பேசும் மொழி", te: "మీరు ఎక్కువగా మాట్లాడే భాష" })}</p>
          <div className="lang-pick" role="radiogroup" aria-label="Speaking language">
            {SPOKEN_LANGS.map((l) => [l, LANG_NAME_NATIVE[l], LANG_NAME_EN[l]] as const).map(([l, big, small]) => (
              <button key={l} className={`lang-btn ${spoken === l ? "on" : ""}`} role="radio" aria-checked={spoken === l} onClick={() => setSpoken(l)} data-testid={`spoken-${l}`}>
                <span className="lang-big">{big}</span>
                <span className="lang-small">{small}</span>
              </button>
            ))}
          </div>
          <p className="ob-note">{tr({ en: "Speak in any language, Hindi, Marathi or English. The app answers in the language you speak.", hi: "Kisi bhi bhasha mein boliye. App usi bhasha mein jawaab dega.", mr: "कोणत्याही भाषेत बोला. ॲप त्याच भाषेत उत्तर देईल.", kn: "ಕನ್ನಡ, ತಮಿಳು, ತೆಲುಗು, ಹಿಂದಿ, ಮರಾಠಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್ — ಯಾವ ಭಾಷೆಯಲ್ಲಾದರೂ ಮಾತಾಡಿ. ನೀವು ಮಾತಾಡಿದ ಭಾಷೆಯಲ್ಲೇ ಆ್ಯಪ್ ಉತ್ತರಿಸುತ್ತದೆ.", ta: "தமிழ், கன்னடம், தெலுங்கு, இந்தி, மராத்தி அல்லது ஆங்கிலம் — எந்த மொழியிலும் பேசுங்கள். நீங்கள் பேசும் மொழியிலேயே ஆப் பதில் சொல்லும்.", te: "తెలుగు, కన్నడ, తమిళం, హిందీ, మరాఠీ లేదా ఇంగ్లీష్ — ఏ భాషలోనైనా మాట్లాడండి. మీరు మాట్లాడిన భాషలోనే యాప్ జవాబు ఇస్తుంది." })}</p>

          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!spoken} onClick={() => setStep(2)} data-testid="ob-next-1">
            {next}<Icon name="right" size={20} />
          </button>
          {!spoken && <p className="ob-hint ob-center">{tr({ en: "Choose the language you will speak.", hi: "Bolne ki bhasha chuniye.", mr: "बोलण्याची भाषा निवडा.", kn: "ನೀವು ಮಾತಾಡುವ ಭಾಷೆ ಆರಿಸಿ.", ta: "நீங்கள் பேசும் மொழியைத் தேர்ந்தெடுங்கள்.", te: "మీరు మాట్లాడే భాష ఎంచుకోండి." })}</p>}
        </section>
      )}

      {step === 2 && (
        <section>
          {progress(2)}
          <div className="ob-hero soft" aria-hidden="true"><Icon name="house" size={44} /></div>
          <h1 className="ob-title">{tr({ en: "Which houses do you work at?", hi: "Aap kin gharon mein kaam karti hain?", mr: "तुम्ही कोणत्या घरांमध्ये काम करता?", kn: "ನೀವು ಯಾವ ಮನೆಗಳಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் எந்த வீடுகளில் வேலை செய்கிறீர்கள்?", te: "మీరు ఏ ఇళ్ళలో పని చేస్తారు?" })}</h1>
          <p className="ob-hint">{tr({ en: "Add each one. You can add more later.", hi: "Har ghar jodiye. Baad mein aur jod sakti hain.", mr: "प्रत्येक घर जोडा. नंतरही जोडता येईल.", kn: "ಒಂದೊಂದಾಗಿ ಸೇರಿಸಿ. ನಂತರವೂ ಸೇರಿಸಬಹುದು.", ta: "ஒவ்வொன்றாகச் சேருங்கள். பிறகும் சேர்க்கலாம்.", te: "ఒక్కొక్కటిగా చేర్చండి. తర్వాత కూడా చేర్చవచ్చు." })}</p>
          <HouseSetup houses={houses} />
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!houses.length} onClick={() => setStep(3)} data-testid="ob-next-2">
            {next}<Icon name="right" size={20} />
          </button>
          <p className="ob-row">
            <button className="ob-link" onClick={() => setStep(1)}><Icon name="left" size={18} />{back}</button>
            {!houses.length && <button className="ob-link" onClick={() => setStep(3)} data-testid="ob-skip">{tr({ en: "Skip for now", hi: "Abhi nahi", mr: "आत्ता नको", kn: "ಈಗ ಬೇಡ", ta: "இப்போது வேண்டாம்", te: "ఇప్పుడు వద్దు" })}</button>}
          </p>
        </section>
      )}

      {step === 3 && (
        <section>
          {progress(3)}
          <div className="ob-hero" aria-hidden="true"><Icon name="mic" size={44} /></div>
          <h1 className="ob-title">{tr({ en: "You're ready", hi: "Sab taiyaar hai", mr: "सगळं तयार आहे", kn: "ಎಲ್ಲಾ ಸಿದ್ಧ", ta: "எல்லாம் தயார்", te: "అంతా సిద్ధం" })}</h1>
          <ol className="ob-how">
            <li>
              <span className="kind-badge tone-brand" aria-hidden="true"><Icon name="mic" size={22} /></span>
              <span>{tr({ en: "Tap the big mic button at the bottom.", hi: "Neeche bada mic button dabaiye.", mr: "खालचं मोठं माइक बटण दाबा.", kn: "ಕೆಳಗಿನ ದೊಡ್ಡ ಮೈಕ್ ಬಟನ್ ಒತ್ತಿ.", ta: "கீழே உள்ள பெரிய மைக் பட்டனைத் தொடுங்கள்.", te: "కింద ఉన్న పెద్ద మైక్ బటన్ నొక్కండి." })}</span>
            </li>
            <li>
              <KindBadge kind="work" size={44} />
              <span>
                {tr({ en: "Say what you did, for example:", hi: "Boliye kya kaam kiya, jaise:", mr: "काय काम केलं ते सांगा, उदा.:", kn: "ನೀವು ಮಾಡಿದ್ದನ್ನು ಹೇಳಿ, ಉದಾಹರಣೆಗೆ:", ta: "நீங்கள் செய்ததைச் சொல்லுங்கள், உதாரணமாக:", te: "మీరు చేసింది చెప్పండి, ఉదాహరణకు:" })}
                <span className="ob-say" data-testid="ob-example">“{examples(spoken ?? "hi", first)[0]}”</span>
              </span>
            </li>
            <li>
              <span className="kind-badge tone-in" aria-hidden="true"><Icon name="check" size={22} /></span>
              <span>{tr({ en: "The app reads it back. Say “haan” (yes) or tap Save.", hi: "App padh kar sunayega. “Haan” boliye ya Save dabaiye.", mr: "ॲप वाचून दाखवेल. “हो” म्हणा किंवा Save दाबा.", kn: "ಆ್ಯಪ್ ಓದಿ ಹೇಳುತ್ತದೆ. “ಹೌದು” ಎನ್ನಿ ಅಥವಾ ಉಳಿಸಿ ಒತ್ತಿ.", ta: "ஆப் படித்துச் சொல்லும். “ஆமா” என்று சொல்லுங்கள் அல்லது சேமி தொடுங்கள்.", te: "యాప్ చదివి చెబుతుంది. “అవును” అనండి లేదా సేవ్ నొక్కండి." })}</span>
            </li>
          </ol>
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!spoken || busy} onClick={() => void start()} data-testid="start">
            {tr({ en: "Start", hi: "Shuru karein", mr: "सुरू करा", kn: "ಶುರು ಮಾಡಿ", ta: "தொடங்கு", te: "మొదలుపెట్టు" })}<Icon name="right" size={20} />
          </button>
          <p className="ob-row"><button className="ob-link" onClick={() => setStep(2)}><Icon name="left" size={18} />{back}</button></p>
          <p className="ob-fine"><Icon name="lock" size={16} />{tr({ en: "Your records stay on this phone.", hi: "Aapke records isi phone par rehte hain.", mr: "तुमच्या नोंदी याच फोनवर राहतात.", kn: "ನಿಮ್ಮ ದಾಖಲೆಗಳು ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತವೆ.", ta: "உங்கள் பதிவுகள் இந்த போனிலேயே இருக்கும்.", te: "మీ రికార్డులు ఈ ఫోన్‌లోనే ఉంటాయి." })}</p>
        </section>
      )}
    </div>
  );
}
