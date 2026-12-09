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
  "font-src 'self' data: https://cal.com https://app.cal.com",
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
  // Enforced everywhere: the full list of outside services (checked live on every public page and the
  // sign-in pages in Chrome, Firefox and Safari engines at launch, 5 Dec 2026).
  { key: "Content-Security-Policy", value: `${contentSecurityPolicy}; upgrade-insecure-requests` },
];

// The phone app's spam-check page (/app-check) is the one page that may be shown inside another
// page: the app's web preview on Expo hosting, and a local test copy. The phone app itself opens it
// directly. (With frame-ancestors set, browsers ignore the X-Frame-Options header.)
const appCheckHeaders = [
  {
    key: "Content-Security-Policy",
    value: `${contentSecurityPolicy.replace("frame-ancestors 'none'", "frame-ancestors 'self' https://*.expo.app http://localhost:8081")}; upgrade-insecure-requests`,
  },
];

// Staff area and content panel: only the parts no page needs are enforced, and the full list stays
// a trial (report-only) until staff have used every screen after setting up two-step sign-in.
const staffHeaders = [
  { key: "Content-Security-Policy", value: "object-src 'none'; base-uri 'self'; frame-ancestors 'none'; upgrade-insecure-requests" },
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
  // Sent on every page; the staff rules come last so they replace the policy there
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/edusphereuser", headers: staffHeaders },
      { source: "/edusphereuser/:path*", headers: staffHeaders },
      { source: "/eduspherepanel", headers: staffHeaders },
      { source: "/eduspherepanel/:path*", headers: staffHeaders },
      { source: "/app-check", headers: appCheckHeaders },
    ];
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
