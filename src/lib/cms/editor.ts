import "server-only";
import { redirect } from "next/navigation";
import { cache } from "react";
import { passedTwoStep, twoStepPath } from "@/lib/auth/two-step";
import { createClient } from "@/lib/supabase/server";

export const PANEL = "/eduspherepanel";
export const STAFF = "/edusphereuser";

const load = cache(async () => {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims?.sub;
  if (!userId) return null;
  const { data: profile } = await supabase.from("profiles").select("id, full_name, email, role").eq("id", userId).single();
  if (!profile) return null;
  const role = profile.role ?? "";
  // Staff confirm each sign-in with their authenticator app; until then they have no panel access
  const twoStep = passedTwoStep(claims?.claims);
  const staffRole = role === "admin" || role === "editor" || role === "counsellor";
  return {
    supabase,
    userId,
    profile,
    role,
    needsTwoStep: staffRole && !twoStep,
    allowed: (role === "admin" || role === "editor") && twoStep,
    isAdmin: role === "admin" && twoStep,
  };
});

/** The signed-in person on a panel page (signed-out visitors go to the sign-in page) */
export async function getEditor(path = PANEL) {
  const e = await load();
  if (!e) redirect(`/sign-in?next=${encodeURIComponent(path)}`);
  if (e.needsTwoStep) redirect(twoStepPath(path));
  return e;
}

/** For the panel's actions: an admin or content editor, or null. Database rules check this again on every write. */
export async function editorOrNull() {
  const e = await load();
  return e?.allowed ? e : null;
}

export type Editor = NonNullable<Awaited<ReturnType<typeof load>>>;
