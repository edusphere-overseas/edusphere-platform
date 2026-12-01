/**
 * The content panel's content types: what can be edited, how each form looks, and the checks on save.
 * Safe in the browser (the forms use it) and on the server (saving checks every value against it).
 * Field names match the ones the website reads (and the old Sanity content area used), so the
 * website's pages didn't need to change.
 */
import { flagOptions, serviceIconOptions, timeZoneOptions, type Option } from "./options";

export type ImageValue = { key: string; url: string; alt?: string; caption?: string; width?: number; height?: number };
export type FileValue = { key: string; url: string; name: string; size: number; mime: string };

type Base = {
  name: string;
  label: string;
  help?: string;
  required?: boolean;
  /** form section (content types with groups) */
  group?: string;
  /** only shown (and saved) when another field has this value */
  showIf?: { field: string; equals: string | boolean };
};

export type Field = Base &
  (
    | { type: "string" | "url" | "email"; max?: number; placeholder?: string; pattern?: { re: string; message: string }; relative?: boolean }
    | { type: "text"; max?: number; rows?: number; placeholder?: string }
    | { type: "richtext"; max?: number }
    | { type: "slug"; from: string }
    | { type: "number"; min?: number; maxValue?: number; step?: number; default?: number }
    | { type: "boolean"; default?: boolean; mustBeTrue?: string }
    | { type: "date" | "datetime" }
    | { type: "select"; options: Option[]; default?: string; radio?: boolean }
    | { type: "image"; wide?: boolean }
    | { type: "images" }
    | { type: "file" }
    | { type: "strings"; max?: number; maxItems?: number; placeholder?: string; pattern?: { re: string; message: string } }
    | { type: "objects"; fields: Field[]; itemLabel: string; maxItems?: number; summary: string[] }
    | { type: "object"; fields: Field[]; columns?: boolean }
    | { type: "reference"; to: string }
  );

export type ContentType = {
  type: string;
  label: string;
  plural: string;
  /** what this is for, at the top of its list */
  intro: string;
  icon: string;
  singleton?: boolean;
  groups?: { id: string; label: string }[];
  fields: Field[];
  /** list order: by position (move up and down), newest date first, or by name */
  sort: "position" | "date" | "name" | "closes";
  title: string;
  subtitle?: string[];
  image?: string;
  /** a link to see it on the website */
  view?: (d: Record<string, unknown>) => string | null;
};

const show = (label = "Show on website", def = true): Field => ({ name: "show", label, type: "boolean", default: def });
const schedule: Field[] = [
  { name: "active", label: "Switched on", type: "boolean", default: true },
  { name: "startsAt", label: "Show from (optional)", type: "datetime" },
  { name: "endsAt", label: "Hide after (optional)", type: "datetime" },
];
const flag = (label = "Flag", required = false): Field => ({ name: "flag", label, type: "select", options: flagOptions, required });
const slugOf = (d: Record<string, unknown>) => (typeof d.slug === "string" ? d.slug : "");

const contactFields: Field[] = [
  {
    name: "kind",
    label: "Type",
    type: "select",
    radio: true,
    required: true,
    default: "phone",
    options: [
      { value: "phone", label: "Phone" },
      { value: "whatsapp", label: "WhatsApp" },
      { value: "email", label: "Email" },
    ],
  },
  { name: "label", label: "Label", type: "string", required: true, max: 40, help: 'Shown next to it, e.g. "Admissions", "UK desk".' },
  { name: "value", label: "Number or email", type: "string", required: true, max: 120, help: "Phone and WhatsApp: with the country code, e.g. +91 81294 40282." },
  { name: "primary", label: "Main contact of this type", type: "boolean" },
  { name: "show", label: "Show on website", type: "boolean", default: true },
];

const portalService = (name: string, label: string, on: boolean, help?: string): Field => ({
  name,
  label,
  type: "object",
  help,
  fields: [
    { name: "show", label: "Students can request this", type: "boolean", default: on },
    { name: "price", label: "Price", type: "string", max: 60, help: 'For example "₹2,500" or "£45 per trip". Leave empty if there is no charge.' },
    { name: "includes", label: "What's included", type: "strings", max: 160, maxItems: 12, help: "Shown before the student confirms. One line each." },
  ],
});

