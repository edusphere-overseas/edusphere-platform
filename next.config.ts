import type { NextConfig } from "next";

const https = (host?: string) => (host ? `https://${host}` : "");

// Address used in portal emails and sign-in links, fixed at build time from Vercel's
// own variables, so production links to the main address and a preview to itself.
// SITE_URL (set at launch to the real domain) always wins.
const siteOrigin =
  process.env.SITE_URL ||
  (process.env.VERCEL_ENV === "production"
    ? https(process.env.VERCEL_PROJECT_PRODUCTION_URL)
    : https(process.env.VERCEL_BRANCH_URL) || https(process.env.VERCEL_URL)) ||
  "";

// Which outside services pages may load (security audit, 2 Dec 2026). Next.js needs its own
// inline scripts. Spam check (Cloudflare), Google sign-in, the Cal.com booking calendar,
// Instagram posts and the Google map. Uploads go straight to file storage (R2).
// Vercel's preview toolbar is allowed on previews only.
const preview = process.env.VERCEL_ENV === "preview" ? " https://vercel.live" : "";
const contentSecurityPolicy = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline' https://challenges.cloudflare.com https://accounts.google.com/gsi/ https://app.cal.com https://www.instagram.com${preview}`,
  "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/",
  "img-src 'self' data: blob: https:",
  "font-src 'self' data:",
  `connect-src 'self' https://*.r2.cloudflarestorage.com https://challenges.cloudflare.com https://accounts.google.com/gsi/ https://app.cal.com https://www.instagram.com${preview}`,
  `frame-src https://challenges.cloudflare.com https://accounts.google.com https://app.cal.com https://cal.com https://www.instagram.com https://www.google.com https://maps.google.com${preview}`,
  "media-src 'self'",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Strict-Transport-Security", value: "max-age=63072000" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=(), browsing-topics=()" },
  // Google sign-in opens a pop-up that must be able to reply
  { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
  // Enforced: parts that no page needs (plug-ins, other sites framing these pages, a changed base address)
  { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; upgrade-insecure-requests" },
  // Trial: the full list of outside services. The browser reports anything it would block, without
  // blocking it, until every page (sign-in, staff area, content panel) has been checked live.
  { key: "Content-Security-Policy-Report-Only", value: contentSecurityPolicy },
];

const nextConfig: NextConfig = {
  env: { SITE_ORIGIN: siteOrigin },
  poweredByHeader: false,
  cacheComponents: true,
  partialPrefetching: true,
  // Careers applications send a CV (up to 4 MB) with the form
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // The course finder catalogue (data/catalogue/*.json) is read from disk by these pages
  outputFileTracingIncludes: Object.fromEntries(
    [
      "/course-finder",
      "/apply",
      "/check-eligibility",
      "/api/catalogue",
      "/portal/applications",
      "/destinations/[slug]",
      "/destinations/[slug]/universities",
      "/universities/[id]",
      "/eduspherepanel/catalogue",
      "/eduspherepanel/catalogue/[id]",
    ].map((r) => [
      r,
      ["./data/catalogue/*.json"],
    ]),
  ),
  // Sent on every page
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
