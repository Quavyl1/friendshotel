// Newsletter and offer signups (replaces the Make newsletter webhook).
// POST /functions/v1/newsletter-subscribe  { email, name?, source?, page?, website? (honeypot) }
// Public, no login. Rate limited per hashed IP. Only the service role writes the table.
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

async function clientKey(req: Request) {
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  return "newsletter:" + Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 32);
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let b: Record<string, any>;
  try {
    b = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  // Honeypot: bots that fill the hidden field get a success reply and nothing is stored.
  if (str(b.website, 200)) return json({ ok: true });

  const email = str(b.email, 254).toLowerCase();
  if (!EMAIL.test(email)) return json({ error: "invalid_email" }, 400);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: allowed, error: rlErr } = await sb.rpc("rate_limit_allow", {
    p_bucket: await clientKey(req), p_max: 10, p_window: "10 minutes",
  });
  if (rlErr) {
    // Fail closed: if the limiter is down, do not accept signups from anyone.
    console.error("rate limit error", rlErr);
    return json({ error: "unavailable" }, 503);
  }
  if (allowed !== true) return json({ error: "rate_limited" }, 429);

  const name = str(b.name, 80);
  const source = str(b.source, 40) || "website";
  const page = str(b.page, 80);
  const now = new Date().toISOString();

  const { data: existing, error: selErr } = await sb.from("newsletter_subscribers").select("id").eq("email", email).maybeSingle();
  if (selErr) {
    console.error("newsletter lookup", selErr);
    return json({ error: "server_error" }, 500);
  }

  const write = existing
    ? sb.from("newsletter_subscribers").update({ last_seen_at: now, unsubscribed_at: null, ...(name ? { name } : {}) }).eq("id", existing.id)
    : sb.from("newsletter_subscribers").insert({ email, name, source, page, last_seen_at: now });
  const { error } = await write;
  if (error) {
    console.error("newsletter write", error);
    return json({ error: "server_error" }, 500);
  }
  return json({ ok: true });
});
