import { useState } from "react";
import { firstRun } from "../lib/db";
import type { Lang, Worker } from "../lib/types";
import { speak } from "../lib/speech";

// "No setup beyond picking her language." The privacy line is stated on first run, in her language.
export function Onboarding({ onDone }: { onDone: (w: Worker) => void }) {
  const [busy, setBusy] = useState(false);
  const pick = async (language: Lang) => {
    setBusy(true);
    const w = await firstRun(language);
    onDone(w);
  };
  return (
    <div className="onboard">
      <div className="onboard-hero">
        <div className="onboard-logo" aria-hidden>📒🎤</div>
        <h1>मेरा हिसाब</h1>
        <p className="onboard-sub">Mera Hisaab — bolo, hisaab likh jayega</p>
      </div>
      <p className="onboard-q">Which language will you speak? · अपनी भाषा चुनिए · तुमची भाषा निवडा</p>
      <div className="lang-pick">
        <button
          className="lang-btn"
          disabled={busy}
          onClick={() => pick("hi")}
          onMouseEnter={() => void speak("हिंदी", "hi")}
        >
          <span className="lang-big">हिंदी</span>
          <span className="lang-small">Hindi / Hinglish</span>
        </button>
        <button
          className="lang-btn"
          disabled={busy}
          onClick={() => pick("mr")}
          onMouseEnter={() => void speak("मराठी", "mr")}
        >
          <span className="lang-big">मराठी</span>
          <span className="lang-small">Marathi</span>
        </button>
      </div>
      <ul className="onboard-points">
        <li>🔒 Entries stay on your phone · आपका हिसाब सिर्फ़ आपके फ़ोन पर सेव होता है · तुमचा हिशोब फक्त तुमच्या फोनवर जतन होतो</li>
        <li>🚫 No account or login · कोई अकाउंट या लॉगिन नहीं · खाते किंवा लॉगिन नाही</li>
        <li>🎙️ Speaking needs internet; entries stay on the phone · बोलने के लिए इंटरनेट चाहिए, एंट्री फ़ोन पर रहती हैं · बोलण्यासाठी इंटरनेट लागतं, नोंदी फोनवर राहतात</li>
      </ul>
      <p className="muted small">The screen can be switched between English and हिंदी any time with the EN / हिं button at the top.</p>
      <a className="bench-link" href="#/bench">🧪 Parser test bench (30 sentences)</a>
    </div>
  );
}
