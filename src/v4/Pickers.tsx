// Big-button pickers for people who may not read English: every language written in its own script,
// every kind of work with a picture. Used at sign-up and from the top bar / More.
import { useState } from "react";
import type { CategoryId, UiChoice, Worker } from "../lib/types";
import { CHOICE_EN, CHOICE_NATIVE, UI_CHOICES } from "../lib/langs";
import { CATEGORIES, categoriesOf } from "../lib/categories";
import { saveWorker } from "../lib/db";
import { tr } from "../lib/i18n";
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

/** The language page (#/language): the same grid, opened from the globe in the top bar. */
export function LanguagePage({ value, onPick }: { value: UiChoice; onPick: (c: UiChoice) => void }) {
  return (
    <div className="v4-page" data-testid="language-page">
      <a className="v4-back" href="#/menu"><Icon name="left" size={20} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</a>
      <h1><Icon name="globe" size={26} /> {tr({ en: "Screen language", hi: "Screen ki bhasha", mr: "पडद्याची भाषा", kn: "ಪರದೆಯ ಭಾಷೆ", ta: "திரை மொழி", te: "స్క్రీన్ భాష" })}</h1>
      <LanguageGrid value={value} onPick={onPick} />
      <p className="v4-fine">{tr({
        en: "Beta languages are new: some lines may still show in English, and a native speaker has not checked them yet.",
        hi: "Beta bhashayein nayi hain: kuch line abhi English mein dikh sakti hain.",
        mr: "Beta भाषा नवीन आहेत: काही ओळी अजून इंग्रजीत दिसू शकतात.",
        kn: "Beta ಭಾಷೆಗಳು ಹೊಸವು: ಕೆಲವು ಸಾಲುಗಳು ಇನ್ನೂ ಇಂಗ್ಲಿಷ್‌ನಲ್ಲಿ ಕಾಣಬಹುದು.",
        ta: "Beta மொழிகள் புதியவை: சில வரிகள் இன்னும் ஆங்கிலத்தில் தெரியலாம்.",
        te: "Beta భాషలు కొత్తవి: కొన్ని వాక్యాలు ఇంకా ఇంగ్లీష్‌లో కనిపించవచ్చు.",
      })}</p>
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
