import { defineField, defineType } from "sanity";
import { Settings } from "lucide-react";

export const siteSettings = defineType({
  name: "siteSettings",
  title: "Website settings",
  type: "document",
  icon: Settings,
  groups: [
    { name: "company", title: "Company", default: true },
    { name: "contact", title: "Contact and social" },
    { name: "hero", title: "Home page hero" },
    { name: "trust", title: "Numbers" },
    { name: "switches", title: "Section switches" },
    { name: "intro", title: "Logo intro" },
    { name: "portal", title: "Portal services" },
  ],
  fields: [
    defineField({ name: "companyName", type: "string", group: "company", validation: (r) => r.required() }),
    defineField({ name: "legalName", type: "string", group: "company", description: "Used in the footer copyright." }),
    defineField({ name: "tagline", type: "string", group: "company" }),
    defineField({
      name: "description",
      title: "Short description",
      type: "text",
      rows: 3,
      group: "company",
      description: "Used by search engines and in the footer. About 150–160 characters.",
      validation: (r) => r.max(200),
    }),

    defineField({
      name: "whatsappNumber",
      title: "Main WhatsApp number",
      type: "string",
      group: "contact",
      description: "Used by the floating WhatsApp button. Include the country code, e.g. +91 81294 40282.",
      validation: (r) => r.required().regex(/^\+\d[\d\s-]{6,}$/, { name: "phone" }),
    }),
    defineField({
      name: "whatsappMessage",
      title: "WhatsApp opening message",
      type: "string",
      group: "contact",
      description: "Pre-filled text when a visitor taps the WhatsApp button.",
    }),
    defineField({
      name: "contacts",
      title: "Company-wide contact details",
      type: "array",
      group: "contact",
      of: [{ type: "contactPoint" }],
      description: "Add as many as you need. Office-specific numbers go on each office.",
    }),
    defineField({ name: "socialLinks", title: "Social links", type: "array", group: "contact", of: [{ type: "socialLink" }] }),
    defineField({
      name: "instagramPosts",
      title: "Instagram posts on the home page",
      type: "array",
      group: "contact",
      of: [{ type: "url", validation: (r) => r.uri({ scheme: ["https"] }) }],
      description:
        "Paste the links of up to 6 Instagram posts or reels to show on the home page: open the post on Instagram, tap ⋯ (or Share), then Copy link. The newest first. Leave empty to show only the Follow us card.",
      validation: (r) =>
        r.max(6).custom((list) =>
          (list as string[] | undefined)?.every((u) => /^https:\/\/(www\.)?instagram\.com\/(?:[\w.]+\/)?(p|reel|tv)\/[\w-]+/.test(u)) ?? true
            ? true
            : "Each link must be an Instagram post or reel (https://www.instagram.com/p/… or /reel/…)",
        ),
    }),

    defineField({ name: "heroEyebrow", title: "Small label above the heading", type: "string", group: "hero" }),
    defineField({ name: "heroTitleLine1", title: "Heading, line 1", type: "string", group: "hero" }),
    defineField({ name: "heroTitleLine2", title: "Heading, line 2 (in colour)", type: "string", group: "hero" }),
    defineField({ name: "heroIntro", title: "Intro paragraph", type: "text", rows: 3, group: "hero" }),
    defineField({ name: "heroNote", title: "Small note under the buttons", type: "string", group: "hero" }),

    defineField({
      name: "stats",
      title: "Numbers we can prove",
      type: "array",
      group: "trust",
      of: [{ type: "stat" }],
      description: "Shown with a count-up on the home page. Only facts you can prove: no success-rate percentages.",
      validation: (r) => r.max(4),
    }),

    defineField({
      name: "intro",
      title: "Logo intro",
      type: "object",
      group: "intro",
      description: "The logo animation that plays when someone opens the website.",
      options: { collapsible: false },
      fields: [
        defineField({ name: "show", title: "Play the logo intro", type: "boolean", initialValue: true }),
        defineField({
          name: "seconds",
          title: "Length (seconds)",
          type: "number",
          initialValue: 2.5,
          description: "Between 2 and 3 seconds works best. Allowed: 1.8 to 5.",
          validation: (r) => r.min(1.8).max(5),
        }),
        defineField({
          name: "replayMinutes",
          title: "Play again after (minutes away)",
          type: "number",
          initialValue: 30,
          description: "Visitors see it on their first visit and again after this many minutes away. 0 = on every page load.",
          validation: (r) => r.min(0).max(1440).integer(),
        }),
      ],
    }),

    defineField({
      name: "sections",
      title: "Show these sections",
      type: "object",
      group: "switches",
      options: { columns: 2 },
      fields: [
        defineField({ name: "ticker", title: "News ticker", type: "boolean", initialValue: true }),
        defineField({ name: "banners", title: "Banners", type: "boolean", initialValue: true }),
        defineField({ name: "openNow", title: '"Open now" visas and scholarships', type: "boolean", initialValue: false }),
        defineField({ name: "destinations", title: "Destinations", type: "boolean", initialValue: true }),
        defineField({ name: "services", title: "Student services", type: "boolean", initialValue: true }),
        defineField({ name: "journey", title: '"How it works"', type: "boolean", initialValue: true }),
        defineField({ name: "ukOnshore", title: "UK onshore", type: "boolean", initialValue: true }),
        defineField({ name: "courseFinder", title: "Course finder", type: "boolean", initialValue: false }),
        defineField({ name: "trust", title: "Numbers", type: "boolean", initialValue: true }),
        defineField({ name: "reviews", title: "Google reviews", type: "boolean", initialValue: true }),
        defineField({ name: "stories", title: "Success stories", type: "boolean", initialValue: true }),
        defineField({ name: "news", title: "News and events", type: "boolean", initialValue: true }),
        defineField({ name: "instagram", title: "Instagram", type: "boolean", initialValue: true }),
        defineField({ name: "team", title: "Team (About page)", type: "boolean", initialValue: true }),
        defineField({ name: "gallery", title: "Office photos (About page)", type: "boolean", initialValue: true }),
      ],
    }),
    defineField({
      name: "portalServices",
      title: "Services students can request in the portal",
      type: "object",
      group: "portal",
      description:
        "Switch each service on or off. If a service is paid, enter the price: the portal shows it, with what's included, before the student confirms. Leave the price empty if there's no charge. Payment is confirmed by staff for now.",
      options: { collapsible: false },
      fields: [
        portalService("counselling", "Counselling and shortlisting", true),
        portalService("studentVisa", "Student visa guidance", true),
        portalService("airportPickup", "Airport pickup and drop", true),
        portalService("accommodation", "Accommodation abroad", true),
        portalService("postStudyWorkVisa", "Post-study work visa", true),
        portalService("scholarship", "Scholarship assistance", true),
        portalService(
          "ukOnshore",
          "UK onshore admission and Graduate visa",
          false,
          "UK immigration advice may only be given by an IAA-regulated adviser or solicitor. Switch this on once the London office is registered or works with a regulated partner.",
        ),
      ],
    }),
  ],
  preview: { prepare: () => ({ title: "Website settings" }) },
});

function portalService(name: string, title: string, on: boolean, note?: string) {
  return defineField({
    name,
    title,
    type: "object",
    description: note,
    options: { collapsible: true, collapsed: true },
    fields: [
      defineField({ name: "show", title: "Students can request this", type: "boolean", initialValue: on }),
      defineField({
        name: "price",
        title: "Price",
        type: "string",
        description: 'For example "₹2,500" or "£45 per trip". Leave empty if there is no charge.',
        validation: (r) => r.max(60),
      }),
      defineField({
        name: "includes",
        title: "What's included",
        type: "array",
        of: [{ type: "string" }],
        description: "Shown before the student confirms. One line each.",
      }),
    ],
  });
}
