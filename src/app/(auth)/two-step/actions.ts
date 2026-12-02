"use server";

import { redirect } from "next/navigation";
import { isStaffRole } from "@/lib/auth/two-step";
import { logActivity } from "@/lib/portal/actor";
import { safeNext } from "@/lib/portal/urls";
import { LIMITS, withinLimit } from "@/lib/security/rate-limit";
import { createClient } from "@/lib/supabase/server";

export type TwoStepState = { error?: string } | null;
export type SetupResult = { factorId?: string; qr?: string; secret?: string; error?: string };

const AGAIN = "Something went wrong. Please refresh the page and try again.";
const TOO_MANY = "Too many codes tried. Please wait 10 minutes and try again.";
const BAD_CODE = "That code didn't work. Enter the newest 6-digit code from your app (and check your phone's clock is set automatically).";

/** The signed-in staff member, or null */
async function staffSession() {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const uid = data?.claims?.sub;
  if (!uid) return null;
  const { data: me } = await supabase.from("profiles").select("role").eq("id", uid).maybeSingle();
  if (!isStaffRole(me?.role)) return null;
  return { supabase, uid, home: me?.role === "editor" ? "/eduspherepanel" : "/edusphereuser" };
}

const codeOf = (form: FormData) => String(form.get("code") ?? "").replace(/\s/g, "");

/** Starts setting up the authenticator app: a new secret, shown as a QR code and as text. */
export async function startTwoStep(): Promise<SetupResult> {
  const s = await staffSession();
  if (!s) return { error: "Please sign in again." };
  if (!(await withinLimit(LIMITS.twoStep, s.uid))) return { error: TOO_MANY };
  const { data: factors, error: listError } = await s.supabase.auth.mfa.listFactors();
  if (listError) return { error: AGAIN };
  if ((factors?.all ?? []).some((f) => f.factor_type === "totp" && f.status === "verified")) {
    return { error: "Two-step sign-in is already set up for this account. Refresh the page to enter your code." };
  }
  // A set-up that was started but not finished is replaced by a fresh one
  for (const f of factors?.all ?? []) {
    if (f.status !== "verified") await s.supabase.auth.mfa.unenroll({ factorId: f.id });
  }
  const { data, error } = await s.supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: `Authenticator app ${Date.now().toString(36)}`,
    issuer: "Edusphere Overseas",
  });
  if (error || !data) {
    console.error("[two-step] enrol failed:", error?.code, error?.message);
    return { error: AGAIN };
  }
  return { factorId: data.id, qr: data.totp.qr_code, secret: data.totp.secret };
}

/** Finishes the set-up with the first code from the app; the session then counts as two-step. */
export async function confirmTwoStep(_: TwoStepState, form: FormData): Promise<TwoStepState> {
  const s = await staffSession();
  if (!s) return { error: "Please sign in again." };
  const factorId = String(form.get("factorId") ?? "");
  const code = codeOf(form);
  if (!/^[0-9a-f-]{36}$/i.test(factorId)) return { error: AGAIN };
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." };
  if (!(await withinLimit(LIMITS.twoStep, s.uid))) return { error: TOO_MANY };
  const { error } = await s.supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return { error: BAD_CODE };
  await logActivity(s.uid, null, "two_step_set_up", "profile", s.uid);
  redirect(safeNext(String(form.get("next") ?? ""), s.home));
}

/** Signing in: the 6-digit code from the app already set up. */
export async function verifyTwoStep(_: TwoStepState, form: FormData): Promise<TwoStepState> {
  const s = await staffSession();
  if (!s) return { error: "Please sign in again." };
  const code = codeOf(form);
  if (!/^\d{6}$/.test(code)) return { error: "Enter the 6-digit code from your authenticator app." };
  if (!(await withinLimit(LIMITS.twoStep, s.uid))) return { error: TOO_MANY };
  const { data: factors } = await s.supabase.auth.mfa.listFactors();
  const factor = (factors?.all ?? []).find((f) => f.factor_type === "totp" && f.status === "verified");
  if (!factor) return { error: "Two-step sign-in isn't set up yet. Refresh the page to set it up." };
  const { error } = await s.supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
  if (error) return { error: BAD_CODE };
  redirect(safeNext(String(form.get("next") ?? ""), s.home));
}
