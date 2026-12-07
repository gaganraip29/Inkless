// plan.md Phase 3 — voice commands, so every interaction works by speech alone.
// Confirm / correct / cancel stay in the conversation (they depend on the open draft). These commands are
// whole short utterances, so "phir se" inside a longer sentence is never mistaken for "repeat".
import { normalize } from "./normalize";
import type { Household, ScreenLang } from "./types";
import { findParty } from "./assistant";

export type Destination = "assistant" | "records" | "people" | "overview" | "settings";

export type Command =
  | { kind: "replay" }
  | { kind: "detail" }
  | { kind: "mute" }
  | { kind: "unmute" }
  | { kind: "end" } // "bas": end the hands-free session (a draft on screen is kept)
  | { kind: "pause" } // "ruko", "ek minute": someone needs her; stop listening, keep everything
  | { kind: "continue" } // "aur ek": keep the session open for the next entry
  | { kind: "help" }
  | { kind: "language"; lang: ScreenLang }
  | { kind: "navigate"; to: Destination; partyId?: string; partyName?: string };

const P = (s: string) => s.split("|").map((w) => normalize(w)).filter(Boolean);
const REPLAY = P("phir se bolo|phir se|phir bolo|dobara bolo|dobara|ek baar aur|repeat|say again|again|say that again|pardon|फिर से बोलो|फिर से|दोबारा|दोबारा बोलो|पुन्हा सांग|पुन्हा सांगा|पुन्हा बोला|परत सांगा");
const DETAIL = P("aur batao|aur bataiye|aur bolo|detail|details|sab batao|poora batao|pura batao|vistaar se|tell me more|more detail|more details|breakdown|और बताओ|और बताइए|पूरा बताओ|विस्तार से|आणखी सांगा|सविस्तर सांगा|तपशील");
const MUTE = P("chup|chup raho|chup ho jao|awaaz band|awaaz band karo|aawaz band|mute|stop talking|be quiet|quiet|चुप|चुप रहो|आवाज़ बंद|आवाज बंद|आवाज बंद कर|गप्प बस|शांत");
const UNMUTE = P("awaaz chalu|awaaz chalu karo|aawaz chalu|bolo|unmute|speak again|turn voice on|voice on|आवाज़ चालू|आवाज चालू|आवाज चालू कर|बोला");
const END = P("bas|bas karo|bas itna|bas ho gaya|band karo|that's all|thats all|that is all|stop listening|done for now|बस|बस करो|बस इतना|बंद करो|पुरे|पुरे झाले|संपले|थांब");
const PAUSE = P("ruko|ruk jao|ruko zara|zara ruko|thoda ruko|ek minute|ek min|ek second|ek sec|ek minute ruko|do minute|baad mein|baad me|abhi nahi|wait|wait a minute|hold on|one minute|one second|रुको|रुक जाओ|ज़रा रुको|जरा रुको|थोड़ा रुको|एक मिनट|एक सेकंड|बाद में|अभी नहीं|थांबा|जरा थांबा|थांब जरा|एक मिनिट|नंतर");
const CONTINUE = P("aur ek|ek aur entry|aur likhna hai|haan aur ek|next|one more entry|और एक|एक और एंट्री|आणखी एक नोंद");
const HELP = P("help|madad|madad karo|kya bolu|kya bol sakti hoon|kya bol sakta hoon|kya bolna hai|what can i say|how does this work|मदद|क्या बोलूं|क्या बोल सकती हूँ|मदत|काय बोलू|काय बोलू शकते");
const LANG: [ScreenLang, string[]][] = [
  ["mr", P("marathi mein bolo|marathi me bolo|marathi mein|marathi me|marathi please|speak marathi|in marathi|मराठी में बोलो|मराठी में|मराठीत बोला|मराठीत|मराठी बोला")],
  ["hi", P("hindi mein bolo|hindi me bolo|hindi mein|hindi me|hindi please|speak hindi|in hindi|हिंदी में बोलो|हिंदी में|हिंदीत बोला|हिंदीत")],
  ["en", P("english mein bolo|english me bolo|english mein|english me|english please|speak english|in english|इंग्लिश में|अंग्रेज़ी में|इंग्रजीत बोला|इंग्रजीत")],
];
const NAV: [Destination, string[]][] = [
  ["records", P("records dikhao|record dikhao|records kholo|entries dikhao|sab entries|show records|open records|records|नोंदी दाखवा|नोंदी उघडा|रिकॉर्ड दिखाओ|रिकॉर्ड्स दिखाओ|एंट्री दिखाओ")],
  ["overview", P("overview|overview dikhao|saransh|saransh dikhao|show overview|open overview|summary dikhao|आढावा|आढावा दाखवा|सारांश|सारांश दिखाओ")],
  ["people", P("log dikhao|logon ko dikhao|ghar dikhao|sab ghar|people|show people|people and jobs|log aur kaam|लोक दाखवा|घर दिखाओ|लोग दिखाओ")],
  ["settings", P("settings|settings kholo|open settings|सेटिंग्ज|सेटिंग्स|सेटिंग्ज उघडा")],
  ["assistant", P("home|ghar wapas|wapas jao|go back home|assistant|main screen|सहाय्यक|होम|वापस जाओ|मागे जा")],
];
const OPEN = P("kholo|khol do|dikhao|open|show|उघडा|दाखवा|खोलो|दिखाओ");

function whole(n: string, words: string[]): boolean {
  return words.includes(n);
}

/** A whole-utterance command, or null. `parties` lets "Sharma ji kholo" open that person. */
export function parseCommand(text: string, parties: Household[] = []): Command | null {
  const n = normalize(text);
  if (!n) return null;
  const tokens = n.split(" ");
  if (tokens.length > 5) return null; // commands are short; longer sentences are requests
  if (whole(n, REPLAY)) return { kind: "replay" };
  if (whole(n, DETAIL)) return { kind: "detail" };
  if (whole(n, MUTE)) return { kind: "mute" };
  if (whole(n, UNMUTE)) return { kind: "unmute" };
  if (whole(n, PAUSE)) return { kind: "pause" };
  if (whole(n, END)) return { kind: "end" };
  if (whole(n, CONTINUE)) return { kind: "continue" };
  if (whole(n, HELP)) return { kind: "help" };
  for (const [lang, words] of LANG) if (whole(n, words)) return { kind: "language", lang };
  for (const [to, words] of NAV) if (whole(n, words)) return { kind: "navigate", to };
  // "Sharma ji kholo", "open Ramesh bhai", "रमेश भाऊ दाखवा"
  if (tokens.some((t) => OPEN.includes(t))) {
    const filler = new Set([...OPEN, ...P("ka|ki|ke|page|ko|ka page|का|की|के|चा|ची|चे|पेज")]);
    const rest = text.split(/\s+/).filter((w) => !filler.has(normalize(w))).join(" ").trim();
    const hit = rest ? findParty(rest, parties) : null;
    if (hit) return { kind: "navigate", to: "people", partyId: hit.id, partyName: hit.name };
  }
  return null;
}
