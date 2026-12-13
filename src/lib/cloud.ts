// Optional account and cloud copy (Supabase, Mumbai region). See docs/server-setup.md.
//
// Phone first: the diary on the phone stays the main copy and works with no internet; sync.ts copies it to the
// server when there is a connection, and back onto a new phone after log-in. Without VITE_SUPABASE_URL and
// VITE_SUPABASE_ANON_KEY in the build, none of this shows and the app works exactly as before.
//
// Log-in is a phone number and a 6-digit PIN. The PIN is only ever sent to our own server function
// (pin-auth), which locks the account after repeated wrong PINs and turns PIN + server-side secret into the
// real password. The anon key in the app is public by design; every row is protected by Row Level Security.
//
// On Android there is also "Continue with Google" (native/google.ts). It is a separate account from the
// phone + PIN one; both get the same kind of session and the same Row Level Security.
const env = import.meta.env ?? {};
export const SUPABASE_URL: string = String(env.VITE_SUPABASE_URL ?? "").replace(/\/+$/, "");
export const SUPABASE_ANON_KEY: string = String(env.VITE_SUPABASE_ANON_KEY ?? "");
export const cloudConfigured = (): boolean => /^https:\/\//.test(SUPABASE_URL) && SUPABASE_ANON_KEY.length > 20;

/** Put in Keys.sarvam when Sarvam is reached through our server (the key stays on the server). */
export const CLOUD_KEY = "cloud:proxy";
export const isCloudKey = (k: string): boolean => k === CLOUD_KEY;

// ---------------------------------------------------------------- phone and PIN rules (same as the server's)

/** An Indian mobile number as +91XXXXXXXXXX, or null. Accepts spaces, dashes, a leading 0 or +91. */
export function normalizePhone(raw: string): string | null {
  let d = raw.replace(/\D/g, "");
  if (d.length === 12 && d.startsWith("91")) d = d.slice(2);
  else if (d.length === 11 && d.startsWith("0")) d = d.slice(1);
  return /^[6-9]\d{9}$/.test(d) ? `+91${d}` : null;
}

/** "+91 98••••3210" for the screen. */
export const maskPhone = (p: string): string => (p.length === 13 ? `+91 ${p.slice(3, 5)}••••${p.slice(9)}` : p);

/** Why a PIN is not accepted: not 6 digits, or too easy to guess. */
export function pinProblem(pin: string): "length" | "weak" | null {
  if (!/^\d{6}$/.test(pin)) return "length";
  if (/^(\d)\1{5}$/.test(pin)) return "weak"; // 000000, 111111
  const up = "0123456789012345", down = "9876543210987654";
  if (up.includes(pin) || down.includes(pin)) return "weak"; // 123456, 654321
  if (["121212", "112233", "123123", "696969", "007007", "786786"].includes(pin)) return "weak";
  return null;
}

// ---------------------------------------------------------------- session

export interface Session {
  access_token: string;
  refresh_token: string;
  expires_at: number; // epoch seconds
  user_id: string;
  phone: string; // "" for a Google account
  email?: string; // Google accounts only
}

const SKEY = "mera-hisaab-session";
const listeners = new Set<(s: Session | null) => void>();

function readSession(): Session | null {
  try {
    const s = JSON.parse(localStorage.getItem(SKEY) ?? "null");
    return s && typeof s.access_token === "string" && typeof s.refresh_token === "string" ? s : null;
  } catch {
    return null;
  }
}
let session: Session | null = readSession();

function setSession(s: Session | null) {
  session = s;
  try {
    if (s) localStorage.setItem(SKEY, JSON.stringify(s));
    else localStorage.removeItem(SKEY);
  } catch { /* storage blocked: this session only */ }
  listeners.forEach((fn) => fn(s));
}

export const getSession = (): Session | null => session;
export function onSession(fn: (s: Session | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Tests only. */
export function _setSession(s: Session | null) {
  setSession(s);
}

// The legacy anon key is a JWT and may go in Authorization; a new "sb_publishable_…" key must only go in apikey.
const baseHeaders = (token?: string): Record<string, string> => {
  const bearer = token ?? (SUPABASE_ANON_KEY.startsWith("eyJ") ? SUPABASE_ANON_KEY : "");
  return bearer ? { apikey: SUPABASE_ANON_KEY, Authorization: `Bearer ${bearer}` } : { apikey: SUPABASE_ANON_KEY };
};

// ---------------------------------------------------------------- log in / create account

export type AuthError = "bad_phone" | "bad_pin" | "weak_pin" | "exists" | "no_account" | "wrong_pin" | "locked" | "network" | "server" | "not_configured";
export type AuthResult = { ok: true; session: Session } | { ok: false; error: AuthError; retryAfter?: number; triesLeft?: number };

export async function pinAuth(action: "signup" | "login", phoneRaw: string, pin: string): Promise<AuthResult> {
  if (!cloudConfigured()) return { ok: false, error: "not_configured" };
  const phone = normalizePhone(phoneRaw);
  if (!phone) return { ok: false, error: "bad_phone" };
  const pp = pinProblem(pin);
  if (pp === "length") return { ok: false, error: "bad_pin" };
  if (pp === "weak" && action === "signup") return { ok: false, error: "weak_pin" };
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/functions/v1/pin-auth`, {
      method: "POST",
      headers: { ...baseHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ action, phone, pin }),
    });
  } catch {
    return { ok: false, error: "network" };
  }
  let body: Record<string, unknown> = {};
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) {
    const e = String(body.error ?? "server") as AuthError;
    const known: AuthError[] = ["bad_phone", "bad_pin", "weak_pin", "exists", "no_account", "wrong_pin", "locked"];
    return { ok: false, error: known.includes(e) ? e : "server", retryAfter: num(body.retry_after), triesLeft: num(body.tries_left) };
  }
  const s = toSession(body, phone);
  if (!s) return { ok: false, error: "server" };
  setSession(s);
  return { ok: true, session: s };
}

/** Exchanges a Google ID token for a session. `nonce` is the original of the hash Google was given. */
export async function googleAuth(idToken: string, nonce: string): Promise<AuthResult> {
  if (!cloudConfigured()) return { ok: false, error: "not_configured" };
  let res: Response;
  try {
    res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=id_token`, {
      method: "POST",
      headers: { ...baseHeaders(), "Content-Type": "application/json" },
      body: JSON.stringify({ provider: "google", id_token: idToken, nonce }),
    });
  } catch {
    return { ok: false, error: "network" };
  }
  let body: Record<string, unknown> = {};
  try { body = await res.json(); } catch { /* not JSON */ }
  if (!res.ok) return { ok: false, error: "server" };
  const email = (body.user as { email?: unknown } | undefined)?.email;
  const s = toSession(body, "", typeof email === "string" ? email : undefined);
  if (!s) return { ok: false, error: "server" };
  setSession(s);
  return { ok: true, session: s };
}

