// "Who's using Mera Hisaab?" Profiles like an OTT app: one tile per profile, each ONE kind of work with its
// own diary. Tapping a tile opens that diary; "Add profile" starts a new one (its own setup, one kind of work).
import { useState } from "react";
import { deleteProfile, listProfiles, MAX_PROFILES, renameProfile, type Profile } from "../lib/profiles";
import { categoryOf } from "../lib/categories";
import { tr } from "../lib/i18n";
import { Icon } from "./icons";

export const profileLabel = (p: Profile): string => p.name || (p.category ? tr(categoryOf(p.category).name) : tr({ en: "My diary", hi: "Meri diary", mr: "माझी वही", kn: "ನನ್ನ ಡೈರಿ", ta: "என் டைரி", te: "నా డైరీ" }));

export function ProfilePicker({ current, onPick, onAdd, onClose }: { current?: string; onPick: (p: Profile) => void; onAdd: () => void; onClose?: () => void }) {
  const [list, setList] = useState<Profile[]>(listProfiles);
  const [manage, setManage] = useState(false);
  const [editing, setEditing] = useState<Profile | null>(null);
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const refresh = () => setList(listProfiles());

  const remove = async (p: Profile) => {
    const label = profileLabel(p);
    const ok = window.confirm(tr({
      en: `Delete the profile “${label}” and every record in it? This cannot be undone.`,
      hi: `“${label}” profile aur uske saare records delete karein? Yeh wapas nahi aayega.`,
      mr: `“${label}” प्रोफाइल आणि त्यातल्या सगळ्या नोंदी पुसायच्या? हे परत येणार नाही.`,
      kn: `“${label}” ಪ್ರೊಫೈಲ್ ಮತ್ತು ಅದರ ಎಲ್ಲಾ ದಾಖಲೆಗಳನ್ನು ಅಳಿಸಬೇಕೆ? ಇದು ಮರಳಿ ಬರುವುದಿಲ್ಲ.`,
      ta: `“${label}” சுயவிவரத்தையும் அதன் எல்லாப் பதிவுகளையும் அழிக்கவா? இது திரும்ப வராது.`,
      te: `“${label}” ప్రొఫైల్‌ను, అందులోని అన్ని రికార్డులను తొలగించాలా? ఇది తిరిగి రాదు.`,
    }));
    if (!ok) return;
    setBusy(true);
    try { await deleteProfile(p.id); } finally { setBusy(false); setEditing(null); refresh(); }
  };

  return (
    <div className="pf" data-testid="profiles">
      <div className="pf-head">
        <span className="v4-logo" aria-hidden="true"><Icon name="rupee" size={22} /></span>
        <h1>{manage
          ? tr({ en: "Manage profiles", hi: "Profiles badlein", mr: "प्रोफाइल बदला", kn: "ಪ್ರೊಫೈಲ್‌ಗಳನ್ನು ನಿರ್ವಹಿಸಿ", ta: "சுயவிவரங்களை நிர்வகி", te: "ప్రొఫైల్‌లను నిర్వహించండి" })
          : tr({ en: "Who's using Mera Hisaab?", hi: "Kaun use kar raha hai?", mr: "कोण वापरत आहे?", kn: "ಯಾರು ಬಳಸುತ್ತಿದ್ದಾರೆ?", ta: "யார் பயன்படுத்துகிறார்கள்?", te: "ఎవరు వాడుతున్నారు?" })}</h1>
        <p>{tr({ en: "One profile, one kind of work. Each has its own diary.", hi: "Ek profile, ek kaam. Har profile ki apni diary.", mr: "एक प्रोफाइल, एक काम. प्रत्येकाची स्वतःची वही.", kn: "ಒಂದು ಪ್ರೊಫೈಲ್, ಒಂದು ಕೆಲಸ. ಪ್ರತಿಯೊಂದಕ್ಕೂ ತನ್ನದೇ ಡೈರಿ.", ta: "ஒரு சுயவிவரம், ஒரு வேலை. ஒவ்வொன்றுக்கும் தனி டைரி.", te: "ఒక ప్రొఫైల్, ఒక పని. ప్రతిదానికీ దాని సొంత డైరీ." })}</p>
      </div>

      <div className="pf-grid" role="list">
        {list.map((p) => {
          const cat = p.category ? categoryOf(p.category) : null;
          return (
            <button key={p.id} role="listitem" className={`pf-tile pf-c${p.color % 6} ${p.id === current ? "current" : ""}`} disabled={busy}
              onClick={() => { if (manage) { setEditing(p); setName(p.name || profileLabel(p)); } else onPick(p); }} data-testid={`profile-${p.id}`}>
              <span className="pf-avatar" aria-hidden="true">
                <Icon name={cat?.icon ?? "user"} size={44} />
                {manage && <span className="pf-pencil"><Icon name="edit" size={18} /></span>}
              </span>
              <span className="pf-name">{profileLabel(p)}</span>
              {cat && p.name && <span className="pf-kind">{tr(cat.name)}</span>}
            </button>
          );
        })}
        {!manage && list.length < MAX_PROFILES && (
          <button className="pf-tile pf-add" onClick={onAdd} data-testid="profile-add" disabled={busy}>
            <span className="pf-avatar" aria-hidden="true"><Icon name="plus" size={40} /></span>
            <span className="pf-name">{tr({ en: "Add profile", hi: "Nayi profile", mr: "नवी प्रोफाइल", kn: "ಹೊಸ ಪ್ರೊಫೈಲ್", ta: "புதிய சுயவிவரம்", te: "కొత్త ప్రొఫైల్" })}</span>
            <span className="pf-kind">{tr({ en: "Another kind of work", hi: "Doosra kaam", mr: "दुसरे काम", kn: "ಇನ್ನೊಂದು ಕೆಲಸ", ta: "வேறு வேலை", te: "ఇంకో పని" })}</span>
          </button>
        )}
      </div>

      {editing && (
        <div className="pf-edit v4-card" data-testid="profile-edit">
          <label>
            <span>{tr({ en: "Profile name", hi: "Profile ka naam", mr: "प्रोफाइलचे नाव", kn: "ಪ್ರೊಫೈಲ್ ಹೆಸರು", ta: "சுயவிவரப் பெயர்", te: "ప్రొఫైల్ పేరు" })}</span>
            <input value={name} maxLength={24} onChange={(e) => setName(e.target.value)} data-testid="profile-name" />
          </label>
          <div className="pf-edit-row">
            <button className="v4-btn primary" onClick={() => { renameProfile(editing.id, name); setEditing(null); refresh(); }} data-testid="profile-rename">
              <Icon name="check" size={20} />{tr({ en: "Save", hi: "Save karo", mr: "जतन करा", kn: "ಉಳಿಸಿ", ta: "சேமி", te: "సేవ్ చేయి" })}
            </button>
            {editing.id !== "main" && (
              <button className="v4-btn danger" onClick={() => void remove(editing)} disabled={busy} data-testid="profile-delete">
                <Icon name="trash" size={20} />{tr({ en: "Delete profile", hi: "Profile delete karo", mr: "प्रोफाइल पुसा", kn: "ಪ್ರೊಫೈಲ್ ಅಳಿಸಿ", ta: "சுயவிவரத்தை அழி", te: "ప్రొఫైల్ తొలగించు" })}
              </button>
            )}
          </div>
          {editing.id === "main" && <p className="v4-fine">{tr({ en: "The first profile is the one copied online, so it cannot be deleted.", hi: "Pehli profile online copy hoti hai, isliye delete nahi hoti.", mr: "पहिली प्रोफाइल ऑनलाइन जाते, म्हणून ती पुसता येत नाही.", kn: "ಮೊದಲ ಪ್ರೊಫೈಲ್ ಆನ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಯುತ್ತದೆ, ಅದನ್ನು ಅಳಿಸಲಾಗದು.", ta: "முதல் சுயவிவரம் ஆன்லைனில் சேமிக்கப்படுவதால் அழிக்க முடியாது.", te: "మొదటి ప్రొఫైల్ ఆన్‌లైన్‌లో సేవ్ అవుతుంది, కాబట్టి తొలగించలేరు." })}</p>}
        </div>
      )}

      <div className="pf-foot">
        <button className="pf-manage" onClick={() => { setManage(!manage); setEditing(null); }} data-testid="profile-manage">
          <Icon name={manage ? "check" : "edit"} size={18} />{manage ? tr({ en: "Done", hi: "Ho gaya", mr: "झाले", kn: "ಆಯ್ತು", ta: "முடிந்தது", te: "అయింది" }) : tr({ en: "Manage profiles", hi: "Profiles badlein", mr: "प्रोफाइल बदला", kn: "ಪ್ರೊಫೈಲ್‌ಗಳನ್ನು ನಿರ್ವಹಿಸಿ", ta: "சுயவிவரங்களை நிர்வகி", te: "ప్రొఫైల్‌లను నిర్వహించండి" })}
        </button>
        {onClose && !manage && (
          <button className="pf-manage" onClick={onClose} data-testid="profile-close"><Icon name="left" size={18} />{tr({ en: "Back", hi: "Peeche", mr: "मागे", kn: "ಹಿಂದೆ", ta: "பின்", te: "వెనుకకు" })}</button>
        )}
      </div>
    </div>
  );
}
