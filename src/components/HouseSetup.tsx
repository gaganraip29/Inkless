// "Which houses do you work at?" One name and (optionally) the monthly pay, then Add. Used as step 2 of
// the first-use guide and on Home while the diary has no houses yet: the diary itself needs nothing else.
import { useRef, useState } from "react";
import { db, newHousehold } from "../lib/db";
import { tr } from "../lib/i18n";
import type { Household } from "../lib/types";

/** "sharma" -> "Sharma ji"; a name that already has ji / madam / bhai / a second word is kept. */
export function houseName(raw: string): string {
  const s = raw.replace(/[^\p{L}\p{M}\s.'-]/gu, " ").replace(/\s+/g, " ").trim();
  if (!s) return "";
  const t = s.replace(/^\p{Ll}/u, (c) => c.toUpperCase());
  return t.includes(" ") || /(ji|jee|जी)$/iu.test(t) ? t : `${t} ji`;
}

export function HouseSetup({ houses, onAdded, compact = false }: { houses: Household[]; onAdded?: (h: Household) => void; compact?: boolean }) {
  const [name, setName] = useState("");
  const [pay, setPay] = useState("");
  const [busy, setBusy] = useState(false);
  const nameRef = useRef<HTMLInputElement>(null);
  const display = houseName(name);

  const add = async () => {
    if (!display || busy) return;
    setBusy(true);
    try {
      const h = newHousehold(display, Number(pay.replace(/[^\d]/g, "")) || 0);
      await db.households.put(h);
      setName("");
      setPay("");
      onAdded?.(h);
      nameRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`house-setup ${compact ? "compact" : ""}`} data-testid="house-setup">
      {houses.length > 0 && (
        <ul className="house-list" data-testid="house-list">
          {[...houses].sort((a, b) => a.created_at.localeCompare(b.created_at)).map((h) => (
            <li key={h.id}>
              <span className="house-info">
                <span className="house-name">{h.display_name}</span>
                {h.monthly_pay > 0 && <span className="house-pay">₹{h.monthly_pay.toLocaleString("en-IN")}{tr({ en: " a month", hi: " mahina", mr: " महिना", kn: " ತಿಂಗಳಿಗೆ", ta: " மாதத்திற்கு", te: " నెలకు" })}</span>}
              </span>
              <button className="house-remove" aria-label={tr({ en: `Remove ${h.display_name}`, hi: `${h.display_name} hatao`, mr: `${h.display_name} काढा`, kn: `${h.display_name} ತೆಗೆದುಹಾಕಿ`, ta: `${h.display_name} நீக்கு`, te: `${h.display_name} తీసివేయి` })}
                onClick={() => void db.households.delete(h.id)} data-testid="house-remove">{tr({ en: "Remove", hi: "Hatao", mr: "काढा", kn: "ತೆಗೆದುಹಾಕಿ", ta: "நீக்கு", te: "తీసివేయి" })}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="house-form" onSubmit={(e) => { e.preventDefault(); void add(); }}>
        <label className="house-field">
          <span>{houses.length ? tr({ en: "Another house", hi: "Aur ek ghar", mr: "आणखी एक घर", kn: "ಇನ್ನೊಂದು ಮನೆ", ta: "இன்னொரு வீடு", te: "ఇంకో ఇల్లు" }) : tr({ en: "House name", hi: "Ghar ka naam", mr: "घराचे नाव", kn: "ಮನೆಯ ಹೆಸರು", ta: "வீட்டின் பெயர்", te: "ఇంటి పేరు" })}</span>
          <input ref={nameRef} value={name} onChange={(e) => setName(e.target.value)} placeholder={tr({ en: "e.g. Sharma", hi: "jaise Sharma", mr: "उदा. शर्मा", kn: "ಉದಾ. ಶರ್ಮಾ", ta: "எ.கா. சர்மா", te: "ఉదా. శర్మ" })}
            autoComplete="off" autoCapitalize="words" enterKeyHint="next" data-testid="house-name" />
        </label>
        <label className="house-field">
          <span>{tr({ en: "Monthly pay ₹ (optional)", hi: "Mahine ki tankhwah ₹ (zaroori nahi)", mr: "महिन्याचा पगार ₹ (ऐच्छिक)", kn: "ತಿಂಗಳ ಸಂಬಳ ₹ (ಬೇಕಾದರೆ)", ta: "மாதச் சம்பளம் ₹ (விருப்பம்)", te: "నెల జీతం ₹ (ఐచ్ఛికం)" })}</span>
          <input value={pay} onChange={(e) => setPay(e.target.value)} inputMode="numeric" placeholder="4000" autoComplete="off" enterKeyHint="done" data-testid="house-pay" />
        </label>
        <button className="house-add" type="submit" disabled={!display || busy} data-testid="house-add">
          {display ? tr({ en: `Add ${display}`, hi: `${display} jodo`, mr: `${display} जोडा`, kn: `${display} ಸೇರಿಸಿ`, ta: `${display} சேர்`, te: `${display} చేర్చు` }) : tr({ en: "Add house", hi: "Ghar jodo", mr: "घर जोडा", kn: "ಮನೆ ಸೇರಿಸಿ", ta: "வீட்டைச் சேர்", te: "ఇల్లు చేర్చు" })}
        </button>
      </form>
    </div>
  );
}
