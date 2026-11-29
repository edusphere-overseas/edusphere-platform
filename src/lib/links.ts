/** Link helpers that are safe to use in both server and client components. */
const digits = (v: string) => v.replace(/\D/g, "");

export const telHref = (value: string) => `tel:${value.replace(/[^\d+]/g, "")}`;

export const whatsappHref = (number: string, message?: string) =>
  `https://wa.me/${digits(number)}${message ? `?text=${encodeURIComponent(message)}` : ""}`;

/**
 * Where a student service on the website leads (home page cards, the Services page): its request form,
 * which creates the student's portal account. Services from the Content area are matched by their slug.
 */
const SERVICE_PAGES: Record<string, { href: string; label: string }> = {
  "counselling-and-shortlisting": { href: "/request/counselling", label: "Request counselling" },
  "university-applications": { href: "/apply", label: "Apply to a university" },
  "visa-guidance": { href: "/request/visa-guidance", label: "Get visa guidance" },
  "scholarship-assistance": { href: "/request/scholarships", label: "Find scholarships" },
  "accommodation-abroad": { href: "/request/accommodation", label: "Request accommodation" },
  "airport-pickup-and-drop": { href: "/request/airport-pickup", label: "Request a pickup" },
  "post-study-work-visa": { href: "/request/post-study-work", label: "Get post-study work help" },
  "uk-onshore-programmes": { href: "/uk-onshore", label: "See onshore programmes" },
};
export const servicePage = (slug: string) => SERVICE_PAGES[slug] ?? { href: `/services#${slug}`, label: "How it works" };
