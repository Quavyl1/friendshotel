// Offers (replaces the Make offer webhooks).
// GET  /functions/v1/offers                        → published offers inside their date window (public, RLS enforced)
// POST /functions/v1/offers  Authorization: Bearer <staff token>
//      actions: list (any active staff) | create, update (front desk: drafts only; manager or admin: any), set_status (manager or admin), delete (manager or admin)
import { createClient } from "npm:@supabase/supabase-js@2";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });

const CATEGORIES = ["chef-special", "sunday-family", "seasonal", "event", "room-package", "happy-hour", "corporate"];
const CTAS = ["order-whatsapp", "reserve-table", "book-now", "reserve-your-table", "check-availability", "call-reserve", "enquire-now", "whatsapp", "call"];
const WRITE_STATUSES = ["draft", "published"];
const ALL_STATUSES = ["draft", "published", "archived"];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO = /^\d{4}-\d{2}-\d{2}$/;
const MAX_IMAGE_BYTES = 2 * 1024 * 1024;
const IMAGE_TYPES: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const str = (v: unknown, max: number) => String(v ?? "").replace(/[\u0000-\u001f]/g, " ").trim().slice(0, max);

const SUPABASE_URL = Deno.env.get("SUPABASE_URL")!;
const publicImageUrl = (path: string | null) =>
  path ? `${SUPABASE_URL}/storage/v1/object/public/offer-images/${path}` : "";

function shape(o: Record<string, any>) {
  return {
    id: o.id,
    title: o.title,
    category: o.category,
    description: o.description,
    price: o.price_text ?? "",
    startDate: o.start_date,
    endDate: o.end_date,
    imageUrl: publicImageUrl(o.image_path),
    ctaType: o.cta_type,
    status: o.status,
    createdAt: o.created_at,
  };
}