const INSTAGRAM = { re: "^https:\\/\\/(www\\.)?instagram\\.com\\/(?:[\\w.]+\\/)?(p|reel|tv)\\/[\\w-]+", message: "Paste a link to an Instagram post or reel" };

export const CONTENT_TYPES: ContentType[] = [
  {
    type: "siteSettings",
    label: "Website settings",
    plural: "Website settings",
    intro: "Company details, contact numbers, social links, the home page heading, numbers, which sections show, the logo intro and portal services.",
    icon: "settings",
    singleton: true,
    sort: "position",
    title: "companyName",
    groups: [
      { id: "company", label: "Company" },
      { id: "contact", label: "Contact and social" },
      { id: "hero", label: "Home page heading" },
      { id: "trust", label: "Numbers" },
      { id: "switches", label: "Sections" },
      { id: "intro", label: "Logo intro" },
      { id: "portal", label: "Portal services" },
    ],
    fields: [
      { name: "companyName", label: "Company name", type: "string", required: true, max: 80, group: "company" },
      { name: "legalName", label: "Legal name", type: "string", max: 120, group: "company", help: "Used in the footer copyright." },
      { name: "tagline", label: "Tagline", type: "string", max: 80, group: "company" },
      { name: "description", label: "Short description", type: "text", rows: 3, max: 200, group: "company", help: "Used by search engines and in the footer. About 150–160 characters." },
      {
        name: "whatsappNumber",
        label: "Main WhatsApp number",
        type: "string",
        required: true,
        max: 30,
        group: "contact",
        pattern: { re: "^\\+\\d[\\d\\s-]{6,}$", message: "Start with + and the country code, e.g. +91 81294 40282" },
        help: "Used by the floating WhatsApp button.",
      },
      { name: "whatsappMessage", label: "WhatsApp opening message", type: "string", max: 200, group: "contact" },
      { name: "contacts", label: "Company-wide contact details", type: "objects", itemLabel: "contact", fields: contactFields, summary: ["label", "value"], maxItems: 12, group: "contact" },
      {
        name: "socialLinks",
        label: "Social links",
        type: "objects",
        itemLabel: "link",
        group: "contact",
        maxItems: 10,
        summary: ["platform", "handle"],
        fields: [
          {
            name: "platform",
            label: "Platform",
            type: "select",
            required: true,
            options: [
              { value: "instagram", label: "Instagram" },
              { value: "linkedin", label: "LinkedIn" },
              { value: "facebook", label: "Facebook" },
              { value: "youtube", label: "YouTube" },
              { value: "x", label: "X (Twitter)" },
              { value: "google", label: "Google Business" },
            ],
          },
          { name: "handle", label: "Handle or name", type: "string", max: 60 },
          { name: "url", label: "Link", type: "url", required: true },
          { name: "show", label: "Show on website", type: "boolean", default: true },
        ],
      },
      {
        name: "instagramPosts",
        label: "Instagram posts on the home page",
        type: "strings",
        maxItems: 6,
        max: 300,
        group: "contact",
        pattern: INSTAGRAM,
        placeholder: "https://www.instagram.com/p/…",
        help: "Up to 6 post or reel links, newest first: open the post on Instagram, tap ⋯ or Share, then Copy link.",
      },
      { name: "heroEyebrow", label: "Small label above the heading", type: "string", max: 80, group: "hero" },
      { name: "heroTitleLine1", label: "Heading, line 1", type: "string", max: 60, group: "hero" },
      { name: "heroTitleLine2", label: "Heading, line 2 (in colour)", type: "string", max: 60, group: "hero" },
      { name: "heroIntro", label: "Intro paragraph", type: "text", rows: 3, max: 400, group: "hero" },
      { name: "heroNote", label: "Small note under the buttons", type: "string", max: 120, group: "hero" },
      {
        name: "stats",
        label: "Numbers we can prove",
        type: "objects",
        itemLabel: "number",
        maxItems: 4,
        group: "trust",
        summary: ["value", "label"],
        help: "Shown with a count-up on the home page. Only facts you can prove: no success-rate percentages.",
        fields: [
          { name: "value", label: "Number", type: "string", required: true, max: 8, help: 'e.g. "9", "500+" or "Free".' },
          { name: "label", label: "Label", type: "string", required: true, max: 40 },
        ],
      },
      {
        name: "sections",
        label: "Show these sections",
        type: "object",
        columns: true,
        group: "switches",
        fields: [
          { name: "ticker", label: "News ticker", type: "boolean", default: true },
          { name: "banners", label: "Banners", type: "boolean", default: true },
          { name: "openNow", label: '"Open now" visas and scholarships', type: "boolean", default: false },
          { name: "destinations", label: "Destinations", type: "boolean", default: true },
          { name: "services", label: "Student services", type: "boolean", default: true },
          { name: "journey", label: '"How it works"', type: "boolean", default: true },
          { name: "ukOnshore", label: "UK onshore", type: "boolean", default: true },
          { name: "courseFinder", label: "Course finder", type: "boolean", default: false },
          { name: "trust", label: "Numbers", type: "boolean", default: true },
          { name: "reviews", label: "Reviews (yours and Google's)", type: "boolean", default: true },
          { name: "stories", label: "Success stories", type: "boolean", default: true },
          { name: "news", label: "News and events", type: "boolean", default: true },
          { name: "instagram", label: "Instagram", type: "boolean", default: true },
          { name: "team", label: "Team (About page)", type: "boolean", default: true },
          { name: "gallery", label: "Office photos (About page)", type: "boolean", default: true },
          { name: "careers", label: "Careers link in the footer", type: "boolean", default: true },
        ],
      },
      {
        name: "intro",
        label: "Logo intro",
        type: "object",
        group: "intro",
        help: "The logo animation that plays when someone opens the website.",
        fields: [
          { name: "show", label: "Play the logo intro", type: "boolean", default: true },
          { name: "seconds", label: "Length (seconds)", type: "number", min: 1.8, maxValue: 5, step: 0.1, default: 2.5, help: "2 to 3 seconds works best." },
          { name: "replayMinutes", label: "Play again after (minutes away)", type: "number", min: 0, maxValue: 1440, step: 1, default: 30, help: "0 = on every page load." },
        ],
      },
      {
        name: "portalServices",
        label: "Services students can request",
        type: "object",
        group: "portal",
        help: "Switch each service on or off. If a service is paid, enter the price: students see it, with what's included, before they confirm.",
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
            "UK immigration advice may only be given by an IAA-regulated adviser. Switch this on once the London office is registered or works with a regulated partner.",
          ),
        ],
      },
    ],
  },
  {
    type: "tickerItem",
    label: "Ticker message",
    plural: "News ticker",
    intro: "Short messages in the moving bar at the top of every page. News marked “Also show in the ticker” is added automatically.",
    icon: "megaphone",
    sort: "position",
    title: "text",
    subtitle: ["tag"],
    fields: [
      { name: "tag", label: "Label", type: "string", required: true, max: 18, help: 'Short, e.g. "Visa update".' },
      { name: "text", label: "Message", type: "string", required: true, max: 110 },
      { name: "link", label: "Link (optional)", type: "url", relative: true, help: "A page on this site (e.g. /contact) or a full link." },
      ...schedule,
    ],
  },
  {
    type: "banner",
    label: "Banner",
    plural: "Banners",
    intro: "The large slides near the top of the home page.",
    icon: "gallery",
    sort: "position",
    title: "title",
    subtitle: ["eyebrow"],
    image: "image",
    fields: [
      { name: "eyebrow", label: "Small label", type: "string", max: 40 },
      { name: "title", label: "Title", type: "string", required: true, max: 70 },
      { name: "subtitle", label: "Subtitle", type: "text", rows: 2, max: 180 },
      { name: "image", label: "Photo (optional)", type: "image", wide: true, help: "Wide photo, at least 1600 × 900." },
      flag("Flag (optional)"),
      { name: "ctaLabel", label: "Button text", type: "string", max: 30 },
      { name: "ctaLink", label: "Button link", type: "url", relative: true, help: "A page on this site (e.g. /contact) or a full link. Empty: opens WhatsApp." },
      ...schedule,
    ],
  },
  {
    type: "destination",
    label: "Destination",
    plural: "Destinations",
    intro: "The country cards on the home page and each country's page. Countries in Europe have their own pages built in; add one here only to write your own page for it.",
    icon: "globe",
    sort: "position",
    title: "name",
    subtitle: ["summary"],
    groups: [
      { id: "card", label: "Card" },
      { id: "page", label: "Country page" },
      { id: "facts", label: "Visa and work" },
    ],
    view: (d) => (slugOf(d) ? `/destinations/${slugOf(d)}` : null),
    fields: [
      { name: "name", label: "Name", type: "string", required: true, max: 60, group: "card" },
      { name: "slug", label: "Page address", type: "slug", from: "name", required: true, group: "card", help: "e.g. uk → /destinations/uk" },
      { ...flag("Flag", true), group: "card" },
      { name: "summary", label: "One-line summary", type: "string", required: true, max: 90, group: "card" },
      { name: "intakes", label: "Intakes", type: "string", max: 120, group: "card", help: 'e.g. "Main intakes: September and January"' },
      { name: "tuition", label: "Typical tuition", type: "string", max: 120, group: "card", help: "Only figures you have checked." },
      { name: "livingCosts", label: "Typical living costs", type: "string", max: 120, group: "card" },
      { name: "heroImage", label: "Page photo", type: "image", wide: true, group: "page" },
      { name: "intro", label: "Why study here (intro)", type: "text", rows: 4, max: 1200, group: "page" },
      { name: "highlights", label: "Highlights", type: "strings", max: 200, maxItems: 12, group: "page" },
      { name: "popularCourses", label: "Popular courses", type: "strings", max: 80, maxItems: 20, group: "page" },
      {
        name: "countries",
        label: "Countries (Europe card)",
        type: "objects",
        itemLabel: "country",
        maxItems: 40,
        group: "page",
        summary: ["name"],
        fields: [
          { name: "name", label: "Name", type: "string", required: true, max: 60 },
          flag(),
        ],
      },
      { name: "faqs", label: "Questions and answers", type: "objects", itemLabel: "question", maxItems: 20, group: "page", summary: ["question"], fields: [
        { name: "question", label: "Question", type: "string", required: true, max: 200 },
        { name: "answer", label: "Answer", type: "text", rows: 3, required: true, max: 1500 },
      ] },
      { name: "visaSteps", label: "Visa steps", type: "strings", max: 300, maxItems: 15, group: "facts" },
      { name: "postStudyWork", label: "Post-study work", type: "text", rows: 4, max: 1500, group: "facts" },
      { name: "officialLinks", label: "Official sources", type: "objects", itemLabel: "link", maxItems: 10, group: "facts", summary: ["label"], fields: [
        { name: "label", label: "Label", type: "string", required: true, max: 100 },
        { name: "url", label: "Link", type: "url", required: true },
      ] },
      { name: "lastChecked", label: "Facts last checked on", type: "date", group: "facts" },
      { ...show(), group: "card" },
    ],
  },
  {
    type: "service",
    label: "Student service",
    plural: "Student services",
    intro: "The services on the home page and the Services page. Their request forms are built in.",
    icon: "hand",
    sort: "position",
    title: "title",
    subtitle: ["description"],
    view: () => "/services",
    fields: [
      { name: "title", label: "Title", type: "string", required: true, max: 40 },
      { name: "slug", label: "Address name", type: "slug", from: "title", help: "Keep the built-in ones (e.g. visa-guidance) so the buttons open the right form." },
      { name: "description", label: "Description", type: "text", rows: 3, required: true, max: 180 },
      { name: "icon", label: "Icon", type: "select", options: serviceIconOptions, default: "globe" },
      { name: "steps", label: "How it works", type: "strings", max: 200, maxItems: 10 },
      { name: "included", label: "What's included", type: "strings", max: 200, maxItems: 12 },
      show(),
    ],
  },
  {
    type: "openNowProgramme",
    label: '"Open now" programme',
    plural: '"Open now" visas and scholarships',
    intro: "Limited-time visas, schemes and scholarships on the home page, written and checked by your experts. Switch the section on in Website settings → Sections.",
    icon: "badge",
    sort: "closes",
    title: "title",
    subtitle: ["country", "kind"],
    fields: [
      { name: "title", label: "Title", type: "string", required: true, max: 70 },
      {
        name: "kind",
        label: "Type",
        type: "select",
        radio: true,
        required: true,
        default: "visa",
        options: [
          { value: "visa", label: "Visa or work scheme" },
          { value: "scholarship", label: "Scholarship" },
          { value: "other", label: "Other programme" },
        ],
      },
      { name: "country", label: "Country", type: "string", max: 60 },
      flag(),
      { name: "summary", label: "Summary", type: "text", rows: 3, required: true, max: 220 },
      { name: "details", label: "Details (eligibility, documents, how we help)", type: "richtext", max: 8000 },
      { name: "opensAt", label: "Applications open", type: "datetime" },
      { name: "closesAt", label: "Applications close", type: "datetime" },
      { name: "officialLink", label: "Official source", type: "url", help: "The government or scholarship body's own page." },
      { name: "lastChecked", label: "Facts last checked on", type: "date", required: true },
      { name: "ctaLabel", label: "Button text", type: "string", max: 30, placeholder: "Ask an expert" },
      show("Show on website", false),
    ],
  },
  {
    type: "onshoreProgramme",
    label: "UK onshore programme",
    plural: "UK onshore programmes",
    intro: "Universities with onshore admission programmes for students already in the UK. Shown on /uk-onshore, each with an Enquire button.",
    icon: "landmark",
    sort: "position",
    title: "title",
    subtitle: ["provider", "location"],
    view: () => "/uk-onshore",
    fields: [
      { name: "title", label: "Programme", type: "string", required: true, max: 120 },
      { name: "provider", label: "University or college", type: "string", required: true, max: 120 },
      { name: "location", label: "Location", type: "string", max: 80 },
      { name: "summary", label: "Summary", type: "text", rows: 3, max: 300 },
      { name: "intakes", label: "Intakes", type: "string", max: 80 },
      show(),
    ],
  },
  {
    type: "office",
    label: "Office",
    plural: "Offices",
    intro: "Office addresses, hours, contact numbers and photos. An office shows on the website once it has an address and “Show on website” is on.",
    icon: "building",
    sort: "position",
    title: "name",
    subtitle: ["country"],
    fields: [
      { name: "name", label: "City / office name", type: "string", required: true, max: 60 },
      { name: "legalName", label: "Company name at this office", type: "string", max: 120 },
      { name: "isHeadOffice", label: "Head office", type: "boolean" },
      { name: "country", label: "Country", type: "string", required: true, max: 60 },
      { name: "countryCode", label: "Flag", type: "select", options: flagOptions, required: true },
      { name: "addressLines", label: "Address", type: "strings", max: 120, maxItems: 6, help: "One line per row." },
      { name: "mapQuery", label: "Map search text", type: "string", max: 200, help: "What to search for in Google and Apple Maps. Usually the company name and full address." },
      { name: "googleBusinessUrl", label: "Google Business link", type: "url" },
      { name: "googlePlaceId", label: "Google Place ID", type: "string", max: 120, help: "Used to show this office's Google reviews." },
      { name: "timeZone", label: "Time zone", type: "select", options: timeZoneOptions, default: "Asia/Kolkata" },
      { name: "contacts", label: "Contact details", type: "objects", itemLabel: "contact", fields: contactFields, summary: ["label", "value"], maxItems: 12 },
      { name: "hours", label: "Opening hours", type: "strings", max: 80, maxItems: 8, placeholder: "Mon–Sat: 9:30 am – 6:30 pm" },
      { name: "photos", label: "Office photos", type: "images", help: "Real photos of the office. The gallery stays hidden until there are photos." },
      { name: "showOnWebsite", label: "Show on website", type: "boolean", default: false },
    ],
  },
  {
    type: "teamMember",
    label: "Team member",
    plural: "Team",
    intro: "Counsellors and staff on the About page. Use real, recent photos.",
    icon: "users",
    sort: "position",
    title: "name",
    subtitle: ["role"],
    image: "photo",
    view: () => "/about",
    fields: [
      { name: "name", label: "Name", type: "string", required: true, max: 80 },
      { name: "role", label: "Role", type: "string", required: true, max: 80 },
      { name: "office", label: "Office", type: "reference", to: "office" },
      { name: "photo", label: "Photo", type: "image", help: "Square works best." },
      { name: "bio", label: "Short bio", type: "text", rows: 3, max: 240 },
      { name: "languages", label: "Languages", type: "strings", max: 40, maxItems: 8 },
      show(),
    ],
  },
  {
    type: "testimonial",
    label: "Success story",
    plural: "Success stories",
    intro: "Students' stories in their own words. A story only appears with the student's written consent.",
    icon: "quote",
    sort: "position",
    title: "name",
    subtitle: ["university", "course"],
    image: "photo",
    view: () => "/success-stories",
    fields: [
      { name: "name", label: "Student name", type: "string", required: true, max: 80 },
      { name: "course", label: "Course", type: "string", max: 120 },
      { name: "university", label: "University", type: "string", max: 120 },
      flag("Country"),
      { name: "quote", label: "Their words", type: "text", rows: 4, required: true, max: 400 },
      { name: "photo", label: "Photo", type: "image" },
      { name: "videoUrl", label: "Video link (YouTube)", type: "url" },
      { name: "consent", label: "Written consent received", type: "boolean", default: false, mustBeTrue: "Stories only appear on the website when this is ticked." },
      { name: "featured", label: "Show on the home page", type: "boolean", default: true },
      show(),
    ],
  },
  {
    type: "review",
    label: "Review",
    plural: "Reviews",
    intro: "Reviews from students and parents, with their star rating and photo. Add only real reviews, with the person's permission to show them.",
    icon: "star",
    sort: "position",
    title: "name",
    subtitle: ["detail"],
    image: "photo",
    view: () => "/success-stories#reviews",
    fields: [
      { name: "name", label: "Reviewer's name", type: "string", required: true, max: 80 },
      { name: "photo", label: "Reviewer's photo", type: "image", help: "Square works best. Optional." },
      {
        name: "rating",
        label: "Stars",
        type: "select",
        radio: true,
        required: true,
        default: "5",
        options: [
          { value: "5", label: "★★★★★ 5" },
          { value: "4", label: "★★★★ 4" },
          { value: "3", label: "★★★ 3" },
          { value: "2", label: "★★ 2" },
          { value: "1", label: "★ 1" },
        ],
      },
      { name: "text", label: "Review", type: "text", rows: 4, required: true, max: 800 },
      {
        name: "reviewer",
        label: "Reviewer is a",
        type: "select",
        default: "student",
        options: [
          { value: "student", label: "Student" },
          { value: "parent", label: "Parent" },
          { value: "other", label: "Other" },
        ],
      },
      { name: "detail", label: "Course, university or city (optional)", type: "string", max: 120, placeholder: "MSc Data Science, University of Leeds" },
      flag("Country (optional)"),
      { name: "date", label: "Date of the review", type: "date" },
      {
        name: "source",
        label: "Where it was given",
        type: "select",
        default: "direct",
        options: [
          { value: "direct", label: "To us directly" },
          { value: "google", label: "Google" },
          { value: "facebook", label: "Facebook" },
          { value: "whatsapp", label: "WhatsApp" },
          { value: "other", label: "Other" },
        ],
      },
      { name: "consent", label: "The reviewer agreed to it being shown", type: "boolean", default: false, mustBeTrue: "Reviews only appear on the website when this is ticked." },
      { name: "featured", label: "Show on the home page", type: "boolean", default: true },
      show(),
    ],
  },
  {
    type: "post",
    label: "News or event",
    plural: "News and events",
    intro: "News, updates, fairs and webinars. The newest show on the home page; events show until they start.",
    icon: "newspaper",
    sort: "date",
    title: "title",
    subtitle: ["date", "kind"],
    image: "image",
    view: (d) => (slugOf(d) ? `/news/${slugOf(d)}` : null),
    fields: [
      { name: "title", label: "Title", type: "string", required: true, max: 100 },
      { name: "slug", label: "Page address", type: "slug", from: "title", required: true },
      {
        name: "kind",
        label: "Type",
        type: "select",
        radio: true,
        default: "news",
        options: [
          { value: "news", label: "News or update" },
          { value: "event", label: "Event, fair or webinar" },
        ],
      },
      { name: "date", label: "Published on", type: "date", required: true },
      { name: "eventStart", label: "Event starts", type: "datetime", showIf: { field: "kind", equals: "event" } },
      { name: "eventPlace", label: "Event place or online", type: "string", max: 120, showIf: { field: "kind", equals: "event" } },
      { name: "summary", label: "Summary", type: "text", rows: 3, required: true, max: 240 },
      { name: "image", label: "Photo", type: "image", wide: true },
      { name: "body", label: "Article", type: "richtext", max: 20000 },
      { name: "sourceLink", label: "Official source (optional)", type: "url" },
      { name: "showInTicker", label: "Also show in the news ticker", type: "boolean", default: false },
      show(),
    ],
  },
  {
    type: "faq",
    label: "Question",
    plural: "FAQs",
    intro: "The FAQs page. Country pages have their own questions (Destinations).",
    icon: "help",
    sort: "position",
    title: "question",
    subtitle: ["category"],
    view: () => "/faqs",
    fields: [
      { name: "question", label: "Question", type: "string", required: true, max: 200 },
      { name: "answer", label: "Answer", type: "text", rows: 5, required: true, max: 2000 },
      {
        name: "category",
        label: "Category",
        type: "select",
        options: [
          { value: "start", label: "Getting started" },
          { value: "visa", label: "Visas" },
          { value: "costs", label: "Costs and funding" },
          { value: "parents", label: "For parents" },
          { value: "arrival", label: "After you arrive" },
        ],
      },
      show(),
    ],
  },
  {
    type: "university",
    label: "Partner university",
    plural: "Partner universities",
    intro: "The universities on the Universities page (your partners). The course finder's universities are under Course finder.",
    icon: "school",
    sort: "name",
    title: "name",
    subtitle: ["city"],
    view: () => "/universities",
    fields: [
      { name: "name", label: "Name", type: "string", required: true, max: 120 },
      flag("Country", true),
      { name: "city", label: "City", type: "string", max: 60 },
      { name: "website", label: "Website", type: "url" },
      { name: "courses", label: "Course areas", type: "strings", max: 60, maxItems: 20 },
      { name: "partner", label: "Partner university", type: "boolean", default: true },
      show(),
    ],
  },
  {
    type: "scholarship",
    label: "Scholarship or loan",
    plural: "Scholarships and loans",
    intro: "The Scholarships page. Always link the official source and the date you checked it.",
    icon: "coins",
    sort: "position",
    title: "title",
    subtitle: ["provider"],
    view: () => "/scholarships",
    fields: [
      { name: "title", label: "Title", type: "string", required: true, max: 120 },
      {
        name: "kind",
        label: "Type",
        type: "select",
        radio: true,
        default: "scholarship",
        options: [
          { value: "scholarship", label: "Scholarship" },
          { value: "loan", label: "Education loan" },
        ],
      },
      { name: "provider", label: "Provider", type: "string", max: 120 },
      flag("Country"),
      { name: "amount", label: "Value or loan amount", type: "string", max: 80 },
      { name: "eligibility", label: "Eligibility", type: "text", rows: 3, max: 1000 },
      { name: "deadline", label: "Deadline", type: "date" },
      { name: "officialLink", label: "Official source", type: "url", required: true },
      { name: "lastChecked", label: "Facts last checked on", type: "date", required: true },
      show(),
    ],
  },
  {
    type: "vacancy",
    label: "Vacancy",
    plural: "Vacancies",
    intro: "Jobs on the Careers page. Attach the job description so candidates can download it; applications arrive in the staff area (admins only).",
    icon: "briefcase",
    sort: "position",
    title: "title",
    subtitle: ["location", "employmentType"],
    view: (d) => (slugOf(d) ? `/careers/${slugOf(d)}` : null),
    fields: [
      { name: "title", label: "Job title", type: "string", required: true, max: 100 },
      { name: "slug", label: "Page address", type: "slug", from: "title", required: true },
      { name: "department", label: "Team", type: "string", max: 60, placeholder: "Counselling" },
      { name: "location", label: "Location", type: "string", required: true, max: 80, placeholder: "Mangaluru (office)" },
      {
        name: "employmentType",
        label: "Type",
        type: "select",
        default: "Full-time",
        options: ["Full-time", "Part-time", "Contract", "Internship"].map((v) => ({ value: v, label: v })),
      },
      { name: "experience", label: "Experience", type: "string", max: 60, placeholder: "1–3 years" },
      { name: "salary", label: "Salary (optional)", type: "string", max: 60 },
      { name: "summary", label: "Summary", type: "text", rows: 3, required: true, max: 300 },
      { name: "description", label: "About the role", type: "richtext", max: 10000 },
      { name: "responsibilities", label: "Responsibilities", type: "strings", max: 300, maxItems: 20 },
      { name: "requirements", label: "Requirements", type: "strings", max: 300, maxItems: 20 },
      { name: "jd", label: "Job description (PDF or Word)", type: "file", help: "Candidates can download it from the Careers page." },
      { name: "closesAt", label: "Applications close (optional)", type: "date", help: "The vacancy disappears from the website after this date." },
      show("Open for applications"),
    ],
  },
];

