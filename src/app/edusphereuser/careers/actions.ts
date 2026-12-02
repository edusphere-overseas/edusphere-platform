"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/app/edusphereuser/_actions";
import { deleteObject } from "@/lib/cms/media";
import { getActor } from "@/lib/portal/actor";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STATUSES = ["new", "shortlisted", "interview", "offered", "hired", "rejected"];

async function adminActor() {
  const actor = await getActor();
  return actor?.staff && actor.profile.role === "admin" ? actor : null;
}

/** Status and notes of a job application (admins only) */
export async function updateApplication(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await adminActor();
  if (!actor) return { error: "Only admins can see job applications." };
  const id = String(form.get("id") ?? "");
  const status = String(form.get("status") ?? "");
  const notes = String(form.get("notes") ?? "")
    .trim()
    .slice(0, 4000);
  if (!uuid.test(id) || !STATUSES.includes(status)) return { error: "Something went wrong. Please refresh the page." };
  const { error } = await actor.supabase.from("job_applications").update({ status, notes: notes || null, updated_by: actor.uid }).eq("id", id);
  if (error) return { error: "Couldn't save. Please try again." };
  refresh();
  return { ok: "Saved." };
}

/** Delete an application and its CV for good (admins only) */
export async function deleteApplicationForGood(_: ActionState, form: FormData): Promise<ActionState> {
  const actor = await adminActor();
  if (!actor) return { error: "Only admins can see job applications." };
  const id = String(form.get("id") ?? "");
  if (!uuid.test(id) || form.get("confirm") !== "on") return { error: "Tick the box to confirm." };
  const { data: row } = await actor.supabase.from("job_applications").select("cv_key").eq("id", id).maybeSingle();
  if (!row) return { error: "Not found." };
  const { error } = await actor.supabase.from("job_applications").delete().eq("id", id);
  if (error) return { error: "Couldn't delete. Please try again." };
  await deleteObject(row.cv_key).catch((e) => console.error("[careers] CV not deleted:", e instanceof Error ? e.message : e));
  redirect("/edusphereuser/careers?deleted=1");
}
