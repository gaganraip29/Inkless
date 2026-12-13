// "Always answer in this language": on unless she turns it off in Settings. Replies, questions and the call back
// stay in the language she chose; it changes only when she chooses another, on screen or by asking. Turned off,
// every reply follows the language of her last sentence.
const KEY = "mh.replyLock";
export function readReplyLock(): boolean {
  try { return localStorage.getItem(KEY) !== "0"; } catch { return true; }
}
export function writeReplyLock(on: boolean) {
  try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* storage blocked */ }
}