// Decodes a data:image/... URL. Returns null when it is not an accepted image.
function decodeImage(dataUrl: string): { bytes: Uint8Array; type: string } | null {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl);
  if (!m) return null;
  const bin = atob(m[2]);
  if (bin.length > MAX_IMAGE_BYTES) return null;
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { bytes, type: m[1] };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS });

  const service = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });

  // Public read: the anon key goes through RLS, so only published, in-window offers come back.
  if (req.method === "GET") {
    const anon = createClient(SUPABASE_URL, Deno.env.get("SUPABASE_ANON_KEY")!, { auth: { persistSession: false } });
    const { data, error } = await anon
      .from("offers")
      .select("id, title, category, description, price_text, start_date, end_date, image_path, cta_type, status, created_at")
      .order("start_date", { ascending: false, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(50);
    if (error) {
      console.error("offers read error", error);
      return json({ error: "server_error" }, 500);
    }
    return json({ offers: (data ?? []).map(shape) });
  }

  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  // Staff write path.
  const token = (req.headers.get("authorization") ?? "").replace(/^Bearer\s+/i, "").trim();
  if (!token) return json({ error: "unauthorized" }, 401);
  const { data: userData, error: userErr } = await service.auth.getUser(token);
  if (userErr || !userData?.user) return json({ error: "unauthorized" }, 401);
  const uid = userData.user.id;

  const { data: profile } = await service.from("staff_profiles").select("role, is_active").eq("id", uid).maybeSingle();
  if (!profile || !profile.is_active) return json({ error: "forbidden" }, 403);
  const canWrite = profile.role === "manager" || profile.role === "admin";
  // Front desk may save drafts only; a manager or admin publishes them.
  const canDraft = canWrite || profile.role === "front_desk";

  let b: Record<string, any>;
  try {
    b = await req.json();
  } catch {
    return json({ error: "invalid_json" }, 400);
  }

  try {
    switch (b.action) {
      case "list": {
        const { data, error } = await service
          .from("offers")
          .select("id, title, category, description, price_text, start_date, end_date, image_path, cta_type, status, created_at")
          .order("created_at", { ascending: false })
          .limit(200);
        if (error) throw error;
        return json({ offers: (data ?? []).map(shape), role: profile.role });
      }

      case "create": {
        if (!canDraft) return json({ error: "forbidden" }, 403);
        const title = str(b.title, 120);
        const description = str(b.description, 400);
        const category = String(b.category ?? "");
        const cta = String(b.ctaType ?? "check-availability");
        const status = String(b.status ?? "draft");
        const start = b.startDate ? String(b.startDate) : null;
        const end = b.endDate ? String(b.endDate) : null;
        if (title.length < 2 || description.length < 2) return json({ error: "invalid_request", detail: "title_and_description" }, 400);
        if (!CATEGORIES.includes(category) || !CTAS.includes(cta) || !WRITE_STATUSES.includes(status)) {
          return json({ error: "invalid_request", detail: "category_cta_or_status" }, 400);
        }
        if ((start && !ISO.test(start)) || (end && !ISO.test(end)) || (start && end && end < start)) {
          return json({ error: "invalid_request", detail: "dates" }, 400);
        }
        if (!canWrite && status !== "draft") {
          return json({ error: "forbidden", detail: "publish_requires_manager" }, 403);
        }

        // Optional photo: decode and validate before anything is written.
        let image: { bytes: Uint8Array; type: string } | null = null;
        if (b.imageData) {
          image = decodeImage(String(b.imageData));
          if (!image) return json({ error: "invalid_image" }, 400);
        }

        const id = crypto.randomUUID();
        let imagePath: string | null = null;
        if (image) {
          imagePath = `${id}.${IMAGE_TYPES[image.type]}`;
          const { error: upErr } = await service.storage
            .from("offer-images")
            .upload(imagePath, image.bytes, { contentType: image.type, upsert: false });
          if (upErr) {
            console.error("offer image upload", upErr);
            return json({ error: "image_upload_failed" }, 500);
          }
        }

        const { data, error } = await service.from("offers").insert({
          id,
          title,
          category,
          description,
          price_text: str(b.price, 40),
          start_date: start,
          end_date: end,
          image_path: imagePath,
          cta_type: cta,
          status,
          created_by: uid,
        }).select("id, title, category, description, price_text, start_date, end_date, image_path, cta_type, status, created_at").single();
        if (error) {
          if (imagePath) await service.storage.from("offer-images").remove([imagePath]);
          console.error("offer insert", error);
          return json({ error: "server_error" }, 500);
        }
        return json({ offer: shape(data) }, 201);
      }

      case "update": {
        // Edits an existing offer. Front desk may edit drafts only, and the status does not change.
        // A manager or admin may edit any offer. Use set_status to publish or take an offer off the website.
        if (!canDraft) return json({ error: "forbidden" }, 403);
        if (!UUID.test(String(b.id ?? ""))) return json({ error: "invalid_request" }, 400);
        const { data: row, error: selErr } = await service.from("offers").select("id, status, image_path").eq("id", b.id).maybeSingle();
        if (selErr) throw selErr;
        if (!row) return json({ error: "not_found" }, 404);
        if (!canWrite && row.status !== "draft") return json({ error: "forbidden", detail: "published_requires_manager" }, 403);

        const title = str(b.title, 120);
        const description = str(b.description, 400);
        const category = String(b.category ?? "");
        const cta = String(b.ctaType ?? "check-availability");
        const start = b.startDate ? String(b.startDate) : null;
        const end = b.endDate ? String(b.endDate) : null;
        if (title.length < 2 || description.length < 2) return json({ error: "invalid_request", detail: "title_and_description" }, 400);
        if (!CATEGORIES.includes(category) || !CTAS.includes(cta)) {
          return json({ error: "invalid_request", detail: "category_or_cta" }, 400);
        }
        if ((start && !ISO.test(start)) || (end && !ISO.test(end)) || (start && end && end < start)) {
          return json({ error: "invalid_request", detail: "dates" }, 400);
        }

        // Photo: a new photo replaces the old one, removeImage clears it, and neither keeps the current photo.
        let image: { bytes: Uint8Array; type: string } | null = null;
        if (b.imageData) {
          image = decodeImage(String(b.imageData));
          if (!image) return json({ error: "invalid_image" }, 400);
        }
        let imagePath: string | null | undefined = undefined; // undefined = leave the column alone
        let newImagePath: string | null = null;
        if (image) {
          newImagePath = `${row.id}-${crypto.randomUUID()}.${IMAGE_TYPES[image.type]}`;
          const { error: upErr } = await service.storage
            .from("offer-images")
            .upload(newImagePath, image.bytes, { contentType: image.type, upsert: false });
          if (upErr) {
            console.error("offer image upload", upErr);
            return json({ error: "image_upload_failed" }, 500);
          }
          imagePath = newImagePath;
        } else if (b.removeImage === true) {
          imagePath = null;
        }

        const patch: Record<string, unknown> = {
          title,
          category,
          description,
          price_text: str(b.price, 40),
          start_date: start,
          end_date: end,
          cta_type: cta,
        };
        if (imagePath !== undefined) patch.image_path = imagePath;

        const { data, error } = await service.from("offers").update(patch)
          .eq("id", row.id)
          .select("id, title, category, description, price_text, start_date, end_date, image_path, cta_type, status, created_at")
          .maybeSingle();
        if (error || !data) {
          if (newImagePath) await service.storage.from("offer-images").remove([newImagePath]);
          if (error) {
            console.error("offer update", error);
            return json({ error: "server_error" }, 500);
          }
          return json({ error: "not_found" }, 404);
        }
        // Remove the old photo only after the offer points at the new one.
        if (imagePath !== undefined && row.image_path && row.image_path !== imagePath) {
          await service.storage.from("offer-images").remove([row.image_path]);
        }
        return json({ offer: shape(data) });
      }

      case "set_status": {
        if (!canWrite) return json({ error: "forbidden" }, 403);
        if (!UUID.test(String(b.id ?? "")) || !ALL_STATUSES.includes(b.status)) {
          return json({ error: "invalid_request" }, 400);
        }
        const { data, error } = await service.from("offers").update({ status: b.status })
          .eq("id", b.id)
          .select("id, title, category, description, price_text, start_date, end_date, image_path, cta_type, status, created_at")
          .maybeSingle();
        if (error) throw error;
        if (!data) return json({ error: "not_found" }, 404);
        return json({ offer: shape(data) });
      }

      case "delete": {
        if (!canWrite) return json({ error: "forbidden" }, 403);
        if (!UUID.test(String(b.id ?? ""))) return json({ error: "invalid_request" }, 400);
        const { data: row, error: selErr } = await service.from("offers").select("id, image_path").eq("id", b.id).maybeSingle();
        if (selErr) throw selErr;
        if (!row) return json({ error: "not_found" }, 404);
        const { error: delErr } = await service.from("offers").delete().eq("id", b.id);
        if (delErr) throw delErr;
        if (row.image_path) await service.storage.from("offer-images").remove([row.image_path]);
        return json({ ok: true });
      }

      default:
        return json({ error: "unknown_action" }, 400);
    }
  } catch (err) {
    console.error("offers handler error", err);
    return json({ error: "server_error" }, 500);
  }
});
