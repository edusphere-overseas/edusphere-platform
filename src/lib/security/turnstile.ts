import "server-only";
import { clientIp } from "./rate-limit";

/**
 * Checks the Cloudflare Turnstile spam check on forms that don't create an account
 * (sign-up, sign-in and the apply forms are checked by Supabase itself).
 * Needs TURNSTILE_SECRET_KEY in Vercel (with the site key the forms already use); until both
 * are set the check is skipped and the forms rely on the other limits.
 */
export async function turnstileOk(form: FormData) {
  const secret = process.env.TURNSTILE_SECRET_KEY;
  // Without the site key the forms show no check, so nobody could pass it
  if (!secret || !process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY) return true;
  const token = String(form.get("cf-turnstile-response") ?? "");
  if (!token || token.length > 2048) return false;
  try {
    const body = new URLSearchParams({ secret, response: token });
    const ip = await clientIp();
    if (/^[0-9a-f.:]{3,45}$/i.test(ip)) body.set("remoteip", ip);
    const res = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", { method: "POST", body, signal: AbortSignal.timeout(8000) });
    const data = (await res.json()) as { success?: boolean };
    return data.success === true;
  } catch (error) {
    // Cloudflare unreachable: let the person through rather than lose their message
    console.error("[turnstile] check failed:", error instanceof Error ? error.message : error);
    return true;
  }
}

export const SPAM_CHECK_FAILED = "The spam check didn't finish. Please wait a moment and try again.";
