import { useState } from "react";
import { CHOICE_NATIVE, LANG_NAME_EN, LANG_NAME_NATIVE, SPOKEN_LANGS, baseOf } from "../lib/langs";
import { examples } from "../v4/Today";
import { useLiveQuery } from "dexie-react-hooks";
import { db, firstRun, getWorker } from "../lib/db";
import type { CategoryId, Lang, UiChoice, Worker } from "../lib/types";
import { tr } from "../lib/i18n";
import { categoryOf, type Engine } from "../lib/categories";
import { cloudConfigured, getSession } from "../lib/cloud";
import { syncNow } from "../lib/sync";
import { HouseSetup } from "./HouseSetup";
import { Icon } from "../v4/icons";
import { CategoryGrid, LanguageGrid } from "../v4/Pickers";
import { AccountForm } from "../v4/Account";

// First use, one question per screen (blueprint Screens 01–06):
//   0. Welcome: what the app does in one line, how records are kept, and a language shortcut. Not a counted step.
//   1. Language: what the screen shows (11 choices, each in its own script) and what she usually speaks.
//      (Replies always follow the language she actually speaks; this only seeds the first guess.)
//   2. Account (only when the app has a cloud project): phone + PIN, or carry on without one. Logging in on a
//      new phone brings the whole diary back and skips the rest.
//   3. What work she does: 16 kinds of work, more than one allowed. This decides the words on every screen.
//   4. Her houses / tenants / students (only for monthly pay or monthly fees; shops and garages add customers as they go).
//   5. Ready: exactly what to do next, for her kind of work.
// No sample records are added; sample data only ever comes from an explicit "Try the demo".
type Step = "welcome" | "lang" | "account" | "work" | "people" | "ready";

