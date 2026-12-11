// Big-button pickers for people who may not read English: every language written in its own script,
// every kind of work with a picture. Used at sign-up and from the top bar / More.
import { useState } from "react";
import { isEmployer, type CategoryId, type Household, type Lang, type ScreenLang, type UiChoice, type Worker } from "../lib/types";
import { CHOICE_EN, CHOICE_NATIVE, LANG_NAME_NATIVE, SPOKEN_LANGS, UI_CHOICES } from "../lib/langs";
import { CATEGORIES, categoriesOf } from "../lib/categories";
import { saveWorker } from "../lib/db";
import { SPOKEN_LANG_LABEL, tr } from "../lib/i18n";
import { readReplyLock, writeReplyLock } from "../lib/replyLang";
import { isExtraLang } from "../lib/extraLang";
import { Icon } from "./icons";

export function LanguageGrid({ value, onPick }: { value: UiChoice; onPick: (c: UiChoice) => void }) {
  return (
    <div className="v4-lang-grid" role="radiogroup" aria-label="Screen language">
      {UI_CHOICES.map((c) => (
        <button key={c} type="button" role="radio" aria-checked={value === c} className={`v4-lang-btn ${value === c ? "on" : ""}`}
          onClick={() => onPick(c)} data-testid={`lang-${c}`} lang={c}>
          <span className="v4-lang-big">{CHOICE_NATIVE[c]}</span>
          <span className="v4-lang-small">{CHOICE_EN[c]}{isExtraLang(c) ? " · beta" : ""}</span>
          {value === c && <span className="v4-lang-tick" aria-hidden="true"><Icon name="check" size={18} /></span>}
        </button>
      ))}
    </div>
  );
}

/** The language page (#/language): every language choice, in one place (blueprint Screen 25). The screen
 *  language grid, the language she mostly speaks, what the mic listens for, and whether answers stay in one language.
 *  Opened from the globe in the top bar, from More and from Settings. */
