// Staff booking operations (Stage 3). Requires a signed-in staff member.
// POST /functions/v1/staff-bookings with header Authorization: Bearer <staff access token>
// Actions: list | transition | create | catalogue
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const STATUSES = ["pending", "confirmed", "checked_in", "checked_out", "cancelled", "rejected"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "unauthorized" }, 401);

  const sb = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  const { data: userData, error: userErr } = await sb.auth.getUser(token);
  if (userErr || !userData?.user) return json({ error: "unauthorized" }, 401);
  const uid = userData.user.id;

  const { data: profile } = await sb.from("staff_profiles").select("role, is_active").eq("id", uid).maybeSingle();
  if (!profile || !profile.is_active) return json({ error: "forbidden" }, 403);

  let b: Record<string, any>;
  try {
    b = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  try {
    switch (b.action) {
      case "catalogue": {
        const [{ data: types }, { data: sources }] = await Promise.all([
          sb.from("accommodation_types")
            .select("slug, name, category, max_adults, max_children, units(unit_code, display_name, status)")
            .eq("is_active", true).order("sort_order"),
          sb.from("booking_sources").select("code, label").eq("is_active", true),
        ]);
        return json({ accommodation_types: types ?? [], booking_sources: sources ?? [] });
      }

      case "list": {
        let q = sb.from("reservations")
          .select("id, reference, status, booking_source, check_in, check_out, adults, children, " +
                  "estimated_total_kes, hold_expires_at, special_requests, internal_notes, created_at, " +
                  "guests(full_name, phone, email), accommodation_types(name), reservation_units(units(unit_code))")
          .order("check_in", { ascending: true })
          .limit(300);
        if (b.status && STATUSES.includes(b.status)) q = q.eq("status", b.status);
        if (b.from && ISO.test(b.from)) q = q.gte("check_out", b.from);
        const { data, error } = await q;
        if (error) throw error;
        return json({ reservations: data ?? [] });
      }

      case "transition": {
        if (!UUID.test(String(b.reservation_id ?? "")) || !STATUSES.includes(b.to)) {
          return json({ error: "invalid_request" }, 400);
        }
        const { data, error } = await sb.rpc("staff_transition", {
          p_reservation: b.reservation_id, p_to: b.to, p_actor: uid, p_note: str(b.note, 300) || null,
        });
        if (error) {
          if (error.code === "P0005") return json({ error: "not_found" }, 404);
          if (error.code === "22023") return json({ error: "invalid_transition", detail: error.message }, 409);
          console.error("transition error", error);
          return json({ error: "server_error" }, 500);
        }
        const row = Array.isArray(data) ? data[0] : data;
        return json({ reference: row.reference, status: row.status });
      }

      case "create": {
        const { data, error } = await sb.rpc("staff_create_booking", {
          p_type_slug: str(b.room_type, 60),
          p_unit_code: str(b.unit_code, 40) || null,
          p_check_in: str(b.check_in, 10),
          p_check_out: str(b.check_out, 10),
          p_adults: Number(b.adults ?? 1),
          p_children: Number(b.children ?? 0),
          p_full_name: `${str(b.first_name, 60)} ${str(b.last_name, 60)}`.trim(),
          p_phone: str(b.phone, 30),
          p_email: str(b.email, 120) || null,
          p_source: str(b.source, 30),
          p_notes: str(b.notes, 1000) || null,
          p_actor: uid,
        });
        if (error) {
          if (error.code === "P0002") return json({ error: "no_availability" }, 409);
          if (error.code === "22023") return json({ error: "invalid_request", detail: error.message }, 400);
          console.error("create error", error);
          return json({ error: "server_error" }, 500);
        }
        const row = Array.isArray(data) ? data[0] : data;
        return json({ reference: row.reservation_reference, unit_code: row.unit_code, total_kes: Number(row.total_kes), nights: row.nights }, 201);
      }

      default:
        return json({ error: "unknown_action" }, 400);
    }
  } catch (err) {
    console.error("staff-bookings error", err);
    return json({ error: "server_error" }, 500);
  }
});
