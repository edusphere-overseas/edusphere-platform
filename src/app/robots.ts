import type { MetadataRoute } from "next";
import { site } from "@/config/site";

/**
 * Search engines are kept out until launch (Step 7). At launch, set
 * SITE_LAUNCHED=true in Vercel (Project Settings → Environment Variables); app/layout.tsx follows the same switch.
 */
const AI_TRAINING_CRAWLERS = [
  "meta-externalagent", "meta-webindexer", "FacebookBot", "GPTBot", "ClaudeBot", "anthropic-ai",
  "CCBot", "Google-Extended", "Applebot-Extended", "Bytespider", "Amazonbot", "cohere-ai",
  "cohere-training-data-crawler", "Diffbot", "Omgilibot", "ImagesiftBot", "Timpibot", "AI2Bot",
];

export default function robots(): MetadataRoute.Robots {
  if (process.env.SITE_LAUNCHED !== "true") return { rules: { userAgent: "*", disallow: "/" } };
  return {
    rules: [
      { userAgent: "*", allow: "/", disallow: ["/portal", "/api", "/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/welcome", "/auth"] },
      // AI training and bulk-indexing crawlers bring no students and used up the hosting allowance
      // (owner's decision, 6 Dec 2026). Search engines and AI search assistants (OAI-SearchBot,
      // ChatGPT-User, PerplexityBot, Claude-User) stay allowed. The Vercel firewall also blocks these.
      { userAgent: AI_TRAINING_CRAWLERS, disallow: "/" },
    ],
    sitemap: `${site.url}/sitemap.xml`,
    host: site.url,
  };
}
