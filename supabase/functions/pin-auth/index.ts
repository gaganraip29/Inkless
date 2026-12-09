// Log-in with a phone number and a 6-digit PIN, without SMS. Deploy: supabase functions deploy pin-auth --no-verify-jwt
//
//   POST { action: "signup" | "login", phone: "+91XXXXXXXXXX", pin: "482915" }
//   200  { access_token, refresh_token, expires_in, user: { id } }
//   4xx  { error: "bad_phone" | "bad_pin" | "weak_pin" | "exists" | "wrong_pin" | "locked", retry_after?, tries_left? }
//   POST { action: "reset", phone, pin } with header x-admin-secret: PIN_ADMIN_SECRET  → 200 { ok: true } (helpers only)
//
// Why a short PIN is safe enough here:
//   - The real Supabase password is HMAC-SHA256(PIN_PEPPER, phone:PIN). PIN_PEPPER is a server secret, so nobody can
//     try PINs against Supabase Auth directly; every try has to come through this function.
//   - 5 wrong PINs lock the number for 15 minutes, then longer each time (up to a day). Tries are counted per number.
//   - Public sign-ups are turned OFF in Supabase Auth; accounts are made only here (admin API).
//   - The account's e-mail is an internal name under a reserved domain that can never receive mail, so no
//     "reset password" mail can ever reach anyone.
// What it does not do: prove she owns the number (that needs SMS). A forgotten PIN is reset by an admin (see docs).

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;
const PEPPER = Deno.env.get("PIN_PEPPER") ?? "";
const DOMAIN = Deno.env.get("PIN_EMAIL_DOMAIN") ?? "phone.invalid";
const ADMIN_SECRET = Deno.env.get("PIN_ADMIN_SECRET") ?? ""; // only for "reset"; leave unset to turn resets off
const MAX_FAILS = 5;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const PHONE = /^\+91[6-9]\d{9}$/;
function weakPin(pin: string): boolean {
  if (/^(\d)\1{5}$/.test(pin)) return true;
  if ("0123456789012345".includes(pin) || "9876543210987654".includes(pin)) return true;
  return ["121212", "112233", "123123", "696969", "007007", "786786"].includes(pin);
}

async function password(phone: string, pin: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(PEPPER), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(`${phone}:${pin}`)));
  return btoa(String.fromCharCode(...mac)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
const emailOf = (phone: string) => `${phone.slice(1)}@${DOMAIN}`; // "919876543210@phone.invalid"

const admin = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

interface Guard { phone: string; fails: number; locked_until: string | null }
async function getGuard(phone: string): Promise<Guard> {
  const r = await fetch(`${SUPABASE_URL}/rest/v1/pin_guard?phone=eq.${encodeURIComponent(phone)}&select=phone,fails,locked_until`, { headers: admin });
  const rows = r.ok ? ((await r.json()) as Guard[]) : [];
  return rows[0] ?? { phone, fails: 0, locked_until: null };
}
async function putGuard(g: Guard): Promise<void> {
  await fetch(`${SUPABASE_URL}/rest/v1/pin_guard?on_conflict=phone`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
    body: JSON.stringify({ ...g, updated_at: new Date().toISOString() }),
  });
}

async function signIn(phone: string, pw: string): Promise<Response> {
  return fetch(`${SUPABASE_URL}/auth/v1/token?grant_type=password`, {
    method: "POST",
    headers: { apikey: ANON_KEY, "Content-Type": "application/json" },
    body: JSON.stringify({ email: emailOf(phone), password: pw }),
  });
}
async function sessionOut(r: Response) {
  const s = await r.json();
  return json(200, { access_token: s.access_token, refresh_token: s.refresh_token, expires_in: s.expires_in, user: { id: s.user?.id } });
}

