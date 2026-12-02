import "server-only";
import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";
import { portalConfigured } from "@/lib/supabase/env";

/**
 * The visitor's IP address. Vercel replaces X-Forwarded-For with the real client address
 * (a visitor can't set it themselves), so its first value can be trusted there.
 */
export async function clientIp() {
  const h = await headers();
  return h.get("x-forwarded-for")?.split(",")[0]?.trim() || h.get("x-real-ip")?.trim() || "unknown";
}

/** Addresses and emails are stored only as a short one-way hash, and only for a day. */
function hashKey(bucket: string, value: string) {
  return createHash("sha256").update(`edusphere-rate:${bucket}:${value.toLowerCase()}`).digest("hex").slice(0, 40);
}

export const LIMITS = {
  // Per connection. Generous, because a college fair or an office shares one address;
  // these stop floods and scripted guessing, not normal use.
  signIn: { bucket: "sign-in", max: 30, windowSeconds: 600 },
  signUp: { bucket: "sign-up", max: 20, windowSeconds: 3600 },
  authEmail: { bucket: "auth-email", max: 10, windowSeconds: 3600 },
  google: { bucket: "google", max: 30, windowSeconds: 600 },
  enquiry: { bucket: "enquiry", max: 20, windowSeconds: 3600 },
  eligibility: { bucket: "eligibility", max: 30, windowSeconds: 3600 },
  careers: { bucket: "careers", max: 10, windowSeconds: 3600 },
  apply: { bucket: "apply", max: 15, windowSeconds: 3600 },
  request: { bucket: "request", max: 15, windowSeconds: 3600 },
  // Per account: password and code guessing
  signInEmail: { bucket: "sign-in-email", max: 8, windowSeconds: 900 },
  twoStep: { bucket: "two-step", max: 8, windowSeconds: 600 },
} as const;

export type Limit = (typeof LIMITS)[keyof typeof LIMITS];
export const TOO_MANY = "Too many attempts from your connection. Please wait a little and try again.";
export const TOO_MANY_FOR_ACCOUNT = "Too many attempts for this account. Please wait 15 minutes and try again, or reset your password.";

/**
 * Counts one attempt and says whether it is still within the limit. By IP address unless a
 * `key` is given (an email or account id). If the counter can't be reached the attempt is
 * allowed, so the forms keep working; the other checks (spam check, per-email limits) still apply.
 */
export async function withinLimit(limit: Limit, key?: string) {
  if (!portalConfigured) return true;
  const value = key ?? (await clientIp());
  try {
    const { data, error } = await createAdminClient().rpc("rate_limit_hit", {
      p_bucket: limit.bucket,
      p_key: hashKey(limit.bucket, value),
      p_max: limit.max,
      p_window_seconds: limit.windowSeconds,
    });
    if (error) {
      console.error("[rate-limit] check failed:", error.message);
      return true;
    }
    return data !== false;
  } catch (error) {
    console.error("[rate-limit] check failed:", error instanceof Error ? error.message : error);
    return true;
  }
}
