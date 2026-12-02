"use server";

import { looksLike, newCvKey, putObject, storageConfigured } from "@/lib/cms/media";
import { cmsVacancies } from "@/lib/cms/store";
import { sendEmail, staffInbox } from "@/lib/portal/email";
import { createAdminClient } from "@/lib/supabase/admin";
import { LIMITS, TOO_MANY, withinLimit } from "@/lib/security/rate-limit";
import { SPAM_CHECK_FAILED, turnstileOk } from "@/lib/security/turnstile";
import { portalConfigured } from "@/lib/supabase/env";

export type ApplyState = { ok?: boolean; error?: string; fields?: Record<string, string>; values?: Record<string, string> } | null;

const MAX_CV_BYTES = 4 * 1024 * 1024;
const CV_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
};

const str = (f: FormData, k: string, max = 200) =>
  String(f.get(k) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);

/**
 * An application from the Careers page: the CV goes to private storage, the application to the
 * staff area (admins only), and admins get an email.
 */
export async function applyForJob(_: ApplyState, form: FormData): Promise<ApplyState> {
  const slug = str(form, "vacancy", 100);
  const values = {
    full_name: str(form, "full_name", 120),
    email: str(form, "email", 254).toLowerCase(),
    phone: str(form, "phone", 30),
    location: str(form, "location", 120),
    experience: str(form, "experience", 60),
    linkedin: str(form, "linkedin", 300),
    message: String(form.get("message") ?? "")
      .replace(/\r\n?/g, "\n")
      .trim()
      .slice(0, 3000),
  };
  if (str(form, "bot-field")) return { ok: true };
  const vacancy = (await cmsVacancies()).find((v) => v.slug === slug);
  if (!vacancy) return { error: "This vacancy is closed. Please see the other openings on the Careers page.", values };

  const fields: Record<string, string> = {};
  if (!values.full_name) fields.full_name = "Please enter your full name";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(values.email)) fields.email = "Please enter a valid email address";
  if (!/^[0-9+()\-\s]{7,30}$/.test(values.phone)) fields.phone = "Please enter your mobile number";
  if (values.linkedin && !/^https?:\/\/\S+$/i.test(values.linkedin)) fields.linkedin = "A full link, starting with https://";
  const cv = form.get("cv");
  const file = cv instanceof File && cv.size > 0 ? cv : null;
  const ext = file?.name.split(".").pop()?.toLowerCase() ?? "";
  const mime = CV_TYPES[ext];
  if (!file) fields.cv = "Please attach your CV";
  else if (!mime) fields.cv = "Your CV must be a PDF or Word document";
  else if (file.size > MAX_CV_BYTES) fields.cv = "Your CV must be under 4 MB";
  if (form.get("consent") !== "on") fields.consent = "Please tick the box to send your application";
  if (Object.keys(fields).length) return { error: "Please check the highlighted fields.", fields, values };
  if (!(await turnstileOk(form))) return { error: SPAM_CHECK_FAILED, values };
  if (!(await withinLimit(LIMITS.careers))) return { error: TOO_MANY, values };

  if (!portalConfigured || !(process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY) || !storageConfigured())
    return { error: "Applications can't be received right now. Please email us your CV instead.", values };

  const bytes = new Uint8Array(await file!.arrayBuffer());
  if (!looksLike(mime!, bytes.subarray(0, 16))) return { error: "Please check the highlighted fields.", fields: { cv: "That file doesn't look like a PDF or Word document" }, values };

  const admin = createAdminClient();
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
  const { count } = await admin.from("job_applications").select("id", { count: "exact", head: true }).eq("email", values.email).gte("created_at", since);
  if ((count ?? 0) >= 3) return { error: "We've already received your applications today. We'll be in touch.", values };

  const key = newCvKey(file!.name, mime!);
  try {
    await putObject(key, bytes, mime!);
  } catch (error) {
    console.error("[careers] CV upload failed:", error instanceof Error ? error.message : error);
    return { error: "Your CV couldn't be uploaded. Please try again.", values };
  }
  const { data: row, error } = await admin
    .from("job_applications")
    .insert({
      vacancy_id: vacancy.id,
      vacancy_title: vacancy.title,
      name: values.full_name,
      email: values.email,
      phone: values.phone,
      location: values.location || null,
      experience: values.experience || null,
      linkedin: values.linkedin || null,
      message: values.message || null,
      cv_key: key,
      cv_name: file!.name.slice(0, 120),
      cv_mime: mime!,
      cv_size: file!.size,
    })
    .select("id")
    .single();
  if (error || !row) {
    console.error("[careers] could not save the application:", error?.message);
    return { error: "Something went wrong. Please try again.", values };
  }

  const to = staffInbox();
  if (to)
    await sendEmail({
      to,
      replyTo: values.email,
      subject: `New job application: ${vacancy.title} – ${values.full_name}`,
      heading: `New application for ${vacancy.title}`,
      lines: [
        `${values.full_name} · ${values.phone} · ${values.email}`,
        ...(values.location ? [`Based in: ${values.location}`] : []),
        ...(values.experience ? [`Experience: ${values.experience}`] : []),
        "The CV and the full application are in the staff area (admins only).",
      ],
      button: { label: "Open the application", path: `/edusphereuser/careers/${row.id}` },
    });
  return { ok: true };
}
