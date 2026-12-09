// Sarvam through our server, so the Sarvam key is never inside the app. Deploy: supabase functions deploy sarvam
// (keep JWT verification ON: only a logged-in person can use it). Secrets: SARVAM_API_KEY, SARVAM_DAILY_LIMIT,
// and optionally SARVAM_API_KEY_2: a backup key, tried once when Sarvam refuses the first (no credit, rate limit, revoked).
//
//   POST /functions/v1/sarvam/speech-to-text        (multipart audio, as Sarvam expects)
//   POST /functions/v1/sarvam/text-to-speech        (JSON)
//   POST /functions/v1/sarvam/v1/chat/completions   (JSON)
//
// Only these three paths are passed on. Each person gets SARVAM_DAILY_LIMIT calls a day (default 300), counted in
// public.sarvam_usage, so one stolen log-in cannot spend the whole budget. Audio and text pass through; nothing is stored.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const KEYS = [Deno.env.get("SARVAM_API_KEY") ?? "", Deno.env.get("SARVAM_API_KEY_2") ?? ""].filter(Boolean);
// Statuses that mean "this key cannot be used right now", so the backup key is worth a try.
const KEY_PROBLEM = new Set([401, 402, 403, 429]);
const DAILY_LIMIT = Number(Deno.env.get("SARVAM_DAILY_LIMIT") ?? "300");
const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED = new Set(["speech-to-text", "text-to-speech", "v1/chat/completions"]);

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

/** The user id from the access token. The platform has already checked the token's signature (verify_jwt). */
function userOf(req: Request): string | null {
  const token = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
  const part = token.split(".")[1];
  if (!part) return null;
  try {
    const claims = JSON.parse(atob(part.replace(/-/g, "+").replace(/_/g, "/")));
    return claims.role === "authenticated" && typeof claims.sub === "string" && claims.exp * 1000 > Date.now() ? claims.sub : null;
  } catch {
    return null;
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method" });
  if (!KEYS.length) return json(503, { error: "not_configured" });
  const user = userOf(req);
  if (!user) return json(401, { error: "signed_out" });

  const path = new URL(req.url).pathname.replace(/^.*?\/sarvam\/?/, "");
  if (!ALLOWED.has(path)) return json(404, { error: "path" });

  const declared = Number(req.headers.get("content-length") ?? "0");
  if (declared > MAX_BYTES) return json(413, { error: "too_big" });
  const body = await req.arrayBuffer();
  if (body.byteLength > MAX_BYTES) return json(413, { error: "too_big" });

  const take = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sarvam_take`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user: user, p_limit: DAILY_LIMIT }),
  });
  if (!take.ok) return json(502, { error: "server", detail: `quota ${take.status}` });
  if ((await take.json()) !== true) return json(429, { error: "daily_limit" });

  const send = (key: string) => fetch(`https://api.sarvam.ai/${path}`, {
    method: "POST",
    headers: { "api-subscription-key": key, "Content-Type": req.headers.get("content-type") ?? "application/json" },
    body,
  });
  let res = await send(KEYS[0]);
  if (KEYS[1] && KEY_PROBLEM.has(res.status)) {
    await res.body?.cancel();
    res = await send(KEYS[1]);
  }
  return new Response(res.body, {
    status: res.status,
    headers: { ...CORS, "Content-Type": res.headers.get("content-type") ?? "application/json" },
  });
});
