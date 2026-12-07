// POST /functions/v1/availability
// Body: { check_in, check_out, adults, children, stay_type: 'hotel' | 'airbnb' }
// Returns live free-unit counts and prices. Unavailable types are never marked bookable.
// When nothing fits, returns alternative date windows of the same length.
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
const addDays = (iso: string, n: number) => {
  const d = new Date(iso + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};
// Nairobi is UTC+3 with no DST.
const todayNairobi = () => new Date(Date.now() + 3 * 3600e3).toISOString().slice(0, 10);
const nightsBetween = (a: string, b: string) =>
  Math.round((Date.parse(b + "T00:00:00Z") - Date.parse(a + "T00:00:00Z")) / 86400000);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  let b: Record<string, unknown>;
  try {
    b = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  const checkIn = String(b.check_in ?? "");
  const checkOut = String(b.check_out ?? "");
  const adults = Number(b.adults ?? 1);
  const children = Number(b.children ?? 0);
  const category =
    b.stay_type === "airbnb" ? "furnished_apartment" : b.stay_type === "hotel" ? "hotel_room" : null;

  if (!category) return json({ error: "invalid_stay_type" }, 400);
  if (!ISO.test(checkIn) || !ISO.test(checkOut)) return json({ error: "invalid_dates" }, 400);
  if (checkIn < todayNairobi()) return json({ error: "past_date" }, 400);
  const nights = nightsBetween(checkIn, checkOut);
  if (nights < 1 || nights > 90) return json({ error: "invalid_dates" }, 400);
  if (!Number.isInteger(adults) || adults < 1 || adults > 20 ||
      !Number.isInteger(children) || children < 0 || children > 20) {
    return json({ error: "invalid_guests" }, 400);
  }

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: allowed, error: rlErr } = await sb.rpc("rate_limit_allow", {
    p_bucket: await clientKey(req, "availability"), p_max: 120, p_window: "10 minutes",
  });
  if (rlErr) console.error("rate limit error", rlErr);
  if (!rlErr && allowed === false) return json({ error: "rate_limited" }, 429);

  const search = async (ci: string, co: string) => {
    const { data, error } = await sb.rpc("search_availability", {
      p_check_in: ci,
      p_check_out: co,
      p_adults: adults,
      p_children: children,
      p_category: category,
    });
    if (error) throw error;
    return (data ?? []) as Array<Record<string, any>>;
  };

  try {
    const rows = await search(checkIn, checkOut);
    const results = rows.map((r) => ({
      slug: r.slug,
      name: r.type_name,
      description: r.description,
      bed_configuration: r.bed_configuration,
      max_adults: r.max_adults,
      max_children: r.max_children,
      fits_guests: r.fits_guests,
      nights: r.nights,
      total_kes: Number(r.total_kes),
      avg_nightly_kes: Number(r.avg_nightly_kes),
      available_units: r.available_units,
      bookable: r.fits_guests && r.available_units > 0,
    }));
    const anyBookable = results.some((r) => r.bookable);

    let suggestions: Array<{ check_in: string; check_out: string; types: string[] }> = [];
    if (!anyBookable) {
      const shifts = [-2, -1, 1, 2, 3, 7];
      const alternatives = await Promise.all(
        shifts.map(async (s) => {
          const ci = addDays(checkIn, s);
          const co = addDays(checkOut, s);
          if (ci < todayNairobi()) return null;
          const alt = await search(ci, co);
          const types = alt.filter((r) => r.fits_guests && r.available_units > 0).map((r) => r.slug);
          return types.length ? { check_in: ci, check_out: co, types } : null;
        }),
      );
      suggestions = alternatives.filter((x): x is NonNullable<typeof x> => x !== null).slice(0, 3);
    }

    return json({
      check_in: checkIn,
      check_out: checkOut,
      nights,
      results,
      any_bookable: anyBookable,
      suggestions,
      whatsapp_fallback: !anyBookable && suggestions.length === 0,
    });
  } catch (err) {
    console.error("availability error", err);
    return json({ error: "server_error" }, 500);
  }
});
