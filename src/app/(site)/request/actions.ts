"use server";

import { randomBytes } from "node:crypto";
import { getSiteContent } from "@/lib/content";
import { CONSENT_VERSION } from "@/lib/portal/consent";
import { sendEmail, staffInbox } from "@/lib/portal/email";
import { serviceByKey, validateServiceForm } from "@/lib/portal/services";
import { LIMITS, TOO_MANY, withinLimit } from "@/lib/security/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { portalConfigured, siteOrigin } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";
import { ALL_DESTINATIONS } from "@/lib/destinations";

/**
 * A student service requested from the website (counselling, visa guidance, scholarships,
 * accommodation, airport pickup, post-study work visa, UK onshore), by someone without an account:
 *  1. creates their portal account (they verify their email, then choose a password),
 *  2. adds the request to their portal (Services), when the service is switched on there,
 *  3. puts it in the enquiry inbox (source "service_request") and emails the team.
 */

export type RequestState = {
  error?: string;
  fieldErrors?: Record<string, string>;
  values?: Record<string, string>;
  done?: { email: string; service: string; inPortal: boolean };
} | null;

const str = (f: FormData, k: string, max = 200) =>
  String(f.get(k) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

function friendly(message: string) {
  if (/captcha/i.test(message)) return "The spam check didn't finish. Please wait a moment and try again.";
  if (/rate limit|too many/i.test(message)) return "Too many attempts. Please wait a few minutes and try again.";
  return "Something went wrong. Please try again, or message us on WhatsApp.";
}

export async function requestFromWebsite(_: RequestState, form: FormData): Promise<RequestState> {
  const def = serviceByKey(str(form, "service", 40));
  if (!def) return { error: "Something went wrong. Please refresh the page." };

  const input: Record<string, string> = {};
  for (const f of def.fields) input[f.name] = String(form.get(f.name) ?? "");
  const contact = {
    full_name: str(form, "full_name", 120),
    date_of_birth: str(form, "date_of_birth", 10),
    email: str(form, "email", 254).toLowerCase(),
    phone: str(form, "phone", 30),
  };
  const values = { ...input, ...contact };
  if (str(form, "bot-field")) return { done: { email: contact.email, service: def.title, inPortal: true } };

  const checked = validateServiceForm(def, input);
  const fieldErrors: Record<string, string> = { ...checked.errors };
  if (!contact.full_name) fieldErrors.full_name = "Please enter your full name";
  const dob = new Date(contact.date_of_birth + "T00:00:00Z");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(contact.date_of_birth) || isNaN(+dob) || dob > new Date() || dob < new Date("1940-01-02")) fieldErrors.date_of_birth = "Please enter your date of birth";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(contact.email)) fieldErrors.email = "Please enter a valid email address";
  if (!/^[0-9+()\-\s]{7,30}$/.test(contact.phone)) fieldErrors.phone = "Please enter your mobile number";
  if (Object.keys(fieldErrors).length) return { error: "Please check the highlighted fields.", fieldErrors, values };
  if (form.get("consent") !== "on") return { error: "Please tick the consent box to send your request.", fieldErrors: { consent: "Required" }, values };

  const { portalServices } = await getSiteContent();
  const setting = portalServices[def.settingsKey];
  if (setting.price && form.get("accept_price") !== "on") return { error: "Please confirm you've seen the price.", values };
  if (!portalConfigured || !(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY)) return { error: "Requests are switched off right now. Please message us on WhatsApp.", values };
  if (!(await withinLimit(LIMITS.request))) return { error: TOO_MANY, values };

  const admin = createAdminClient();
  // Flood guard: at most 3 requests from the same email or phone in 10 minutes
  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
  const recent = (column: "email" | "phone", value: string) =>
    admin.from("leads").select("id", { count: "exact", head: true }).eq("source", "service_request").eq(column, value).gte("created_at", since);
  const [byEmail, byPhone] = await Promise.all([recent("email", contact.email), recent("phone", contact.phone)]);
  if (Math.max(byEmail.count ?? 0, byPhone.count ?? 0) >= 3) return { error: "We've already received your request. Please check your inbox, or wait a few minutes.", values };

  // The account gets a random password: the student chooses their own after verifying their email
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({
    email: contact.email,
    password: `${randomBytes(24).toString("base64url")}a1`,
    options: {
      emailRedirectTo: `${siteOrigin()}/auth/confirm`,
      captchaToken: str(form, "cf-turnstile-response", 4096) || undefined,
      data: {
        role: "student",
        full_name: contact.full_name,
        phone: contact.phone,
        date_of_birth: contact.date_of_birth,
        consent_version: CONSENT_VERSION,
        needs_password: true,
      },
    },
  });
  if (error && error.code !== "user_already_exists") {
    console.error("[request] sign-up failed:", error.code, error.message);
    return { error: friendly(error.message), values };
  }
  const user = data?.user;
  const isNew = !!user && (user.identities?.length ?? 0) > 0;

  const answers = def.fields.filter((f) => checked.values[f.name]).map((f) => `${f.label}: ${checked.values[f.name]}`);
  const country = checked.values.country ?? "";
  const destination = ALL_DESTINATIONS.find((d) => d.name === country)?.id;
  const interest = [def.title, country].filter(Boolean).join(" · ").slice(0, 200);
  let inPortal = false;

  try {
    if (isNew && user) {
      if (setting.show) {
        const { error: reqError } = await admin.from("service_requests").insert({
          student_id: user.id,
          service: def.key,
          details: checked.values,
          price: setting.price || null,
          payment_status: setting.price ? "awaiting" : "not_required",
          requested_by: user.id,
        });
        if (reqError) console.error("[request] could not add the request:", reqError.message);
        else inPortal = true;
      }
      if (destination) await admin.from("student_profiles").update({ preferred_countries: [destination] }).eq("user_id", user.id);
      const lead = { source: "service_request", name: contact.full_name, email: contact.email, phone: contact.phone, interest };
      const message = [
        ...answers,
        `Date of birth: ${contact.date_of_birth}`,
        "",
        `Requested on the website. A portal account was created (email not verified yet)${inPortal ? " and the request is on their Services page" : ""}.`,
      ].join("\n");
      const { error: leadError } = await admin.from("leads").insert({ ...lead, profile_id: user.id, message });
      if (leadError?.code === "23505") await admin.from("leads").insert({ ...lead, message });
      else if (leadError) console.error("[request] could not save the enquiry:", leadError.message);
    } else {
      const { data: existing } = await admin.from("profiles").select("id, role").eq("email", contact.email).maybeSingle();
      await admin.from("leads").insert({
        source: "service_request",
        name: contact.full_name,
        email: contact.email,
        phone: contact.phone,
        interest,
        message: [
          ...answers,
          "",
          `Requested on the website. This email already has a portal account${existing ? ` (${existing.role ?? "no role yet"})` : ""}: add the request to their Services if it's theirs.`,
        ].join("\n"),
      });
    }

    const staff = staffInbox();
    if (staff) {
      await sendEmail({
        to: staff,
        replyTo: contact.email,
        subject: `New request: ${def.title} for ${contact.full_name}`,
        heading: `${def.title}: new request from the website`,
        lines: [
          `${contact.full_name} · ${contact.phone} · ${contact.email}`,
          ...answers,
          isNew ? `Their portal account has been created${inPortal ? " and the request is on their Services page" : ""}.` : "This email already had a portal account.",
          "It's in the enquiry inbox of the staff dashboard.",
        ],
        button: { label: "Open enquiries", path: "/edusphereuser/enquiries" },
      });
    }
  } catch (e) {
    console.error("[request] failed:", e instanceof Error ? e.message : e);
    return { error: friendly(""), values };
  }

  return { done: { email: contact.email, service: def.title, inPortal } };
}