export function Onboarding({ screen, onScreen, onDone }: { screen: UiChoice; onScreen: (s: UiChoice) => void; onDone: (w: Worker) => void }) {
  const [step, setStep] = useState<Step>("welcome");
  const [name, setName] = useState("");
  const [spoken, setSpoken] = useState<Lang | null>(null);
  const [cats, setCats] = useState<CategoryId[]>([]);
  const [busy, setBusy] = useState(false);
  const houses = useLiveQuery(() => db.households.toArray().then((all) => all.filter((h) => !h.demo && h.role !== "person")), [], []);
  const cloud = cloudConfigured();
  const primary = cats.length ? categoryOf(cats[0]) : null;
  const engines = new Set<Engine>(cats.map((c) => categoryOf(c).engine));
  // Counted until she picks a kind of work without people (most kinds have them), so "Step 1 of 4" never grows to 5.
  const needsPeople = !primary || primary.engine === "salary" || primary.engine === "fees";
  const steps: Step[] = ["lang", ...(cloud ? ["account" as const] : []), "work", ...(needsPeople ? ["people" as const] : []), "ready"];
  const at = steps.indexOf(step);
  const go = (d: 1 | -1) => setStep(at === 0 && d === -1 ? "welcome" : steps[Math.max(0, Math.min(steps.length - 1, at + d))]);

  const start = async () => {
    if (!spoken) return;
    setBusy(true);
    onDone(await firstRun(spoken, baseOf(screen), name.trim(), { categories: cats.length ? cats : ["house_help"], ui_choice: screen }));
  };

  /** Logged in: bring the diary back from the cloud; a diary that already exists skips the rest of the setup. */
  const afterLogin = async () => {
    setBusy(true);
    await syncNow();
    const w = await getWorker();
    setBusy(false);
    if (w) onDone(w);
    else go(1);
  };

  const progress = (
    <>
      <div className="ob-dots" aria-hidden="true">{steps.map((s, i) => <i key={s} className={i <= at ? "on" : ""} />)}</div>
      <p className="ob-step" data-testid="ob-step">{tr({ en: `Step ${at + 1} of ${steps.length}`, hi: `Step ${at + 1} / ${steps.length}`, mr: `पायरी ${at + 1} / ${steps.length}`, kn: `ಹಂತ ${at + 1} / ${steps.length}`, ta: `படி ${at + 1} / ${steps.length}`, te: `దశ ${at + 1} / ${steps.length}` })}</p>
    </>
  );
  const next = tr({ en: "Next", hi: "Aage", mr: "पुढे", kn: "ಮುಂದೆ", ta: "அடுத்து", te: "తర్వాత" });
  const back = tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" });
  const backRow = <p className="ob-row"><button className="ob-link" onClick={() => go(-1)}><Icon name="left" size={18} />{back}</button></p>;
  const first = [...houses].sort((a, b) => a.created_at.localeCompare(b.created_at))[0]?.display_name ?? ({ hi: "Sharma ji", mr: "शर्मा काकू", kn: "ಶರ್ಮಾ", ta: "சர்மா", te: "శర్మ" } as Record<Lang, string>)[spoken ?? "hi"];

  return (
    <div className="onboard ob" data-testid="onboarding">
      {step === "welcome" && (
        <section className="ob-welcome" data-testid="ob-welcome-page">
          <div className="ob-hero" aria-hidden="true"><Icon name="rupee" size={44} /></div>
          <h1 className="ob-title">Mera Hisaab</h1>
          <p className="ob-tagline">{tr({ en: "Speak, and your hisaab gets written.", hi: "Bolo, hisaab likh jayega.", mr: "बोला, हिशोब लिहिला जाईल.", kn: "ಮಾತಾಡಿ, ಲೆಕ್ಕ ಬರೆಯಲಾಗುತ್ತದೆ.", ta: "பேசுங்கள், கணக்கு எழுதப்படும்.", te: "మాట్లాడండి, లెక్క రాయబడుతుంది." })}</p>
          {/* Voice becoming a saved record, in three small pictures. */}
          <ol className="ob-flow" aria-label={tr({ en: "How it works", hi: "Kaise chalta hai", mr: "कसे चालते", kn: "ಹೇಗೆ ನಡೆಯುತ್ತದೆ", ta: "எப்படி வேலை செய்கிறது", te: "ఎలా పనిచేస్తుంది" })}>
            <li><span className="kind-badge tone-brand" aria-hidden="true"><Icon name="mic" size={22} /></span><span>{tr({ en: "You speak", hi: "Aap boliye", mr: "तुम्ही बोला", kn: "ನೀವು ಮಾತಾಡಿ", ta: "நீங்கள் பேசுங்கள்", te: "మీరు మాట్లాడండి" })}<span className="ob-say">“Sharma ji ne 500 advance diye”</span></span></li>
            <li><span className="kind-badge tone-owed" aria-hidden="true"><Icon name="speaker" size={22} /></span><span>{tr({ en: "The app reads it back to you", hi: "App sunakar poochhta hai", mr: "ॲप वाचून विचारते", kn: "ಆ್ಯಪ್ ಓದಿ ಕೇಳುತ್ತದೆ", ta: "ஆப் படித்துக் கேட்கும்", te: "యాప్ చదివి అడుగుతుంది" })}</span></li>
            <li><span className="kind-badge tone-in" aria-hidden="true"><Icon name="check" size={22} /></span><span>{tr({ en: "You say yes, then it is saved", hi: "Aap haan kahein, tab save hota hai", mr: "तुम्ही हो म्हणाल, तेव्हाच जतन", kn: "ನೀವು ಹೌದು ಎಂದಾಗ ಮಾತ್ರ ಉಳಿಯುತ್ತದೆ", ta: "நீங்கள் ஆம் சொன்னால்தான் சேமிக்கப்படும்", te: "మీరు అవును అంటేనే సేవ్ అవుతుంది" })}</span></li>
          </ol>
          <div className="ob-spacer" />
          <button className="big-btn start-btn" onClick={() => setStep("lang")} data-testid="ob-welcome">
            {tr({ en: "Get started", hi: "Shuru Karein", mr: "सुरू करा", kn: "ಶುರು ಮಾಡಿ", ta: "தொடங்குங்கள்", te: "మొదలుపెట్టండి" })}<Icon name="right" size={20} />
          </button>
          <p className="ob-row ob-center">
            <button className="ob-link" onClick={() => setStep("lang")} data-testid="ob-welcome-lang"><Icon name="globe" size={18} />{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}: {CHOICE_NATIVE[screen]}</button>
          </p>
          <p className="ob-fine"><Icon name="lock" size={16} />{tr({ en: "Your records stay on this phone and work without internet. Nothing is saved until you say yes.", hi: "Records isi phone par rehte hain, bina internet bhi chalte hain. Aapke haan kehne se pehle kuch save nahi hota.", mr: "नोंदी याच फोनवर राहतात, इंटरनेटशिवायही चालतात. तुम्ही हो म्हणेपर्यंत काही जतन होत नाही.", kn: "ದಾಖಲೆಗಳು ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತವೆ, ಇಂಟರ್ನೆಟ್ ಇಲ್ಲದೆಯೂ ನಡೆಯುತ್ತವೆ. ನೀವು ಹೌದು ಎನ್ನುವವರೆಗೆ ಏನೂ ಉಳಿಯುವುದಿಲ್ಲ.", ta: "பதிவுகள் இந்த போனிலேயே இருக்கும், இணையம் இல்லாமலும் இயங்கும். நீங்கள் ஆம் சொல்லும் வரை எதுவும் சேமிக்கப்படாது.", te: "రికార్డులు ఈ ఫోన్‌లోనే ఉంటాయి, ఇంటర్నెట్ లేకపోయినా పనిచేస్తాయి. మీరు అవును అనే వరకు ఏదీ సేవ్ కాదు." })}</p>
        </section>
      )}
      {step === "lang" && (
        <section>
          {progress}
          <div className="ob-hero" aria-hidden="true"><Icon name="rupee" size={44} /></div>
          <h1 className="ob-title">Mera Hisaab</h1>
          <p className="ob-hint">{tr({ en: "Your work and money diary. Just speak or tap, it writes it down.", hi: "Kaam aur paise ki diary. Boliye ya dabaiye, yeh likh lega.", mr: "कामाची आणि पैशांची डायरी. बोला किंवा दाबा, ती लिहून घेईल.", kn: "ನಿಮ್ಮ ಕೆಲಸ ಮತ್ತು ಹಣದ ಡೈರಿ. ಮಾತಾಡಿ ಅಥವಾ ಒತ್ತಿ, ಅದು ಬರೆದುಕೊಳ್ಳುತ್ತದೆ.", ta: "உங்கள் வேலை மற்றும் பண டைரி. பேசுங்கள் அல்லது தொடுங்கள், அது எழுதிக்கொள்ளும்.", te: "మీ పని మరియు డబ్బు డైరీ. మాట్లాడండి లేదా నొక్కండి, అది రాసుకుంటుంది." })}</p>

          <p className="onboard-q"><Icon name="globe" size={20} />{tr({ en: "Screen language", hi: "Screen ki bhasha · Screen language", mr: "पडद्याची भाषा · Screen language", kn: "ಪರದೆಯ ಭಾಷೆ", ta: "திரை மொழி", te: "స్క్రీన్ భాష" })}</p>
          <LanguageGrid value={screen} onPick={onScreen} />

          <p className="onboard-q"><Icon name="mic" size={20} />{tr({ en: "You will mostly speak in", hi: "Aap zyaadatar kis bhasha mein bolengi?", mr: "तुम्ही बहुतेक कोणत्या भाषेत बोलणार?", kn: "ನೀವು ಹೆಚ್ಚಾಗಿ ಮಾತಾಡುವ ಭಾಷೆ", ta: "நீங்கள் பெரும்பாலும் பேசும் மொழி", te: "మీరు ఎక్కువగా మాట్లాడే భాష" })}</p>
          <div className="lang-pick" role="radiogroup" aria-label="Speaking language">
            {SPOKEN_LANGS.map((l) => [l, LANG_NAME_NATIVE[l], LANG_NAME_EN[l]] as const).map(([l, big, small]) => (
              <button key={l} className={`lang-btn ${spoken === l ? "on" : ""}`} role="radio" aria-checked={spoken === l} onClick={() => setSpoken(l)} data-testid={`spoken-${l}`}>
                <span className="lang-big">{big}</span>
                <span className="lang-small">{small}</span>
                {spoken === l && <span className="v4-lang-tick" aria-hidden="true"><Icon name="check" size={18} /></span>}
              </button>
            ))}
          </div>
          <p className="ob-note">{tr({ en: "Speak in any of these, or English. The app answers in the language you speak.", hi: "Kisi bhi bhasha mein boliye. App usi bhasha mein jawaab dega.", mr: "कोणत्याही भाषेत बोला. ॲप त्याच भाषेत उत्तर देईल.", kn: "ಕನ್ನಡ, ತಮಿಳು, ತೆಲುಗು, ಹಿಂದಿ, ಮರಾಠಿ ಅಥವಾ ಇಂಗ್ಲಿಷ್ — ಯಾವ ಭಾಷೆಯಲ್ಲಾದರೂ ಮಾತಾಡಿ. ನೀವು ಮಾತಾಡಿದ ಭಾಷೆಯಲ್ಲೇ ಆ್ಯಪ್ ಉತ್ತರಿಸುತ್ತದೆ.", ta: "தமிழ், கன்னடம், தெலுங்கு, இந்தி, மராத்தி அல்லது ஆங்கிலம் — எந்த மொழியிலும் பேசுங்கள். நீங்கள் பேசும் மொழியிலேயே ஆப் பதில் சொல்லும்.", te: "తెలుగు, కన్నడ, తమిళం, హిందీ, మరాఠీ లేదా ఇంగ్లీష్ — ఏ భాషలోనైనా మాట్లాడండి. మీరు మాట్లాడిన భాషలోనే యాప్ జవాబు ఇస్తుంది." })}</p>

          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!spoken} onClick={() => go(1)} data-testid="ob-next-1">
            {next}<Icon name="right" size={20} />
          </button>
          {!spoken && <p className="ob-hint ob-center">{tr({ en: "Choose the language you will speak.", hi: "Bolne ki bhasha chuniye.", mr: "बोलण्याची भाषा निवडा.", kn: "ನೀವು ಮಾತಾಡುವ ಭಾಷೆ ಆರಿಸಿ.", ta: "நீங்கள் பேசும் மொழியைத் தேர்ந்தெடுங்கள்.", te: "మీరు మాట్లాడే భాష ఎంచుకోండి." })}</p>}
        </section>
      )}

      {step === "account" && (
        <section>
          {progress}
          <div className="ob-hero soft" aria-hidden="true"><Icon name="cloud" size={44} /></div>
          <h1 className="ob-title">{tr({ en: "Keep your diary safe", hi: "Apni diary surakshit rakhiye", mr: "तुमची वही सुरक्षित ठेवा", kn: "ನಿಮ್ಮ ಡೈರಿ ಸುರಕ್ಷಿತವಾಗಿಡಿ", ta: "உங்கள் டைரியைப் பாதுகாப்பாக வையுங்கள்", te: "మీ డైరీ సురక్షితంగా ఉంచుకోండి" })}</h1>
          <p className="ob-hint">{tr({ en: "With an account, a copy is saved online. A new phone gets everything back with your number and PIN.", hi: "Account se ek copy online save hoti hai. Naye phone par number aur PIN se sab wapas.", mr: "खात्यामुळे एक प्रत ऑनलाइन जतन होते. नवीन फोनवर नंबर आणि PIN ने सगळं परत.", kn: "ಖಾತೆಯಿದ್ದರೆ ಒಂದು ಪ್ರತಿ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತದೆ. ಹೊಸ ಫೋನಿನಲ್ಲಿ ನಂಬರ್ ಮತ್ತು PIN ನಿಂದ ಎಲ್ಲಾ ಮರಳಿ.", ta: "கணக்கு இருந்தால் ஒரு நகல் ஆன்லைனில் சேமிக்கப்படும். புதிய போனில் எண்ணும் PIN-உம் போதும், எல்லாம் திரும்ப வரும்.", te: "ఖాతా ఉంటే ఒక కాపీ ఆన్‌లైన్‌లో సేవ్ అవుతుంది. కొత్త ఫోన్‌లో నంబర్, PINతో అన్నీ తిరిగి వస్తాయి." })}</p>
          {getSession()
            ? <p className="ob-note" data-testid="ob-logged-in"><Icon name="check" size={20} />{tr({ en: "You are logged in.", hi: "Aap login hain.", mr: "तुम्ही लॉग इन आहात.", kn: "ನೀವು ಲಾಗಿನ್ ಆಗಿದ್ದೀರಿ.", ta: "நீங்கள் உள்நுழைந்துள்ளீர்கள்.", te: "మీరు లాగిన్ అయ్యారు." })}</p>
            : <AccountForm onDone={() => void afterLogin()} />}
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={busy} onClick={() => go(1)} data-testid="ob-next-account">
            {getSession() ? next : tr({ en: "Continue without account", hi: "Bina account aage", mr: "खात्याशिवाय पुढे", kn: "ಖಾತೆ ಇಲ್ಲದೆ ಮುಂದೆ", ta: "கணக்கு இல்லாமல் தொடர்", te: "ఖాతా లేకుండా కొనసాగు" })}<Icon name="right" size={20} />
          </button>
          {backRow}
        </section>
      )}

      {step === "work" && (
        <section>
          {progress}
          <h1 className="ob-title">{tr({ en: "What work do you do?", hi: "Aap kya kaam karte hain?", mr: "तुम्ही काय काम करता?", kn: "ನೀವು ಏನು ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் என்ன வேலை செய்கிறீர்கள்?", te: "మీరు ఏ పని చేస్తారు?" })}</h1>
          <p className="ob-hint">{tr({ en: "Tap all that fit. The app will show only what you need.", hi: "Jo bhi sahi ho sab dabaiye. App sirf kaam ki cheezein dikhayega.", mr: "जे लागू आहे ते सगळे दाबा. ॲप फक्त गरजेचं दाखवेल.", kn: "ಹೊಂದುವುದೆಲ್ಲವನ್ನೂ ಒತ್ತಿ. ಆ್ಯಪ್ ನಿಮಗೆ ಬೇಕಾದ್ದನ್ನು ಮಾತ್ರ ತೋರಿಸುತ್ತದೆ.", ta: "பொருந்தும் எல்லாவற்றையும் தொடுங்கள். உங்களுக்குத் தேவையானதை மட்டும் ஆப் காட்டும்.", te: "సరిపోయేవన్నీ నొక్కండి. మీకు కావాల్సినవి మాత్రమే యాప్ చూపిస్తుంది." })}</p>
          <CategoryGrid value={cats} onChange={setCats} />
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!cats.length} onClick={() => go(1)} data-testid="ob-next-work">
            {next}<Icon name="right" size={20} />
          </button>
          {backRow}
        </section>
      )}

      {step === "people" && primary && (
        <section>
          {progress}
          <div className="ob-hero soft" aria-hidden="true"><Icon name={primary.icon} size={44} /></div>
          <h1 className="ob-title">{peopleTitle(primary.party)}</h1>
          <p className="ob-hint">{tr({ en: "Add each one. You can add more later.", hi: "Har ek jodiye. Baad mein aur jod sakte hain.", mr: "प्रत्येक जोडा. नंतरही जोडता येईल.", kn: "ಒಂದೊಂದಾಗಿ ಸೇರಿಸಿ. ನಂತರವೂ ಸೇರಿಸಬಹುದು.", ta: "ஒவ்வொன்றாகச் சேருங்கள். பிறகும் சேர்க்கலாம்.", te: "ఒక్కొక్కటిగా చేర్చండి. తర్వాత కూడా చేర్చవచ్చు." })}</p>
          <HouseSetup houses={houses} category={primary} />
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!houses.length} onClick={() => go(1)} data-testid="ob-next-2">
            {next}<Icon name="right" size={20} />
          </button>
          <p className="ob-row">
            <button className="ob-link" onClick={() => go(-1)}><Icon name="left" size={18} />{back}</button>
            {!houses.length && <button className="ob-link" onClick={() => go(1)} data-testid="ob-skip">{tr({ en: "Skip for now", hi: "Abhi nahi", mr: "आत्ता नको", kn: "ಈಗ ಬೇಡ", ta: "இப்போது வேண்டாம்", te: "ఇప్పుడు వద్దు" })}</button>}
          </p>
        </section>
      )}

      {step === "ready" && (
        <section>
          {progress}
          <div className="ob-hero" aria-hidden="true"><Icon name="check" size={44} /></div>
          <h1 className="ob-title">{name.trim()
            ? tr({ en: `You're ready, ${name.trim()}`, hi: `${name.trim()}, sab taiyaar hai`, mr: `${name.trim()}, सगळं तयार आहे`, kn: `${name.trim()}, ಎಲ್ಲಾ ಸಿದ್ಧ`, ta: `${name.trim()}, எல்லாம் தயார்`, te: `${name.trim()}, అంతా సిద్ధం` })
            : tr({ en: "You're ready", hi: "Sab taiyaar hai", mr: "सगळं तयार आहे", kn: "ಎಲ್ಲಾ ಸಿದ್ಧ", ta: "எல்லாம் தயார்", te: "అంతా సిద్ధం" })}</h1>
          <label className="field ob-name">{tr({ en: "Your name (optional)", hi: "Aapka naam (zaroori nahi)", mr: "तुमचे नाव (ऐच्छिक)", kn: "ನಿಮ್ಮ ಹೆಸರು (ಐಚ್ಛಿಕ)", ta: "உங்கள் பெயர் (விருப்பம்)", te: "మీ పేరు (ఐచ్ఛికం)" })}
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" placeholder="Sunita" data-testid="ob-name" />
            <small className="ob-note">{tr({ en: "It goes on the WhatsApp summaries you send.", hi: "Ye aapke bheje WhatsApp hisaab mein jaata hai.", mr: "हे तुम्ही पाठवलेल्या WhatsApp हिशोबात जाते.", kn: "ನೀವು ಕಳುಹಿಸುವ WhatsApp ಲೆಕ್ಕದಲ್ಲಿ ಇದು ಹೋಗುತ್ತದೆ.", ta: "நீங்கள் அனுப்பும் WhatsApp கணக்கில் இது வரும்.", te: "మీరు పంపే WhatsApp లెక్కలో ఇది వెళ్తుంది." })}</small>
          </label>
          <ol className="ob-how">
            {howTo(primary?.engine ?? "salary", engines, examples(spoken ?? "hi", first)[0])}
          </ol>
          <div className="ob-spacer" />
          <button className="big-btn start-btn" disabled={!spoken || busy} onClick={() => void start()} data-testid="start">
            {tr({ en: "Start", hi: "Shuru karein", mr: "सुरू करा", kn: "ಶುರು ಮಾಡಿ", ta: "தொடங்கு", te: "మొదలుపెట్టు" })}<Icon name="right" size={20} />
          </button>
          {backRow}
          <p className="ob-fine"><Icon name="lock" size={16} />{getSession()
            ? tr({ en: "Your records stay on this phone, with a private copy online.", hi: "Records isi phone par rehte hain, ek nijee copy online.", mr: "नोंदी याच फोनवर राहतात, एक खाजगी प्रत ऑनलाइन.", kn: "ದಾಖಲೆಗಳು ಈ ಫೋನಿನಲ್ಲೇ, ಒಂದು ಖಾಸಗಿ ಪ್ರತಿ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ.", ta: "பதிவுகள் இந்த போனிலேயே, ஒரு தனிப்பட்ட நகல் ஆன்லைனில்.", te: "రికార్డులు ఈ ఫోన్‌లోనే, ఒక ప్రైవేట్ కాపీ ఆన్‌లైన్‌లో." })
            : tr({ en: "Your records stay on this phone.", hi: "Aapke records isi phone par rehte hain.", mr: "तुमच्या नोंदी याच फोनवर राहतात.", kn: "ನಿಮ್ಮ ದಾಖಲೆಗಳು ಈ ಫೋನಿನಲ್ಲೇ ಇರುತ್ತವೆ.", ta: "உங்கள் பதிவுகள் இந்த போனிலேயே இருக்கும்.", te: "మీ రికార్డులు ఈ ఫోన్‌లోనే ఉంటాయి." })}</p>
        </section>
      )}
    </div>
  );
}

