// "Always answer in my language": by default every reply follows the language of her last sentence (she can mix
// Hindi and Kannada freely). Someone who picked Kannada and wants Kannada answers even when they type or speak
// Hinglish turns this on in Settings; the app still understands every language, it only answers in hers.
const KEY = "mh.replyLock";
export function readReplyLock(): boolean {
  try { return localStorage.getItem(KEY) === "1"; } catch { return false; }
}
export function writeReplyLock(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage blocked */ }
}
