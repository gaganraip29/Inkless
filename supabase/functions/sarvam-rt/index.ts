// Sarvam's LIVE speech-to-text through our server, so a logged-in phone gets words while she speaks (about 1.5 s
// faster per turn than recording, waiting and uploading) and the Sarvam key still never leaves the server.
//
//   wss://<project>.supabase.co/functions/v1/sarvam-rt?language_code=kn-IN&model=saaras:v4&sample_rate=16000&...
//   subprotocols: ["mh-relay", "jwt.<her access token>"]   (a browser cannot set headers on a WebSocket)
//
// Deploy with JWT verification OFF (the gateway cannot read a token from the subprotocol); this function checks
// the token itself with the auth server before anything else, takes one call from her daily Sarvam allowance
// (public.sarvam_take, the same counter as the "sarvam" function), then joins her socket to Sarvam's and passes
// messages both ways. A session ends after 30 s or about 30 s of audio, whichever comes first, so one allowance
// cannot stream for long. Nothing is stored. Secrets: SARVAM_API_KEY (+ optional SARVAM_API_KEY_2), SARVAM_DAILY_LIMIT.

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? "";
const KEYS = [Deno.env.get("SARVAM_API_KEY") ?? "", Deno.env.get("SARVAM_API_KEY_2") ?? ""].filter(Boolean);
const DAILY_LIMIT = Number(Deno.env.get("SARVAM_DAILY_LIMIT") ?? "300");
const UPSTREAM = "wss://api.sarvam.ai/speech-to-text-realtime/ws";
const PASS = ["language_code", "model", "sample_rate", "encoding", "silence_duration_ms", "keyterms"];
const MAX_SESSION_MS = 30_000;
const MAX_IN_BYTES = 1_400_000; // ~30 s of 16 kHz 16-bit audio, base64 in JSON
const MAX_QUEUED = 200; // client messages held while Sarvam's socket opens

const text = (status: number, body: string) => new Response(body, { status, headers: { "Content-Type": "text/plain" } });

/** The user id behind an access token, checked by the auth server (signature, expiry, revoked sessions). */
async function userOf(token: string): Promise<string | null> {
  if (!/^[\w-]+\.[\w-]+\.[\w-]+$/.test(token)) return null;
  const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY || SERVICE_KEY, Authorization: `Bearer ${token}` } });
  if (!r.ok) return null;
  const u = await r.json().catch(() => null);
  return typeof u?.id === "string" ? u.id : null;
}

/** Only Sarvam's own options are passed on, each with a sane size. */
function upstreamUrl(req: URL): string | null {
  const q = new URLSearchParams();
  for (const k of PASS) {
    const v = req.searchParams.get(k);
    if (v == null) continue;
    if (v.length > (k === "keyterms" ? 4000 : 40)) return null;
    q.set(k, v);
  }
  if (!q.get("language_code")) return null;
  return `${UPSTREAM}?${q}`;
}

Deno.serve(async (req) => {
  if ((req.headers.get("upgrade") ?? "").toLowerCase() !== "websocket") return text(426, "websocket only");
  if (!KEYS.length) return text(503, "not_configured");
  const protocols = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((s) => s.trim());
  const token = protocols.find((p) => p.startsWith("jwt."))?.slice(4) ?? "";
  if (!protocols.includes("mh-relay") || !token) return text(401, "signed_out");
  const user = await userOf(token);
  if (!user) return text(401, "signed_out");
  const target = upstreamUrl(new URL(req.url));
  if (!target) return text(400, "bad_options");

  const take = await fetch(`${SUPABASE_URL}/rest/v1/rpc/sarvam_take`, {
    method: "POST",
    headers: { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify({ p_user: user, p_limit: DAILY_LIMIT }),
  });
  if (!take.ok) return text(502, "quota");
  if ((await take.json()) !== true) return text(429, "daily_limit");

  const { socket: phone, response } = Deno.upgradeWebSocket(req, { protocol: "mh-relay" });
  let sarvam: WebSocket | null = null;
  let sarvamOpen = false;
  let closed = false;
  let inBytes = 0;
  const queue: string[] = [];

  const closeAll = (code = 1000, reason = "") => {
    if (closed) return;
    closed = true;
    clearTimeout(limit);
    try { if (sarvamOpen && sarvam) sarvam.send(JSON.stringify({ event: "end" })); } catch { /* gone */ }
    try { sarvam?.close(); } catch { /* gone */ }
    try { if (phone.readyState <= WebSocket.OPEN) phone.close(code, reason); } catch { /* gone */ }
  };
  const limit = setTimeout(() => closeAll(1000, "time_limit"), MAX_SESSION_MS);

  // First key; if Sarvam refuses it before the stream opens (no credit, revoked), the backup key once.
  const connect = (i: number) => {
    const ws = new WebSocket(target, [`api-subscription-key.${KEYS[i]}`]);
    sarvam = ws;
    ws.onopen = () => {
      if (closed) { ws.close(); return; }
      sarvamOpen = true;
      for (const m of queue.splice(0)) ws.send(m);
    };
    ws.onmessage = (m) => { if (!closed && phone.readyState === WebSocket.OPEN) phone.send(typeof m.data === "string" ? m.data : m.data); };
    ws.onclose = () => {
      if (closed) return;
      if (!sarvamOpen && i + 1 < KEYS.length) return connect(i + 1);
      closeAll(1011, sarvamOpen ? "upstream_closed" : "upstream_refused");
    };
    ws.onerror = () => { /* onclose follows */ };
  };

  phone.onopen = () => connect(0);
  phone.onmessage = (m) => {
    if (closed) return;
    const data = typeof m.data === "string" ? m.data : "";
    if (!data) return; // the app sends JSON text only
    inBytes += data.length;
    if (inBytes > MAX_IN_BYTES) return closeAll(1009, "too_much_audio");
    if (sarvamOpen && sarvam) sarvam.send(data);
    else if (queue.length < MAX_QUEUED) queue.push(data);
  };
  phone.onclose = () => closeAll();
  phone.onerror = () => closeAll();
  return response;
});