function peopleTitle(party: string): string {
  switch (party) {
    case "tenant": return tr({ en: "Who are your tenants?", hi: "Aapke kirayedaar kaun hain?", mr: "तुमचे भाडेकरू कोण?", kn: "ನಿಮ್ಮ ಬಾಡಿಗೆದಾರರು ಯಾರು?", ta: "உங்கள் குடியிருப்பவர்கள் யார்?", te: "మీ అద్దెదారులు ఎవరు?" });
    case "student": return tr({ en: "Who are your students?", hi: "Aapke students kaun hain?", mr: "तुमचे विद्यार्थी कोण?", kn: "ನಿಮ್ಮ ವಿದ್ಯಾರ್ಥಿಗಳು ಯಾರು?", ta: "உங்கள் மாணவர்கள் யார்?", te: "మీ విద్యార్థులు ఎవరు?" });
    case "member": return tr({ en: "Who are your members?", hi: "Aapke members kaun hain?", mr: "तुमचे सभासद कोण?", kn: "ನಿಮ್ಮ ಸದಸ್ಯರು ಯಾರು?", ta: "உங்கள் உறுப்பினர்கள் யார்?", te: "మీ సభ్యులు ఎవరు?" });
    case "child": return tr({ en: "Which children do you take?", hi: "Kaun se bachche le jaate hain?", mr: "कोणती मुलं नेता?", kn: "ಯಾವ ಮಕ್ಕಳನ್ನು ಕರೆದೊಯ್ಯುತ್ತೀರಿ?", ta: "எந்தக் குழந்தைகளை அழைத்துச் செல்கிறீர்கள்?", te: "ఏ పిల్లలను తీసుకెళ్తారు?" });
    case "employer": return tr({ en: "Who do you work for?", hi: "Aap kiske yahan kaam karte hain?", mr: "तुम्ही कोणाकडे काम करता?", kn: "ನೀವು ಯಾರ ಬಳಿ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் யாரிடம் வேலை செய்கிறீர்கள்?", te: "మీరు ఎవరి దగ్గర పని చేస్తారు?" });
    case "org": return tr({ en: "Which organisation do you work for?", hi: "Aap kis sanstha ke saath kaam karte hain?", mr: "तुम्ही कोणत्या संस्थेत काम करता?", kn: "ನೀವು ಯಾವ ಸಂಸ್ಥೆಯಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் எந்த நிறுவனத்தில் வேலை செய்கிறீர்கள்?", te: "మీరు ఏ సంస్థలో పని చేస్తారు?" });
    default: return tr({ en: "Which houses do you work at?", hi: "Aap kin gharon mein kaam karti hain?", mr: "तुम्ही कोणत्या घरांमध्ये काम करता?", kn: "ನೀವು ಯಾವ ಮನೆಗಳಲ್ಲಿ ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் எந்த வீடுகளில் வேலை செய்கிறீர்கள்?", te: "మీరు ఏ ఇళ్ళలో పని చేస్తారు?" });
  }
}

