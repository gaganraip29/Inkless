// "Continue with Google", Android only. The native side (GoogleSignInPlugin.kt) gets a Google ID token from the
// phone's own account sheet; cloud.ts exchanges it with Supabase. Without VITE_GOOGLE_WEB_CLIENT_ID in the build,
// the button does not show and login is phone + PIN as before.
import { Capacitor, registerPlugin } from "@capacitor/core";
import { cloudConfigured, googleAuth, type AuthResult } from "../lib/cloud";

const env = import.meta.env ?? {};
/** The "Web application" client ID from Google Cloud. Public by design (it is not the client secret). */
const CLIENT_ID = String(env.VITE_GOOGLE_WEB_CLIENT_ID ?? "").trim();

interface GoogleSignInPlugin {
  signIn(o: { clientId: string; nonce: string }): Promise<{ idToken: string }>;
}
const GoogleSignIn = registerPlugin<GoogleSignInPlugin>("GoogleSignIn");

export const googleAvailable = (): boolean => cloudConfigured() && CLIENT_ID !== "" && Capacitor.getPlatform() === "android";

export type GoogleResult = AuthResult | { ok: false; error: "cancelled" | "no_account" };

const hex = (b: ArrayBuffer | Uint8Array): string => Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join("");

export async function signInWithGoogle(): Promise<GoogleResult> {
  // Google is given the hash, Supabase the original: a token taken from elsewhere cannot be replayed.
  const nonce = hex(crypto.getRandomValues(new Uint8Array(32)));
  const hashed = hex(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(nonce)));
  let idToken: string;
  try {
    ({ idToken } = await GoogleSignIn.signIn({ clientId: CLIENT_ID, nonce: hashed }));
  } catch (e) {
    const code = (e as { code?: string }).code;
    return { ok: false, error: code === "cancelled" || code === "no_account" ? code : "server" };
  }
  return googleAuth(idToken, nonce);
}
