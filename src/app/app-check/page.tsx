import type { Metadata } from "next";
import { AppCheck } from "./AppCheck";

export const metadata: Metadata = { title: "Spam check", robots: { index: false, follow: false } };

/**
 * The spam check (Cloudflare Turnstile) for the Edusphere phone app. Turnstile only runs on the
 * website's own address, so the app shows this page in a small built-in browser and receives the
 * one-time answer, which it sends with its sign-in or sign-up (the same check the website uses).
 */
export default function AppCheckPage() {
  return <AppCheck siteKey={process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ""} />;
}