/** Three steps for her kind of work. */
function howTo(engine: Engine, all: Set<Engine>, example: string) {
  const li = (icon: Parameters<typeof Icon>[0]["name"], text: string, extra?: string) => (
    <li key={text}><span className="kind-badge tone-brand" aria-hidden="true"><Icon name={icon} size={22} /></span><span>{text}{extra && <span className="ob-say" data-testid="ob-example">“{extra}”</span>}</span></li>
  );
  const rows = [];
  if (engine === "salary") {
    rows.push(li("check", tr({ en: "After work, tap Done next to the house.", hi: "Kaam ke baad ghar ke saamne Hua dabaiye.", mr: "काम झाल्यावर घरासमोर झाले दाबा.", kn: "ಕೆಲಸದ ನಂತರ ಮನೆಯ ಮುಂದೆ ಆಯ್ತು ಒತ್ತಿ.", ta: "வேலை முடிந்ததும் வீட்டின் அருகே முடிந்தது தொடுங்கள்.", te: "పని తర్వాత ఇంటి పక్కన అయింది నొక్కండి." })));
    rows.push(li("mic", tr({ en: "For leave or money, tap the big mic and say it, for example:", hi: "Chhutti ya paise ke liye bada mic dabaakar boliye, jaise:", mr: "सुट्टी किंवा पैशांसाठी मोठा माइक दाबून सांगा, उदा.:", kn: "ರಜೆ ಅಥವಾ ಹಣಕ್ಕೆ ದೊಡ್ಡ ಮೈಕ್ ಒತ್ತಿ ಹೇಳಿ, ಉದಾಹರಣೆಗೆ:", ta: "லீவு அல்லது பணத்திற்கு பெரிய மைக்கைத் தொட்டுச் சொல்லுங்கள், உதாரணமாக:", te: "సెలవు లేదా డబ్బు కోసం పెద్ద మైక్ నొక్కి చెప్పండి, ఉదాహరణకు:" }), example));
  } else if (engine === "fees") {
    rows.push(li("calendar", tr({ en: "Every month, Today shows who has not paid yet.", hi: "Har mahine Aaj page dikhata hai kisne abhi tak nahi diya.", mr: "दर महिन्याला आज पानावर कोणी अजून दिले नाही ते दिसते.", kn: "ಪ್ರತಿ ತಿಂಗಳು ಇವತ್ತು ಪುಟದಲ್ಲಿ ಯಾರು ಇನ್ನೂ ಕೊಟ್ಟಿಲ್ಲ ಎಂದು ಕಾಣುತ್ತದೆ.", ta: "ஒவ்வொரு மாதமும் இன்று பக்கம் யார் இன்னும் தரவில்லை என்று காட்டும்.", te: "ప్రతి నెల ఈరోజు పేజీ ఎవరు ఇంకా ఇవ్వలేదో చూపిస్తుంది." })));
    rows.push(li("coins", tr({ en: "When someone pays, tap Got next to the name.", hi: "Koi paise de to naam ke saamne Mila dabaiye.", mr: "कोणी पैसे दिले की नावासमोर मिळाले दाबा.", kn: "ಯಾರಾದರೂ ಹಣ ಕೊಟ್ಟಾಗ ಹೆಸರಿನ ಮುಂದೆ ಸಿಕ್ಕಿತು ಒತ್ತಿ.", ta: "யாராவது பணம் தந்தால் பெயருக்கு அருகே கிடைத்தது தொடுங்கள்.", te: "ఎవరైనా డబ్బు ఇస్తే పేరు పక్కన వచ్చింది నొక్కండి." })));
  } else if (engine === "jobs" || engine === "credit") {
    rows.push(li("plus", engine === "credit"
      ? tr({ en: "When you give on credit or get paid, tap Add and write the name and amount.", hi: "Udhaar dene ya paise milne par Jodo dabaakar naam aur rakam likhiye.", mr: "उधार दिल्यावर किंवा पैसे मिळाल्यावर जोडा दाबून नाव आणि रक्कम लिहा.", kn: "ಸಾಲ ಕೊಟ್ಟಾಗ ಅಥವಾ ಹಣ ಸಿಕ್ಕಾಗ ಸೇರಿಸಿ ಒತ್ತಿ ಹೆಸರು ಮತ್ತು ಮೊತ್ತ ಬರೆಯಿರಿ.", ta: "கடன் கொடுக்கும்போது அல்லது பணம் கிடைக்கும்போது சேர் தொட்டு பெயரும் தொகையும் எழுதுங்கள்.", te: "అప్పు ఇచ్చినప్పుడు లేదా డబ్బు వచ్చినప్పుడు చేర్చు నొక్కి పేరు, మొత్తం రాయండి." })
      : tr({ en: "After each job, tap Add job: who, how much you charged, how much you got.", hi: "Har kaam ke baad Kaam jodo dabaiye: kiska, kitna liya, kitna mila.", mr: "प्रत्येक कामानंतर काम जोडा दाबा: कोणाचे, किती घेतले, किती मिळाले.", kn: "ಪ್ರತಿ ಕೆಲಸದ ನಂತರ ಕೆಲಸ ಸೇರಿಸಿ ಒತ್ತಿ: ಯಾರದು, ಎಷ್ಟು ಕೇಳಿದ್ದು, ಎಷ್ಟು ಸಿಕ್ಕಿದ್ದು.", ta: "ஒவ்வொரு வேலைக்கும் பிறகு வேலை சேர் தொடுங்கள்: யாருடையது, எவ்வளவு கேட்டது, எவ்வளவு கிடைத்தது.", te: "ప్రతి పని తర్వాత పని చేర్చు నొక్కండి: ఎవరిది, ఎంత అడిగారు, ఎంత వచ్చింది." })));
  } else {
    rows.push(li("receipt", tr({ en: "When you spend, tap what it was for (Ration, Rent, Travel…) and type the amount.", hi: "Kharch karne par dabaiye kis cheez par (Ration, Kiraya, Aana-jaana…) aur rakam likhiye.", mr: "खर्च केल्यावर कशावर ते दाबा (किराणा, भाडे, प्रवास…) आणि रक्कम लिहा.", kn: "ಖರ್ಚು ಮಾಡಿದಾಗ ಯಾವುದಕ್ಕೆ ಎಂದು ಒತ್ತಿ (ದಿನಸಿ, ಬಾಡಿಗೆ, ಪ್ರಯಾಣ…) ಮೊತ್ತ ಬರೆಯಿರಿ.", ta: "செலவு செய்யும்போது எதற்கு என்று தொடுங்கள் (மளிகை, வாடகை, பயணம்…) தொகையை எழுதுங்கள்.", te: "ఖర్చు చేసినప్పుడు దేనికో నొక్కండి (కిరాణా, అద్దె, ప్రయాణం…) మొత్తం రాయండి." })));
  }
  rows.push(li("wallet", tr({ en: "Money shows what is still to come and where it went.", hi: "Hisaab page dikhata hai kya baaki hai aur paisa kahan gaya.", mr: "हिशोब पानावर काय बाकी आहे आणि पैसे कुठे गेले ते दिसते.", kn: "ಹಣ ಪುಟದಲ್ಲಿ ಏನು ಬಾಕಿ ಇದೆ, ಹಣ ಎಲ್ಲಿ ಹೋಯ್ತು ಎಂದು ಕಾಣುತ್ತದೆ.", ta: "பணம் பக்கம் என்ன பாக்கி, பணம் எங்கே போனது என்று காட்டும்.", te: "డబ్బు పేజీ ఏమి బాకీ ఉంది, డబ్బు ఎక్కడికి పోయిందో చూపిస్తుంది." })));
  if (all.size > 1) rows.push(li("grid", tr({ en: "Your other kinds of work are under More.", hi: "Aapke doosre kaam Aur mein hain.", mr: "तुमची इतर कामे अधिक मध्ये आहेत.", kn: "ನಿಮ್ಮ ಇತರ ಕೆಲಸಗಳು ಇನ್ನಷ್ಟು ಒಳಗೆ ಇವೆ.", ta: "உங்கள் மற்ற வேலைகள் மேலும் பகுதியில் உள்ளன.", te: "మీ ఇతర పనులు మరిన్ని లో ఉన్నాయి." })));
  return rows;
}