const num = (v: unknown): number | undefined => (typeof v === "number" && Number.isFinite(v) ? v : undefined);

function toSession(b: Record<string, unknown>, phone: string, email?: string): Session | null {
  const user = (b.user ?? {}) as { id?: string };
  if (typeof b.access_token !== "string" || typeof b.refresh_token !== "string" || !user.id) return null;
  const expiresIn = num(b.expires_in) ?? 3600;
  return { access_token: b.access_token, refresh_token: b.refresh_token, expires_at: Math.floor(Date.now() / 1000) + expiresIn, user_id: user.id, phone, ...(email ? { email } : {}) };
}

let refreshing: Promise<string | null> | null = null;

/** A valid access token, refreshed when it is about to expire; null when logged out or the refresh failed. */
export async function accessToken(): Promise<string | null> {
  const s = session;
  if (!s) return null;
  if (s.expires_at - 60 > Date.now() / 1000) return s.access_token;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=refresh_token`, {
        method: "POST",
        headers: { ...baseHeaders(), "Content-Type": "application/json" },
        body: JSON.stringify({ refresh_token: s.refresh_token }),
      });
      if (res.status === 400 || res.status === 401) { setSession(null); return null; } // revoked: log in again
      if (!res.ok) return null; // server trouble: try later, keep the session
      const next = toSession(await res.json(), s.phone, s.email);
      if (!next) return null;
      setSession(next);
      return next.access_token;
    } catch {
      return null; // offline: try later
    } finally {
      refreshing = null;
    }
  })();
  return refreshing;
}

/** Logs out on this phone. The diary on the phone is kept; the cloud copy is kept. */
export async function logout(): Promise<void> {
  const token = session?.access_token;
  setSession(null);
  if (token) {
    try { await fetch(`${SUPABASE_URL}/auth/v1/logout`, { method: "POST", headers: baseHeaders(token) }); } catch { /* offline */ }
  }
}

/** Deletes the account and every record in the cloud copy (the diary on this phone is kept). */
export async function deleteAccount(): Promise<boolean> {
  const token = await accessToken();
  if (!token) return false;
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/delete-account`, { method: "POST", headers: baseHeaders(token) });
    if (!res.ok) return false;
  } catch {
    return false;
  }
  setSession(null);
  return true;
}

/** The database (PostgREST), as the logged-in user: Row Level Security limits every call to her own rows. */
export async function rest(path: string, init: RequestInit = {}): Promise<Response> {
  const token = await accessToken();
  if (!token) throw new Error("signed out");
  return fetch(`${SUPABASE_URL}/rest/v1/${path}`, { ...init, headers: { ...baseHeaders(token), ...(init.headers as Record<string, string> | undefined) } });
}

/**
 * The server allows each account SARVAM_DAILY_LIMIT Sarvam calls a day, counted by the India date. Once it says
 * "daily_limit", the app stops asking until midnight (India time) and works the way it does without Sarvam:
 * the phone's own listening and voice, and the offline rules. Kept in memory, so reopening the app checks again
 * (after the limit was raised on the server).
 */
let limitedUntil = 0;
export function nextIndiaMidnight(now = Date.now()): number {
  const ist = 330 * 60_000;
  return Math.floor((now + ist) / 86_400_000 + 1) * 86_400_000 - ist;
}
export const cloudLimited = (): boolean => Date.now() < limitedUntil;
export function _setCloudLimited(on: boolean) { limitedUntil = on ? nextIndiaMidnight() : 0; }

/** Sarvam through our server (functions/v1/sarvam/<path>): the Sarvam key never leaves the server. */
export async function sarvamViaCloud(path: "speech-to-text" | "text-to-speech" | "v1/chat/completions", init: RequestInit): Promise<Response> {
  if (cloudLimited()) throw new Error("daily_limit");
  const token = await accessToken();
  if (!token) throw new Error("signed out");
  const res = await fetch(`${SUPABASE_URL}/functions/v1/sarvam/${path}`, { ...init, headers: { ...baseHeaders(token), ...(init.headers as Record<string, string> | undefined) } });
  if (res.status === 429 && /daily_limit/.test(await res.clone().text().catch(() => ""))) _setCloudLimited(true);
  return res;
}