export function LanguagePage({ value, onPick, worker, onWorker, micLang, micAuto, onMicLang, households = [], natural = false }: {
  value: UiChoice; onPick: (c: UiChoice) => void; worker: Worker; onWorker: (w: Worker) => void;
  micLang: ScreenLang; micAuto: boolean; onMicLang: (l: ScreenLang | "auto") => void;
  households?: Household[]; natural?: boolean;
}) {
  const people = households.filter((h) => !h.demo && isEmployer(h) && !h.id.startsWith("spend-"));
  const [replyLock, setReplyLock] = useState(readReplyLock);
  const setSpoken = async (language: Lang) => { const w = { ...worker, language }; await saveWorker(w); onWorker(w); };
  return (
    <div className="v4-page" data-testid="language-page">
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
      <h1 className="v4-h1-icon"><Icon name="globe" size={26} />{tr({ en: "Language", hi: "Bhasha", mr: "भाषा", kn: "ಭಾಷೆ", ta: "மொழி", te: "భాష" })}</h1>

      <p className="v4-group-title">{tr({ en: "Screen text", hi: "Screen ke akshar", mr: "पडद्यावरची अक्षरे", kn: "ಪರದೆಯ ಅಕ್ಷರ", ta: "திரை எழுத்து", te: "స్క్రీన్ అక్షరాలు" })}</p>
      <LanguageGrid value={value} onPick={onPick} />
      <p className="v4-fine">{tr({
        en: "Beta languages are new: some lines may still show in English, and a native speaker has not checked them yet.",
        hi: "Beta bhashayein nayi hain: kuch line abhi English mein dikh sakti hain.",
        mr: "Beta भाषा नवीन आहेत: काही ओळी अजून इंग्रजीत दिसू शकतात.",
        kn: "Beta ಭಾಷೆಗಳು ಹೊಸವು: ಕೆಲವು ಸಾಲುಗಳು ಇನ್ನೂ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕಾಣಬಹುದು.",
        ta: "Beta மொழிகள் புதியவை: சில வரிகள் இன்னும் ஆங்கிலத்தில் தெரியலாம்.",
        te: "Beta భాషలు కొత్తవి: కొన్ని వాక్యాలు ఇంకా ఇంగ్లీష్‌లో కనిపించవచ్చు.",
      })}</p>

      <p className="v4-group-title">{tr({ en: "I mostly speak", hi: "Main zyaadatar bolti hoon", mr: "मी बहुतेक बोलते", kn: "ನಾನು ಹೆಚ್ಚಾಗಿ ಮಾತಾಡುವುದು", ta: "நான் பெரும்பாலும் பேசுவது", te: "నేను ఎక్కువగా మాట్లాడేది" })}</p>
      <section className="v4-card">
        <div className="v4-seg v4-seg-wrap" role="group" aria-label={tr({ en: "I mostly speak", hi: "Main zyaadatar bolti hoon", mr: "मी बहुतेक बोलते", kn: "ನಾನು ಹೆಚ್ಚಾಗಿ ಮಾತಾಡುವುದು", ta: "நான் பெரும்பாலும் பேசுவது", te: "నేను ఎక్కువగా మాట్లాడేది" })}>
          {SPOKEN_LANGS.map((l) => (
            <button key={l} className={worker.language === l ? "on" : ""} aria-pressed={worker.language === l} onClick={() => void setSpoken(l)} data-testid={`set-spoken-${l}`}>{worker.language === l && <Icon name="check" size={16} />}{SPOKEN_LANG_LABEL[l]}</button>
          ))}
        </div>
        <label className="field">{tr({ en: "The mic listens for", hi: "Mic kaunsi bhasha sune", mr: "माइक कोणती भाषा ऐकेल", kn: "ಮೈಕ್ ಕೇಳುವ ಭಾಷೆ", ta: "மைக் கேட்கும் மொழி", te: "మైక్ వినే భాష" })}
          <select value={micAuto ? "auto" : micLang} onChange={(e) => onMicLang(e.target.value as ScreenLang | "auto")} data-testid="mic-lang">
            <option value="auto">{tr({ en: "Any (detect)", hi: "Koi bhi (pehchane)", mr: "कोणतीही (ओळखा)", kn: "ಯಾವುದಾದರೂ (ಗುರುತಿಸಿ)", ta: "எதுவும் (கண்டறி)", te: "ఏదైనా (గుర్తించు)" })}</option>
            {[...SPOKEN_LANGS, "en" as const].map((l) => <option key={l} value={l}>{LANG_NAME_NATIVE[l]}</option>)}
          </select>
        </label>
        <label className="v4-check">
          <input type="checkbox" checked={replyLock} onChange={(e) => { setReplyLock(e.target.checked); writeReplyLock(e.target.checked); }} data-testid="reply-lock" />
          {tr({ en: "Always answer in this language", hi: "Hamesha isi bhasha mein jawaab do", mr: "नेहमी याच भाषेत उत्तर द्या", kn: "ಯಾವಾಗಲೂ ಇದೇ ಭಾಷೆಯಲ್ಲಿ ಉತ್ತರಿಸು", ta: "எப்போதும் இந்த மொழியிலேயே பதில் சொல்", te: "ఎప్పుడూ ఈ భాషలోనే జవాబు ఇవ్వు" })}
        </label>
        <p className="v4-fine">{replyLock ? tr({ en: "You can still speak any language; the answer is always in this one.", hi: "Aap kisi bhi bhasha mein bol sakti hain; jawaab hamesha isi mein aayega.", mr: "तुम्ही कोणत्याही भाषेत बोलू शकता; उत्तर नेहमी याच भाषेत येईल.", kn: "ನೀವು ಯಾವ ಭಾಷೆಯಲ್ಲಾದರೂ ಮಾತಾಡಬಹುದು; ಉತ್ತರ ಯಾವಾಗಲೂ ಇದೇ ಭಾಷೆಯಲ್ಲಿ.", ta: "நீங்கள் எந்த மொழியிலும் பேசலாம்; பதில் எப்போதும் இந்த மொழியில்.", te: "మీరు ఏ భాషలోనైనా మాట్లాడవచ్చు; జవాబు ఎప్పుడూ ఈ భాషలోనే." }) : tr({ en: "Off: the app answers in the language of your last sentence.", hi: "Band: app aapke pichhle vaakya ki bhasha mein jawaab deta hai.", mr: "बंद: तुमच्या शेवटच्या वाक्याच्या भाषेत ॲप उत्तर देतं.", kn: "ಆಫ್: ನಿಮ್ಮ ಕೊನೆಯ ವಾಕ್ಯದ ಭಾಷೆಯಲ್ಲಿ ಆ್ಯಪ್ ಉತ್ತರಿಸುತ್ತದೆ.", ta: "அணைப்பு: உங்கள் கடைசி வாக்கியத்தின் மொழியில் ஆப் பதில் சொல்லும்.", te: "ఆఫ్: మీ చివరి వాక్యం భాషలో యాప్ జవాబు ఇస్తుంది." })}</p>
      </section>

      {/* 3. The language each person reads her WhatsApp messages in: set per person, on the message preview. */}
      <p className="v4-group-title">{tr({ en: "Messages you send", hi: "Bheje jaane wale sandesh", mr: "पाठवले जाणारे संदेश", kn: "ಕಳುಹಿಸುವ ಸಂದೇಶಗಳು", ta: "அனுப்பும் செய்திகள்", te: "పంపే సందేశాలు" })}</p>
      <section className="v4-card" data-testid="recipient-langs">
        <p className="v4-fine">{tr({ en: "Each person gets WhatsApp messages in their own language, which can be different from yours. Change it on the message before you send.", hi: "Har vyakti ko WhatsApp sandesh unki apni bhasha mein jaata hai, jo aapki bhasha se alag ho sakti hai. Bhejne se pehle sandesh par badliye.", mr: "प्रत्येकाला WhatsApp संदेश त्यांच्या भाषेत जातो, जी तुमच्यापेक्षा वेगळी असू शकते. पाठवण्याआधी संदेशावर बदला.", kn: "ಪ್ರತಿಯೊಬ್ಬರಿಗೂ WhatsApp ಸಂದೇಶ ಅವರದೇ ಭಾಷೆಯಲ್ಲಿ ಹೋಗುತ್ತದೆ, ಅದು ನಿಮ್ಮದಕ್ಕಿಂತ ಬೇರೆ ಇರಬಹುದು. ಕಳುಹಿಸುವ ಮೊದಲು ಸಂದೇಶದಲ್ಲೇ ಬದಲಿಸಿ.", ta: "ஒவ்வொருவருக்கும் WhatsApp செய்தி அவர்களின் மொழியில் போகும், அது உங்களுடையதிலிருந்து வேறாக இருக்கலாம். அனுப்பும் முன் செய்தியிலேயே மாற்றுங்கள்.", te: "ప్రతి ఒక్కరికీ WhatsApp సందేశం వారి భాషలోనే వెళ్తుంది, అది మీ భాష కంటే వేరుగా ఉండవచ్చు. పంపే ముందు సందేశంలోనే మార్చండి." })}</p>
        {people.length > 0 && (
          <ul className="v4-list">
            {people.map((h) => (
              <li key={h.id}>
                <a className="v4-row" href={`#/send/${encodeURIComponent(h.id)}`} data-testid="recipient-lang">
                  <span className="v4-row-main"><span className="v4-row-title">{h.display_name}</span><span className="v4-row-sub">{LANG_NAME_NATIVE[h.employer_language] ?? h.employer_language}</span></span>
                  <Icon name="right" className="chev" />
                </a>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* The voice, honestly: natural voice or the phone's own, and that every answer is also on screen. */}
      <p className="v4-group-title">{tr({ en: "Voice", hi: "Awaaz", mr: "आवाज", kn: "ಧ್ವನಿ", ta: "குரல்", te: "గొంతు" })}</p>
      <section className="v4-card" data-testid="lang-voice">
        <p><b>{natural
          ? tr({ en: "Natural voice is on.", hi: "Asli awaaz chalu hai.", mr: "नैसर्गिक आवाज चालू आहे.", kn: "ಸಹಜ ಧ್ವನಿ ಆನ್ ಆಗಿದೆ.", ta: "இயல்பான குரல் இயங்குகிறது.", te: "సహజ గొంతు ఆన్‌లో ఉంది." })
          : tr({ en: "The phone's own voice is used.", hi: "Phone ki apni awaaz chal rahi hai.", mr: "फोनचा स्वतःचा आवाज वापरला जात आहे.", kn: "ಫೋನಿನದೇ ಧ್ವನಿ ಬಳಸಲಾಗುತ್ತಿದೆ.", ta: "போனின் சொந்தக் குரல் பயன்படுகிறது.", te: "ఫోన్ సొంత గొంతు వాడుతోంది." })}</b></p>
        <p className="v4-fine">{natural
          ? tr({ en: "If the internet is slow or off, the phone's own voice speaks instead. Every answer is also written on screen.", hi: "Internet dheema ya band ho to phone ki apni awaaz bolegi. Har jawaab screen par likha bhi aata hai.", mr: "इंटरनेट हळू किंवा बंद असेल तर फोनचा आवाज बोलेल. प्रत्येक उत्तर पडद्यावर लिहूनही येते.", kn: "ಇಂಟರ್ನೆಟ್ ನಿಧಾನ ಅಥವಾ ಇಲ್ಲದಿದ್ದರೆ ಫೋನಿನ ಧ್ವನಿ ಮಾತಾಡುತ್ತದೆ. ಪ್ರತಿ ಉತ್ತರ ಪರದೆಯ ಮೇಲೆ ಬರೆದೂ ಬರುತ್ತದೆ.", ta: "இணையம் மெதுவாக அல்லது இல்லையென்றால் போனின் குரல் பேசும். ஒவ்வொரு பதிலும் திரையில் எழுதியும் வரும்.", te: "ఇంటర్నెట్ నెమ్మదిగా లేదా లేకపోతే ఫోన్ గొంతు మాట్లాడుతుంది. ప్రతి జవాబు స్క్రీన్‌పై రాసి కూడా వస్తుంది." })
          : tr({ en: "It may sound less clear in some languages. Every answer is also written on screen, so you can read it.", hi: "Kuch bhashaon mein ye kam saaf lag sakti hai. Har jawaab screen par likha bhi aata hai, padh sakti hain.", mr: "काही भाषांमध्ये तो कमी स्पष्ट वाटू शकतो. प्रत्येक उत्तर पडद्यावर लिहूनही येते.", kn: "ಕೆಲವು ಭಾಷೆಗಳಲ್ಲಿ ಇದು ಕಡಿಮೆ ಸ್ಪಷ್ಟವಾಗಿರಬಹುದು. ಪ್ರತಿ ಉತ್ತರ ಪರದೆಯ ಮೇಲೆ ಬರೆದೂ ಬರುತ್ತದೆ.", ta: "சில மொழிகளில் இது குறைவாகத் தெளிவாக இருக்கலாம். ஒவ்வொரு பதிலும் திரையில் எழுதியும் வரும்.", te: "కొన్ని భాషల్లో ఇది తక్కువ స్పష్టంగా ఉండవచ్చు. ప్రతి జవాబు స్క్రీన్‌పై రాసి కూడా వస్తుంది." })}</p>
        <a className="v4-link" href="#/settings" data-testid="lang-voice-settings">{tr({ en: "Voice settings and a sound check", hi: "Awaaz ki settings aur jaanch", mr: "आवाजाची सेटिंग्ज आणि तपासणी", kn: "ಧ್ವನಿ ಸೆಟ್ಟಿಂಗ್ ಮತ್ತು ಪರೀಕ್ಷೆ", ta: "குரல் அமைப்புகள் மற்றும் சோதனை", te: "గొంతు సెట్టింగ్‌లు మరియు పరీక్ష" })}</a>
      </section>
    </div>
  );
}

/** "What work do you do?" Sixteen picture buttons; more than one can be picked. */
export function CategoryGrid({ value, onChange }: { value: CategoryId[]; onChange: (v: CategoryId[]) => void }) {
  const toggle = (id: CategoryId) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div className="v4-cat-grid" role="group" aria-label={tr({ en: "What work do you do?", hi: "Aap kya kaam karte hain?", mr: "तुम्ही काय काम करता?", kn: "ನೀವು ಏನು ಕೆಲಸ ಮಾಡುತ್ತೀರಿ?", ta: "நீங்கள் என்ன வேலை செய்கிறீர்கள்?", te: "మీరు ఏ పని చేస్తారు?" })}>
      {CATEGORIES.map((c) => {
        const on = value.includes(c.id);
        return (
          <button key={c.id} type="button" aria-pressed={on} className={`v4-cat-btn ${on ? "on" : ""}`} onClick={() => toggle(c.id)} data-testid={`cat-${c.id}`}>
            <span className="v4-cat-ic" aria-hidden="true"><Icon name={c.icon} size={28} /></span>
            <span className="v4-cat-name">{tr(c.name)}</span>
            <span className="v4-cat-hint">{tr(c.hint)}</span>
            {on && <span className="v4-cat-tick" aria-hidden="true"><Icon name="check" size={16} /></span>}
          </button>
        );
      })}
    </div>
  );
}

/** "My work" (#/work): change what she picked at sign-up. The first one picked names the second tab. */
export function WorkPage({ worker, onSave }: { worker: Worker; onSave: (w: Worker) => void }) {
  const [cats, setCats] = useState<CategoryId[]>(categoriesOf(worker));
  const [saved, setSaved] = useState(false);
  const changed = cats.join() !== categoriesOf(worker).join();
  return (
    <div className="v4-page" data-testid="work-page">
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
      <h1>{tr({ en: "My work", hi: "Mera kaam", mr: "माझे काम", kn: "ನನ್ನ ಕೆಲಸ", ta: "என் வேலை", te: "నా పని" })}</h1>
      <p className="v4-fine">{tr({ en: "Tap all that fit. Nothing you saved is deleted when you change this.", hi: "Jo sahi ho sab dabaiye. Badalne se kuch delete nahi hota.", mr: "जे लागू आहे ते सगळे दाबा. बदलल्याने काहीही पुसले जात नाही.", kn: "ಹೊಂದುವುದೆಲ್ಲವನ್ನೂ ಒತ್ತಿ. ಬದಲಿಸಿದರೆ ಉಳಿಸಿದ್ದು ಅಳಿಯುವುದಿಲ್ಲ.", ta: "பொருந்தும் எல்லாவற்றையும் தொடுங்கள். மாற்றினால் சேமித்தது அழியாது.", te: "సరిపోయేవన్నీ నొక్కండి. మార్చినా సేవ్ చేసినవి పోవు." })}</p>
      <CategoryGrid value={cats} onChange={(v) => { setCats(v); setSaved(false); }} />
      <button className="v4-btn primary block" style={{ marginTop: 16 }} disabled={!cats.length || !changed}
        onClick={() => { const w = { ...worker, categories: cats }; void saveWorker(w).then(() => { onSave(w); setSaved(true); }); }} data-testid="work-save">
        <Icon name="check" size={20} />{tr({ en: "Save", hi: "Save karo", mr: "जतन करा", kn: "ಉಳಿಸಿ", ta: "சேமி", te: "సేవ్ చేయి" })}
      </button>
      {saved && <p className="v4-fine" role="status" data-testid="work-saved">{tr({ en: "Saved. The screens now show this work.", hi: "Save hua. Ab screen par yahi kaam dikhega.", mr: "जतन झाले. आता पडद्यावर हेच काम दिसेल.", kn: "ಉಳಿಸಲಾಗಿದೆ. ಈಗ ಪರದೆಯಲ್ಲಿ ಈ ಕೆಲಸ ಕಾಣುತ್ತದೆ.", ta: "சேமிக்கப்பட்டது. இனி திரையில் இந்த வேலை தெரியும்.", te: "సేవ్ అయింది. ఇప్పుడు స్క్రీన్‌పై ఈ పని కనిపిస్తుంది." })}</p>}
    </div>
  );
}
