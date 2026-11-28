import { createHmac, timingSafeEqual } from "node:crypto";
import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Cal.com webhook: every booking of the free consultation becomes an enquiry in the staff
 * dashboard (table "leads", source "booking"); reschedules and cancellations update it.
 *
 * Set up in Cal.com → Settings → Developer → Webhooks, subscriber URL
 * https://<site>/api/cal/webhook, events Booking created / rescheduled / cancelled, with a
 * secret. The same secret goes in the CAL_WEBHOOK_SECRET environment variable; requests
 * without a matching signature (header x-cal-signature-256, HMAC-SHA256 of the body) are refused.
 */

type Json = Record<string, unknown>;

const obj = (v: unknown): Json => (v && typeof v === "object" && !Array.isArray(v) ? (v as Json) : {});

/** A booking-form answer as text: Cal.com sends { label, value } (value can itself be { value, optionValue }) */
function answer(r: unknown): string {
  const v = r && typeof r === "object" && "value" in (r as Json) ? (r as Json).value : r;
  if (v == null) return "";
  if (typeof v === "string") return v.trim();
  if (Array.isArray(v)) return v.map(String).join(", ");
  if (typeof v === "object") {
    const o = v as Json;
    if ("firstName" in o || "lastName" in o) return [o.firstName, o.lastName].filter(Boolean).join(" ");
    return [o.value, o.optionValue].filter((x) => typeof x === "string" && x).join(" ");
  }
  return String(v);
}

const IST = new Intl.DateTimeFormat("en-IN", {
  timeZone: "Asia/Kolkata",
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const when = (iso: unknown) => {
  const d = new Date(String(iso ?? ""));
  return Number.isNaN(d.getTime()) ? "" : `${IST.format(d)} IST`;
};

/** "integrations:google:meet" / a Meet link / a phone number / the office address -> plain words */
function howWeMeet(p: Json, responses: Json): string {
  const raw = [p.location, answer(responses.location)].map((x) => (typeof x === "string" ? x : "")).join(" ");
  if (/google|meet\.google/i.test(raw)) return "Google Meet (video call)";
  if (/integrations:daily|cal video/i.test(raw)) return "Video call";
  if (/phone|^\s*\+?\d[\d\s-]{6,}/i.test(raw)) {
    const number = raw.match(/\+?\d[\d\s-]{6,}\d/)?.[0];
    return `Phone call${number ? ` on ${number.trim()}` : ""}`;
  }
  if (/mangaluru|mangalore|kodailbail|empire/i.test(raw)) return "At the Mangaluru office";
  return raw.trim().slice(0, 120) || "Not stated";
}

function signed(raw: string, header: string | null, secret: string) {
  const expected = createHmac("sha256", secret).update(raw).digest("hex");
  const given = (header ?? "").trim().toLowerCase();
  return given.length === expected.length && timingSafeEqual(Buffer.from(given), Buffer.from(expected));
}

const ok = (body: Json = {}) => Response.json({ ok: true, ...body });

export async function POST(request: Request) {
  const secret = process.env.CAL_WEBHOOK_SECRET;
  if (!secret) return Response.json({ ok: false, error: "not configured" }, { status: 503 });
  const raw = await request.text();
  if (!signed(raw, request.headers.get("x-cal-signature-256"), secret)) {
    return Response.json({ ok: false, error: "bad signature" }, { status: 401 });
  }

  let event: Json;
  try {
    event = obj(JSON.parse(raw));
  } catch {
    return Response.json({ ok: false, error: "bad json" }, { status: 400 });
  }
  const trigger = String(event.triggerEvent ?? "");
  const p = obj(event.payload);
  if (!["BOOKING_CREATED", "BOOKING_RESCHEDULED", "BOOKING_CANCELLED"].includes(trigger)) return ok({ ignored: trigger || "ping" });

  const responses = obj(p.responses);
  const attendee = obj(Array.isArray(p.attendees) ? p.attendees[0] : undefined);
  const uid = String(p.uid ?? "").slice(0, 80);
  const name = (answer(responses.name) || String(attendee.name ?? "")).slice(0, 120) || null;
  const email = (answer(responses.email) || String(attendee.email ?? "")).toLowerCase().slice(0, 254) || null;
  const phone = (answer(responses.attendeePhoneNumber) || String(attendee.phoneNumber ?? "")).replace(/[^0-9+()\-\s]/g, "").trim().slice(0, 30) || null;
  const country = answer(responses.country);
  const notes = answer(responses.notes);
  const minutes = Number(p.length) || (p.startTime && p.endTime ? Math.round((+new Date(String(p.endTime)) - +new Date(String(p.startTime))) / 60000) : 0);

  const details = (heading: string) =>
    [
      `${heading} ${when(p.startTime)}${minutes ? ` (${minutes} minutes)` : ""}`,
      `How: ${howWeMeet(p, responses)}`,
      country && `Country: ${country}`,
      notes && `Notes: ${notes}`,
      `Booking ref: ${uid}`,
    ]
      .filter(Boolean)
      .join("\n");

  const db = createAdminClient();
  const findByRef = async (ref: string) => {
    if (!ref) return null;
    const { data } = await db.from("leads").select("id, message").eq("source", "booking").ilike("message", `%Booking ref: ${ref}%`).limit(1).maybeSingle();
    return data;
  };

  if (trigger === "BOOKING_CANCELLED") {
    const lead = await findByRef(uid);
    if (!lead) return ok({ note: "no matching enquiry" });
    const reason = String(p.cancellationReason ?? "").trim();
    const line = `Cancelled${reason ? `: ${reason}` : ""} (was ${when(p.startTime)})`;
    await db
      .from("leads")
      .update({ message: `${line}\n\n${lead.message ?? ""}`.slice(0, 4000), updated_at: new Date().toISOString() })
      .eq("id", lead.id);
    return ok({ updated: lead.id });
  }

  if (trigger === "BOOKING_RESCHEDULED") {
    const lead = await findByRef(String(p.rescheduleUid ?? p.fromReschedule ?? ""));
    if (lead) {
      await db
        .from("leads")
        .update({ message: `${details("Rescheduled to")}\n\nBefore:\n${lead.message ?? ""}`.slice(0, 4000), updated_at: new Date().toISOString() })
        .eq("id", lead.id);
      return ok({ updated: lead.id });
    }
  }

  // New booking (or a reschedule we hadn't seen): one enquiry per booking, even if Cal.com retries
  if (await findByRef(uid)) return ok({ note: "already saved" });
  const { data, error } = await db
    .from("leads")
    .insert({
      source: "booking",
      name,
      email,
      phone,
      interest: ["Free consultation", country].filter(Boolean).join(" · ").slice(0, 200),
      message: details("Free consultation booked for").slice(0, 4000),
    })
    .select("id")
    .single();
  if (error) {
    console.error("[cal webhook] could not save:", error.message);
    return Response.json({ ok: false, error: "could not save" }, { status: 500 });
  }
  return ok({ created: data.id });
}
