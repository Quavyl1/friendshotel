// POST /functions/v1/booking-request
// Creates a PENDING reservation with a 24-hour hold. Staff confirm it later.
// No payment is taken. Body: { room_type (slug), check_in, check_out, adults, children,
//   first_name, last_name, email, phone, special_requests?, stay_type, property_location? }
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });


// Hashed client key for rate limiting. The raw IP is never stored.
async function clientKey(req: Request, scope: string): Promise<string> {
  const ip = (req.headers.get("cf-connecting-ip") || req.headers.get("x-forwarded-for")?.split(",")[0] || "unknown").trim();
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(ip));
  const hex = Array.from(new Uint8Array(digest)).map((b) => b.toString(16).padStart(2, "0")).join("");
  return `${scope}:${hex.slice(0, 32)}`;
}

const ISO = /^\d{4}-\d{2}-\d{2}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const todayNairobi = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const clean = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const slug = clean(b.room_type, 60);
  const checkIn = clean(b.check_in, 10);
  const checkOut = clean(b.check_out, 10);
  const adults = Number(b.adults ?? 1);
  const children = Number(b.children ?? 0);
  const firstName = clean(b.first_name, 60);
  const lastName = clean(b.last_name, 60);
  const fullName = `${firstName} ${lastName}`.trim();
  const phone = clean(b.phone, 30);
  const email = clean(b.email, 120);
  const notes = clean(b.special_requests, 1000);
  const location = clean(b.property_location, 60);

  if (!slug) return json({ error: "room_required" }, 400);
  if (!ISO.test(checkIn) || !ISO.test(checkOut)) return json({ error: "invalid_dates" }, 400);
  if (checkIn < todayNairobi()) return json({ error: "past_date" }, 400);
  if (checkOut <= checkIn) return json({ error: "invalid_dates" }, 400);
  if (!Number.isInteger(adults) || adults < 1 || adults > 20 ||
      !Number.isInteger(children) || children < 0 || children > 20) {
    return json({ error: "invalid_guests" }, 400);
  }
  if (firstName.length < 2) return json({ error: "name_required" }, 400);
  if (phone.replace(/\D/g, "").length < 9) return json({ error: "phone_required" }, 400);
  if (!email) return json({ error: "email_required" }, 400);
  if (!EMAIL.test(email)) return json({ error: "invalid_email" }, 400);

  const specialRequests = [location ? `Location: ${location}.` : "", notes].filter(Boolean).join(" ");

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Abuse controls: at most 5 requests per IP in 10 minutes, and at most 3 open
  // (pending, unexpired) requests per phone number. Fails closed if the check errors.
  const { data: allowed, error: rlErr } = await sb.rpc("rate_limit_allow", {
    p_bucket: await clientKey(req, "booking"), p_max: 5, p_window: "10 minutes",
  });
  if (rlErr || allowed !== true) {
    if (rlErr) console.error("rate limit error", rlErr);
    return json({ error: rlErr ? "server_error" : "rate_limited" }, rlErr ? 503 : 429);
  }
  const { data: openCount, error: ocErr } = await sb.rpc("phone_open_requests", { p_phone: phone });
  if (ocErr) {
    console.error("open request check error", ocErr);
    return json({ error: "server_error" }, 503);
  }
  if (Number(openCount) >= 3) return json({ error: "too_many_open_requests" }, 429);

  const { data, error } = await sb.rpc("create_booking_request", {
    p_type_slug: slug,
    p_check_in: checkIn,
    p_check_out: checkOut,
    p_adults: adults,
    p_children: children,
    p_full_name: fullName,
    p_phone: phone,
    p_email: email || null,
    p_special_requests: specialRequests || null,
  });

  if (error) {
    if (error.code === "P0002") return json({ error: "no_availability" }, 409);
    if (error.code === "22023") return json({ error: "invalid_request", detail: error.message }, 400);
    console.error("booking error", error);
    return json({ error: "server_error" }, 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return json({
    reference: row.reservation_reference,
    status: "pending",
    nights: row.nights,
    total_kes: Number(row.total_kes),
    hold_expires_at: row.hold_expires_at,
  }, 201);
});
