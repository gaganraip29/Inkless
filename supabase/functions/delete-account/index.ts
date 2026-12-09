// "Delete my account": removes the log-in and every record in the cloud copy (DPDP Act 2023, right to erasure).
// The diary on her phone is not touched. Deploy: supabase functions deploy delete-account (JWT verification ON).

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const SERVICE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY")!;

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const admin = { apikey: SERVICE_KEY, Authorization: `Bearer ${SERVICE_KEY}` };

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (req.method !== "POST") return json(405, { error: "method" });

  // Ask Supabase Auth who this is (checks the token is current and not logged out).
  const who = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: ANON_KEY, Authorization: req.headers.get("Authorization") ?? "" } });
  if (!who.ok) return json(401, { error: "signed_out" });
  const user = await who.json() as { id: string; user_metadata?: { phone?: string } };

  // Records and usage rows go with the user (ON DELETE CASCADE).
  const del = await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${user.id}`, { method: "DELETE", headers: admin });
  if (!del.ok) return json(502, { error: "server", detail: `delete ${del.status}` });
  const phone = user.user_metadata?.phone;
  if (phone) await fetch(`${SUPABASE_URL}/rest/v1/pin_guard?phone=eq.${encodeURIComponent(phone)}`, { method: "DELETE", headers: admin });
  return json(200, { ok: true });
});