export const contentType = (type: string) => CONTENT_TYPES.find((t) => t.type === type);

/** The panel's menu */
export const NAV_GROUPS: { label: string; types: string[] }[] = [
  { label: "Website", types: ["siteSettings", "tickerItem", "banner", "destination", "service", "openNowProgramme", "onshoreProgramme", "office", "teamMember"] },
  { label: "Stories and pages", types: ["testimonial", "review", "post", "faq", "university", "scholarship"] },
  { label: "Careers", types: ["vacancy"] },
];

/** A field's starting value in a new item */
export function emptyValue(f: Field): unknown {
  switch (f.type) {
    case "boolean":
      return f.default ?? false;
    case "number":
      return f.default ?? "";
    case "select":
      return f.default ?? "";
    case "strings":
    case "objects":
    case "images":
      return [];
    case "object":
      return Object.fromEntries(f.fields.map((x) => [x.name, emptyValue(x)]));
    case "image":
    case "file":
      return null;
    default:
      return "";
  }
}

export function emptyItem(t: ContentType) {
  return Object.fromEntries(t.fields.map((f) => [f.name, emptyValue(f)]));
}

/** "Study in the UK!" -> "study-in-the-uk" */
export const slugify = (s: string) =>
  String(s)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/&/g, " and ")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80);

/** Each type's address in the panel: /eduspherepanel/<path> */
export const TYPE_PATH: Record<string, string> = {
  siteSettings: "settings",
  tickerItem: "ticker",
  banner: "banners",
  destination: "destinations",
  service: "services",
  openNowProgramme: "open-now",
  onshoreProgramme: "onshore",
  office: "offices",
  teamMember: "team",
  testimonial: "stories",
  review: "reviews",
  post: "news",
  faq: "faqs",
  university: "partner-universities",
  scholarship: "scholarships",
  vacancy: "vacancies",
};
export const typeByPath = (path: string) => CONTENT_TYPES.find((t) => TYPE_PATH[t.type] === path);
export const panelHref = (type: string, id?: string) => `/eduspherepanel/${TYPE_PATH[type]}${id ? `/${id}` : ""}`;
