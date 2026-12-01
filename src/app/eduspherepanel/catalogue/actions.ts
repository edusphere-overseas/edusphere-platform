"use server";

import { randomBytes } from "node:crypto";
import { updateTag } from "next/cache";
import { redirect } from "next/navigation";
import { CATALOGUE_TAG, courseKey } from "@/lib/catalogue";
import { isCountry, LEVELS, SUBJECTS } from "@/lib/catalogue-shared";
import { baseUniversities } from "@/lib/cms/catalogue-admin";
import { editorOrNull } from "@/lib/cms/editor";

export type FormState = { ok?: boolean; message?: string; error?: string; fields?: Record<string, string> } | null;

const NOT_ALLOWED = "Only admins and content editors can change the course finder. Please sign in again.";
const PREFIX: Record<string, string> = { uk: "uk", australia: "au", usa: "us", canada: "ca", "new-zealand": "nz", europe: "eu" };
const str = (f: FormData, k: string, max = 200) =>
  String(f.get(k) ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
const amount = (f: FormData, k: string) => {
  const v = str(f, k, 20).replace(/[,\s]/g, "");
  return v === "" ? 0 : Number(v);
};

function validWebsite(v: string) {
  if (!v) return true;
  try {
    return /^https?:$/.test(new URL(v).protocol);
  } catch {
    return false;
  }
}

/** Add a university, or change one (from the monthly data or added before) */
export async function saveUniversity(_: FormState, form: FormData): Promise<FormState> {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  const id = str(form, "id", 80);
  const name = str(form, "name", 200);
  const website = str(form, "website", 300);
  const fee = amount(form, "feeYear");
  const size = amount(form, "size");
  const fields: Record<string, string> = {};
  if (name.length < 3) fields.name = "Enter the university's name";
  if (!validWebsite(website)) fields.website = "A full link, starting with https://";
  if (!Number.isFinite(fee) || fee < 0 || fee > 10_000_000) fields.feeYear = "Enter the fee as a number";
  if (!Number.isFinite(size) || size < 0) fields.size = "Enter a number";
  const data = {
    name,
    region: str(form, "region", 80),
    city: str(form, "city", 80),
    website,
    type: ["public", "private"].includes(str(form, "type")) ? str(form, "type") : "",
    feeYear: fee,
    currency: str(form, "currency", 3).toUpperCase(),
    size,
    pgwp: form.get("pgwp") === "on",
  };

  if (!id) {
    const country = str(form, "country", 20);
    if (!isCountry(country)) fields.country = "Choose the country";
    if (Object.keys(fields).length) return { error: "Please check the highlighted fields.", fields };
    const newId = `${PREFIX[country]}-x${randomBytes(5).toString("hex")}`;
    const { error } = await e.supabase.from("catalogue_universities").insert({ id: newId, country, added: true, data, updated_by: e.userId });
    if (error) {
      console.error("[panel] add university failed:", error.message);
      return { error: "Couldn't save. Please try again." };
    }
    updateTag(CATALOGUE_TAG);
    redirect(`/eduspherepanel/catalogue/${encodeURIComponent(newId)}?saved=1`);
  }

  if (Object.keys(fields).length) return { error: "Please check the highlighted fields.", fields };
  const { data: existing } = await e.supabase.from("catalogue_universities").select("id, added").eq("id", id).maybeSingle();
  let error;
  if (existing) ({ error } = await e.supabase.from("catalogue_universities").update({ data, updated_by: e.userId }).eq("id", id));
  else {
    const base = (await baseUniversities()).find((u) => u.i === id);
    if (!base) return { error: "This university isn't in the course finder any more." };
    ({ error } = await e.supabase.from("catalogue_universities").insert({ id, country: base.c, added: false, data, updated_by: e.userId }));
  }
  if (error) {
    console.error("[panel] save university failed:", error.message);
    return { error: "Couldn't save. Please try again." };
  }
  updateTag(CATALOGUE_TAG);
  return { ok: true, message: "Saved. The course finder shows it straight away." };
}

/** Hide a university from the course finder, or show it again */
export async function setUniversityHidden(id: string, hidden: boolean) {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  const { data: existing } = await e.supabase.from("catalogue_universities").select("id").eq("id", id).maybeSingle();
  let error;
  if (existing) ({ error } = await e.supabase.from("catalogue_universities").update({ hidden, updated_by: e.userId }).eq("id", id));
  else {
    const base = (await baseUniversities()).find((u) => u.i === id);
    if (!base) return { error: "Not found." };
    ({ error } = await e.supabase.from("catalogue_universities").insert({ id, country: base.c, added: false, hidden, data: {}, updated_by: e.userId }));
  }
  if (error) return { error: "Couldn't save. Please try again." };
  updateTag(CATALOGUE_TAG);
  return { ok: true };
}

/** Undo every change to a university from the monthly data, or delete one added here (with its courses) */
export async function resetUniversity(id: string) {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  const { data: row } = await e.supabase.from("catalogue_universities").select("added").eq("id", id).maybeSingle();
  if (row?.added) await e.supabase.from("catalogue_courses").delete().eq("university_id", id);
  const { error } = await e.supabase.from("catalogue_universities").delete().eq("id", id);
  if (error) return { error: "Couldn't do that. Please try again." };
  updateTag(CATALOGUE_TAG);
  if (row?.added) redirect("/eduspherepanel/catalogue?deleted=1");
  return { ok: true };
}

/** Add a course, or change one (from the monthly data: identified by its original title and level) */
export async function saveCourse(_: FormState, form: FormData): Promise<FormState> {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  const universityId = str(form, "university", 80);
  const editId = str(form, "editId", 40);
  const sourceKey = str(form, "sourceKey", 300) || null;
  const title = str(form, "title", 200);
  const level = str(form, "level", 20);
  const subject = str(form, "subject", 40) || "other";
  const months = amount(form, "months");
  const fee = amount(form, "fee");
  const url = str(form, "url", 500);
  const fields: Record<string, string> = {};
  if (title.length < 2) fields.title = "Enter the course name";
  if (!LEVELS.some((l) => l.id === level)) fields.level = "Choose the level";
  if (!SUBJECTS.some((x) => x.id === subject) && subject !== "other") fields.subject = "Choose the subject";
  if (!Number.isInteger(months) || months < 0 || months > 120) fields.months = "Months, 0 to 120";
  if (!Number.isFinite(fee) || fee < 0 || fee >= 10_000_000) fields.fee = "Enter the fee as a number";
  if (!validWebsite(url)) fields.url = "A full link, starting with https://";
  if (Object.keys(fields).length) return { error: "Please check the highlighted fields.", fields };

  const row = { university_id: universityId, title, level, subject, months, fee, url, updated_by: e.userId };
  let error;
  if (editId) ({ error } = await e.supabase.from("catalogue_courses").update(row).eq("id", editId).eq("university_id", universityId));
  else ({ error } = await e.supabase.from("catalogue_courses").insert({ ...row, source_key: sourceKey }));
  if (error) {
    console.error("[panel] save course failed:", error.message);
    return { error: "Couldn't save. Please try again." };
  }
  updateTag(CATALOGUE_TAG);
  return { ok: true, message: editId || sourceKey ? "Course saved." : "Course added." };
}

/** Hide a course (or show it again). A course from the monthly data gets an edit row that hides it. */
export async function setCourseHidden(universityId: string, course: { editId: string | null; sourceKey: string | null; title: string; level: string; subject: string; months: number; fee: number; url: string }, hidden: boolean) {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  let error;
  if (course.editId) ({ error } = await e.supabase.from("catalogue_courses").update({ hidden, updated_by: e.userId }).eq("id", course.editId));
  else if (course.sourceKey && course.sourceKey === courseKey(course.title, course.level))
    ({ error } = await e.supabase.from("catalogue_courses").insert({
      university_id: universityId,
      source_key: course.sourceKey,
      hidden,
      title: course.title,
      level: course.level,
      subject: course.subject || "other",
      months: course.months || 0,
      fee: course.fee || 0,
      url: course.url || "",
      updated_by: e.userId,
    }));
  else return { error: "Not found." };
  if (error) return { error: "Couldn't save. Please try again." };
  updateTag(CATALOGUE_TAG);
  return { ok: true };
}

/** Undo the changes to a course from the monthly data, or delete a course added here */
export async function resetCourse(editId: string) {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  const { error } = await e.supabase.from("catalogue_courses").delete().eq("id", editId);
  if (error) return { error: "Couldn't do that. Please try again." };
  updateTag(CATALOGUE_TAG);
  return { ok: true };
}