// Forgotten PIN: a helper with PIN_ADMIN_SECRET sets a new PIN (docs/server-setup.md, "Reset a forgotten PIN").
// The diary and the cloud copy are untouched; only the PIN changes and the lock-out is cleared.
function sameText(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let x = 0;
  for (let i = 0; i < a.length; i++) x |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return x === 0;
}
async function resetPin(req: Request, phone: string, pin: string): Promise<Response> {
  if (ADMIN_SECRET.length < 32 || !sameText(req.headers.get("x-admin-secret") ?? "", ADMIN_SECRET)) return json(403, { error: "forbidden" });
  if (weakPin(pin)) return json(400, { error: "weak_pin" });
  const found = await fetch(`${SUPABASE_URL}/rest/v1/rpc/pin_user_id`, {
    method: "POST",
    headers: { ...admin, "Content-Type": "application/json" },
    body: JSON.stringify({ p_email: emailOf(phone) }),
  });
  const id = found.ok ? ((await found.json()) as string | null) : null;
  if (!id) return json(404, { error: "not_found" });
  const up = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${id}`, {
    method: "PUT",
    headers: { ...admin, "Content-Type": "application/json" },
    body: JSON.stringify({ password: await password(phone, pin) }),
  });
  if (!up.ok) return json(502, { error: "server", detail: `update ${up.status}` });
  await putGuard({ phone, fails: 0, locked_until: null });
  return json(200, { ok: true });
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method" });
  if (PEPPER.length < 32) return json(500, { error: "server", detail: "PIN_PEPPER is not set (32+ random characters)" });

  let body: { action?: string; phone?: string; pin?: string };
  try { body = await req.json(); } catch { return json(400, { error: "bad_request" }); }
  const action = body.action, phone = String(body.phone ?? ""), pin = String(body.pin ?? "");
  if (action !== "signup" && action !== "login" && action !== "reset") return json(400, { error: "bad_request" });
  if (!PHONE.test(phone)) return json(400, { error: "bad_phone" });
  if (!/^\d{6}$/.test(pin)) return json(400, { error: "bad_pin" });
  if (action === "reset") return resetPin(req, phone, pin);

  const g = await getGuard(phone);
  const now = Date.now();
  if (g.locked_until && Date.parse(g.locked_until) > now) {
    return json(429, { error: "locked", retry_after: Math.ceil((Date.parse(g.locked_until) - now) / 1000) });
  }
  const pw = await password(phone, pin);

  if (action === "signup") {
    if (weakPin(pin)) return json(400, { error: "weak_pin" });
    const made = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: "POST",
      headers: { ...admin, "Content-Type": "application/json" },
      body: JSON.stringify({ email: emailOf(phone), password: pw, email_confirm: true, user_metadata: { phone }, app_metadata: { login: "pin" } }),
    });
    if (made.status === 422 || made.status === 409) {
      // 422 is also what Supabase returns for an e-mail it will not accept (then change PIN_EMAIL_DOMAIN, see docs).
      const why = await made.text();
      if (/exists|already/i.test(why)) return json(409, { error: "exists" });
      return json(502, { error: "server", detail: `create ${made.status}: ${why.slice(0, 200)}` });
    }
    if (!made.ok) return json(502, { error: "server", detail: `create ${made.status}` });
    const s = await signIn(phone, pw);
    return s.ok ? sessionOut(s) : json(502, { error: "server", detail: `sign-in ${s.status}` });
  }

  // login: the same answer for "no such number" and "wrong PIN", so nobody can find out who uses the app.
  const s = await signIn(phone, pw);
  if (s.ok) {
    if (g.fails || g.locked_until) await putGuard({ phone, fails: 0, locked_until: null });
    return sessionOut(s);
  }
  if (s.status !== 400) return json(502, { error: "server", detail: `sign-in ${s.status}` });
  const fails = g.fails + 1;
  let locked_until: string | null = null;
  if (fails % MAX_FAILS === 0) {
    const minutes = Math.min(24 * 60, 15 * 2 ** (fails / MAX_FAILS - 1)); // 15 min, 30, 60 … at most a day
    locked_until = new Date(now + minutes * 60_000).toISOString();
  }
  await putGuard({ phone, fails, locked_until });
  if (locked_until) return json(429, { error: "locked", retry_after: Math.ceil((Date.parse(locked_until) - now) / 1000) });
  return json(401, { error: "wrong_pin", tries_left: MAX_FAILS - (fails % MAX_FAILS) });
});
