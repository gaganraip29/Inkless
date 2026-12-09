// "Send on WhatsApp" in as few taps as possible: the person's number is saved once, then one tap opens WhatsApp
// in that person's chat with the message already typed; she only taps Send (WhatsApp never lets an app press Send).
import { Echo, isNative } from "../native/echo";

/**
 * A phone number as WhatsApp wants it: digits only, with the country code, no "+" and no leading 0.
 * Indian numbers can be typed the everyday way ("98765 43210", "098765-43210", "+91 98765 43210").
 * Returns null when it cannot be a phone number.
 */
export function waNumber(input: string | null | undefined): string | null {
  if (!input) return null;
  const plus = input.trim().startsWith("+") || input.trim().startsWith("00");
  let d = input.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  if (!plus) {
    if (d.length === 11 && d.startsWith("0")) d = d.slice(1); // 0 98765 43210
    if (d.length === 10) return /^[6-9]/.test(d) ? "91" + d : null; // an Indian mobile number
    if (d.length === 12 && d.startsWith("91")) return /^91[6-9]/.test(d) ? d : null;
  }
  return d.length >= 8 && d.length <= 15 && !d.startsWith("0") ? d : null;
}

/** "+91 98765 43210" for showing a saved number. */
export function showNumber(wa: string): string {
  return wa.startsWith("91") && wa.length === 12 ? `+91 ${wa.slice(2, 7)} ${wa.slice(7)}` : `+${wa}`;
}

/** The click-to-chat link (https://wa.me/<number>?text=...), WhatsApp's documented format. */
export function waLink(wa: string, text: string): string {
  return `https://wa.me/${wa}?text=${encodeURIComponent(text)}`;
}

/** Opens WhatsApp in this person's chat with the text typed in. Inside the app it goes straight to WhatsApp. */
export async function sendOnWhatsApp(wa: string, text: string): Promise<boolean> {
  if (isNative()) {
    try { await Echo.openWhatsApp({ phone: wa, text }); return true; } catch { /* fall through to the link */ }
  }
  const w = window.open(waLink(wa, text), "_blank", "noopener");
  if (!w) window.location.href = waLink(wa, text);
  return true;
}

/** Can this phone offer "Pick from contacts"? (the Android app; the browser's own picker on Chrome for Android) */
export function canPickContact(): boolean {
  return isNative() || (typeof navigator !== "undefined" && "contacts" in navigator && "ContactsManager" in window);
}

/** One number from the phone's contacts, or null when she backed out. */
export async function pickContactNumber(): Promise<{ phone: string; name: string } | null> {
  if (isNative()) {
    const r = await Echo.pickContact();
    return r.cancelled || !r.phone ? null : { phone: r.phone, name: r.name ?? "" };
  }
  const nav = navigator as Navigator & { contacts?: { select(p: string[], o: { multiple: boolean }): Promise<{ tel?: string[]; name?: string[] }[]> } };
  if (!nav.contacts) return null;
  const [c] = await nav.contacts.select(["tel", "name"], { multiple: false });
  return c?.tel?.[0] ? { phone: c.tel[0], name: c.name?.[0] ?? "" } : null;
}

// "Sharma ji ko hisaab WhatsApp karo": the assistant opens her page and asks it to send, once.
let sendRequest: { id: string; at: number } | null = null;
export function requestSend(id: string): void { sendRequest = { id, at: Date.now() }; }
/** True once, on the page of the person she asked to send to (within 10 s). */
export function takeSendRequest(id: string): boolean {
  const r = sendRequest;
  if (!r || r.id !== id || Date.now() - r.at > 10_000) return false;
  sendRequest = null;
  return true;
}
