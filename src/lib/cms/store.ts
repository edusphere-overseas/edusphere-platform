import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { portalConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";
import type { FileValue, ImageValue } from "./schema";

/**
 * The website's content, from the content panel (table content_items). Read without a sign-in
 * (the content is public), cached, and refreshed straight away when something is saved in the
 * panel (cache tag "content"). The shapes match what the website's pages read.
 */
export const CONTENT_TAG = "content";

export type Row = { id: string; type: string; data: Record<string, unknown>; position: number; created_at: string; updated_at: string };

async function rows(): Promise<Row[] | null> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days"); // saves refresh at once; daily only for start/end dates
  if (!portalConfigured) return null;
  try {
    const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from("content_items").select("id, type, data, position, created_at, updated_at").order("position").order("created_at");
    if (error) throw new Error(error.message);
    return (data ?? []) as Row[];
  } catch (error) {
    console.error("[content] could not load:", error instanceof Error ? error.message : error);
    return null;
  }
}

type D = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");
const arr = <T = unknown,>(v: unknown) => (Array.isArray(v) ? (v as T[]) : []);
const nul = (v: unknown) => (v === "" || v === undefined ? null : v);
const shown = (d: D) => d.show !== false;

/** A content-panel photo, in the shape the website's image component reads */
export function photo(v: unknown) {
  const img = v as ImageValue | null;
  if (!img?.url) return null;
  return {
    alt: img.alt ?? "",
    caption: img.caption ?? null,
    asset: { _id: img.key, url: img.url, metadata: img.width && img.height ? { dimensions: { width: img.width, height: img.height } } : undefined },
  };
}

function byType(all: Row[], type: string) {
  return all.filter((r) => r.type === type);
}

function scheduled(d: D, now: number) {
  if (d.active === false) return false;
  if (s(d.startsAt) && Date.parse(s(d.startsAt)) > now) return false;
  if (s(d.endsAt) && Date.parse(s(d.endsAt)) <= now) return false;
  return true;
}

const contactsOf = (v: unknown) =>
  arr<D>(v)
    .filter((c) => c.show !== false && s(c.value))
    .map((c) => ({ kind: s(c.kind) || "phone", label: s(c.label), value: s(c.value), primary: !!c.primary }));

function postCard(r: Row, now: number) {
  const d = r.data;
  return {
    _id: r.id,
    title: s(d.title),
    slug: s(d.slug),
    kind: (s(d.kind) || "news") as "news" | "event",
    date: s(d.date),
    eventStart: nul(d.eventStart) as string | null,
    eventPlace: nul(d.eventPlace) as string | null,
    summary: s(d.summary),
    upcoming: s(d.kind) === "event" && !!s(d.eventStart) && Date.parse(s(d.eventStart)) > now,
    image: photo(d.image),
  };
}

const posts = (all: Row[]) =>
  byType(all, "post")
    .filter((r) => shown(r.data) && s(r.data.slug))
    .sort((a, b) => s(b.data.date).localeCompare(s(a.data.date)));

function story(r: Row) {
  const d = r.data;
  return {
    _id: r.id,
    name: s(d.name),
    course: nul(d.course) as string | null,
    university: nul(d.university) as string | null,
    flag: nul(d.flag) as string | null,
    quote: s(d.quote),
    videoUrl: nul(d.videoUrl) as string | null,
    photo: photo(d.photo),
  };
}

export type Review = {
  _id: string;
  name: string;
  rating: number;
  text: string;
  reviewer: string;
  detail: string | null;
  flag: string | null;
  date: string | null;
  source: string;
  photo: ReturnType<typeof photo>;
  featured: boolean;
};

function review(r: Row): Review {
  const d = r.data;
  return {
    _id: r.id,
    name: s(d.name),
    rating: Math.min(5, Math.max(1, Number(d.rating) || 5)),
    text: s(d.text),
    reviewer: s(d.reviewer) || "student",
    detail: (nul(d.detail) as string | null) ?? null,
    flag: (nul(d.flag) as string | null) ?? null,
    date: (nul(d.date) as string | null) ?? null,
    source: s(d.source) || "direct",
    photo: photo(d.photo),
    featured: d.featured !== false,
  };
}

/** True once the content panel has Website settings (until then the website reads the old content area) */
export async function cmsReady() {
  const all = await rows();
  return !!all?.some((r) => r.type === "siteSettings");
}

/** What the home page and the layout read (same shape as the old SITE_QUERY) */
export async function cmsSite() {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days"); // saves refresh at once; daily only for start/end dates
  const all = await rows();
  const settings = all?.find((r) => r.type === "siteSettings");
  if (!all || !settings) return null;
  const now = Date.now();
  const st = settings.data;
  const offices = byType(all, "office").filter((r) => r.data.showOnWebsite === true && arr(r.data.addressLines).length > 0);
  const officeName = new Map(byType(all, "office").map((r) => [r.id, s(r.data.name)]));
  const openNow = byType(all, "openNowProgramme")
    .filter((r) => r.data.show === true && (!s(r.data.closesAt) || Date.parse(s(r.data.closesAt)) > now))
    .sort((a, b) => (s(a.data.closesAt) || "9999").localeCompare(s(b.data.closesAt) || "9999") || a.position - b.position);
  const allPosts = posts(all);
  const events = allPosts
    .filter((r) => s(r.data.kind) === "event" && s(r.data.eventStart) && Date.parse(s(r.data.eventStart)) > now)
    .sort((a, b) => s(a.data.eventStart).localeCompare(s(b.data.eventStart)));
  return {
    settings: {
      companyName: s(st.companyName),
      legalName: s(st.legalName),
      tagline: s(st.tagline),
      description: s(st.description),
      whatsappNumber: s(st.whatsappNumber),
      whatsappMessage: s(st.whatsappMessage),
      contacts: contactsOf(st.contacts),
      socialLinks: arr<D>(st.socialLinks)
        .filter((l) => l.show !== false)
        .map((l) => ({ platform: s(l.platform), handle: s(l.handle), url: s(l.url) })),
      instagramPosts: arr<string>(st.instagramPosts),
      heroEyebrow: s(st.heroEyebrow) || undefined,
      heroTitleLine1: s(st.heroTitleLine1) || undefined,
      heroTitleLine2: s(st.heroTitleLine2) || undefined,
      heroIntro: s(st.heroIntro) || undefined,
      heroNote: s(st.heroNote) || undefined,
      stats: arr<D>(st.stats).map((x) => ({ value: s(x.value), label: s(x.label) })),
      intro: (st.intro as D) ?? null,
      sections: (st.sections as D) ?? null,
      portalServices: (st.portalServices as D) ?? null,
    },
    offices: offices
      .sort((a, b) => Number(!!b.data.isHeadOffice) - Number(!!a.data.isHeadOffice) || a.position - b.position)
      .map((r) => {
        const d = r.data;
        return {
          _id: r.id,
          name: s(d.name),
          legalName: nul(d.legalName) as string | null,
          isHeadOffice: !!d.isHeadOffice,
          country: s(d.country),
          countryCode: s(d.countryCode),
          addressLines: arr<string>(d.addressLines),
          mapQuery: nul(d.mapQuery) as string | null,
          googleBusinessUrl: nul(d.googleBusinessUrl) as string | null,
          googlePlaceId: nul(d.googlePlaceId) as string | null,
          timeZone: s(d.timeZone),
          hours: arr<string>(d.hours),
          contacts: contactsOf(d.contacts),
          photos: arr(d.photos).map(photo).filter(Boolean),
        };
      }),
    ticker: byType(all, "tickerItem")
      .filter((r) => scheduled(r.data, now))
      .map((r) => ({ tag: s(r.data.tag), text: s(r.data.text), link: nul(r.data.link) as string | null })),
    tickerPosts: allPosts
      .filter((r) => r.data.showInTicker === true && (s(r.data.kind) !== "event" || Date.parse(s(r.data.eventStart)) > now))
      .slice(0, 3)
      .map((r) => ({ kind: s(r.data.kind), title: s(r.data.title), slug: s(r.data.slug) })),
    banners: byType(all, "banner")
      .filter((r) => scheduled(r.data, now) && s(r.data.title))
      .map((r) => ({
        _id: r.id,
        eyebrow: nul(r.data.eyebrow) as string | null,
        title: s(r.data.title),
        subtitle: nul(r.data.subtitle) as string | null,
        flag: nul(r.data.flag) as string | null,
        ctaLabel: nul(r.data.ctaLabel) as string | null,
        ctaLink: nul(r.data.ctaLink) as string | null,
        image: photo(r.data.image),
      })),
    destinations: destinations(all).map((d) => ({ id: d.id, name: d.name, flag: d.flag, summary: d.summary, intakes: d.intakes, tuition: d.tuition, countries: d.countries })),
    services: services(all).map(({ title, slug, description, icon }) => ({ title, slug, description, icon })),
    openNow: openNow.map((r) => ({
      _id: r.id,
      title: s(r.data.title),
      kind: (s(r.data.kind) || "other") as "visa" | "scholarship" | "other",
      country: nul(r.data.country) as string | null,
      flag: nul(r.data.flag) as string | null,
      summary: s(r.data.summary),
      details: (nul(r.data.details) as string | null) ?? null,
      opensAt: nul(r.data.opensAt) as string | null,
      closesAt: nul(r.data.closesAt) as string | null,
      officialLink: nul(r.data.officialLink) as string | null,
      lastChecked: nul(r.data.lastChecked) as string | null,
      ctaLabel: nul(r.data.ctaLabel) as string | null,
    })),
    onshore: onshore(all),
    team: byType(all, "teamMember")
      .filter((r) => shown(r.data))
      .map((r) => ({
        _id: r.id,
        name: s(r.data.name),
        role: s(r.data.role),
        bio: nul(r.data.bio) as string | null,
        languages: arr<string>(r.data.languages),
        office: officeName.get(s(r.data.office)) ?? null,
        photo: photo(r.data.photo),
      })),
    stories: byType(all, "testimonial")
      .filter((r) => shown(r.data) && r.data.consent === true && r.data.featured !== false)
      .slice(0, 6)
      .map(story),
    reviews: reviews(all).filter((r) => r.featured),
    posts: allPosts.slice(0, 3).map((r) => postCard(r, now)),
    nextEvent: events[0] ? postCard(events[0], now) : null,
  };
}

function destinations(all: Row[]) {
  return byType(all, "destination")
    .filter((r) => shown(r.data) && s(r.data.slug))
    .map((r) => {
      const d = r.data;
      return {
        id: s(d.slug),
        name: s(d.name),
        flag: s(d.flag),
        summary: s(d.summary),
        intakes: nul(d.intakes) as string | null,
        tuition: nul(d.tuition) as string | null,
        livingCosts: nul(d.livingCosts) as string | null,
        intro: s(d.intro),
        highlights: arr<string>(d.highlights),
        popularCourses: arr<string>(d.popularCourses),
        countries: arr<D>(d.countries).map((c) => ({ name: s(c.name), flag: s(c.flag) })),
        visaSteps: arr<string>(d.visaSteps),
        postStudyWork: s(d.postStudyWork),
        officialLinks: arr<D>(d.officialLinks).map((l) => ({ label: s(l.label), url: s(l.url) })),
        lastChecked: nul(d.lastChecked) as string | null,
        faqs: arr<D>(d.faqs).map((f) => ({ question: s(f.question), answer: s(f.answer) })),
        heroImage: photo(d.heroImage),
      };
    });
}

function services(all: Row[]) {
  return byType(all, "service")
    .filter((r) => shown(r.data) && s(r.data.title))
    .map((r) => ({
      title: s(r.data.title),
      slug: s(r.data.slug),
      description: s(r.data.description),
      icon: nul(r.data.icon) as string | null,
      steps: arr<string>(r.data.steps),
      included: arr<string>(r.data.included),
    }));
}

function onshore(all: Row[]) {
  return byType(all, "onshoreProgramme")
    .filter((r) => shown(r.data))
    .map((r) => ({
      _id: r.id,
      title: s(r.data.title),
      provider: nul(r.data.provider) as string | null,
      location: nul(r.data.location) as string | null,
      summary: nul(r.data.summary) as string | null,
      intakes: nul(r.data.intakes) as string | null,
    }));
}

function reviews(all: Row[]) {
  return byType(all, "review")
    .filter((r) => shown(r.data) && r.data.consent === true && s(r.data.text))
    .map(review);
}

/** The inner pages' content (same shape as the old LIBRARY_QUERY) */
export async function cmsLibrary() {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days"); // saves refresh at once; daily only for start/end dates
  const all = await rows();
  if (!all?.some((r) => r.type === "siteSettings")) return null;
  const now = Date.now();
  return {
    destinations: destinations(all),
    services: services(all),
    stories: byType(all, "testimonial")
      .filter((r) => shown(r.data) && r.data.consent === true)
      .map(story),
    reviews: reviews(all),
    posts: posts(all).map((r) => postCard(r, now)),
    faqs: byType(all, "faq")
      .filter((r) => shown(r.data) && s(r.data.question))
      .map((r) => ({ question: s(r.data.question), answer: s(r.data.answer), category: nul(r.data.category) as string | null })),
    universities: byType(all, "university")
      .filter((r) => shown(r.data) && s(r.data.name))
      .sort((a, b) => s(a.data.name).localeCompare(s(b.data.name)))
      .map((r) => ({
        _id: r.id,
        name: s(r.data.name),
        flag: s(r.data.flag),
        city: nul(r.data.city) as string | null,
        website: nul(r.data.website) as string | null,
        courses: arr<string>(r.data.courses),
        partner: r.data.partner !== false,
      })),
    scholarships: byType(all, "scholarship")
      .filter((r) => shown(r.data) && s(r.data.title))
      .map((r) => ({
        _id: r.id,
        title: s(r.data.title),
        kind: (nul(r.data.kind) as "scholarship" | "loan" | null) ?? null,
        provider: nul(r.data.provider) as string | null,
        flag: nul(r.data.flag) as string | null,
        amount: nul(r.data.amount) as string | null,
        eligibility: nul(r.data.eligibility) as string | null,
        deadline: nul(r.data.deadline) as string | null,
        officialLink: s(r.data.officialLink),
        lastChecked: s(r.data.lastChecked),
      })),
  };
}

export async function cmsPost(slug: string) {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days"); // saves refresh at once; daily only for start/end dates
  const all = await rows();
  if (!all?.some((r) => r.type === "siteSettings")) return undefined;
  const r = posts(all).find((p) => s(p.data.slug) === slug);
  if (!r) return null;
  return { ...postCard(r, Date.now()), body: (nul(r.data.body) as string | null) ?? null, sourceLink: nul(r.data.sourceLink) as string | null };
}

export type Vacancy = {
  id: string;
  slug: string;
  title: string;
  department: string | null;
  location: string;
  employmentType: string;
  experience: string | null;
  salary: string | null;
  summary: string;
  description: string | null;
  responsibilities: string[];
  requirements: string[];
  jd: FileValue | null;
  closesAt: string | null;
  updatedAt: string;
};

/** Open vacancies (shown, not past their closing date) */
export async function cmsVacancies(): Promise<Vacancy[]> {
  "use cache";
  cacheTag(CONTENT_TAG);
  cacheLife("days"); // saves refresh at once; daily only for start/end dates
  const all = await rows();
  const today = new Date().toISOString().slice(0, 10);
  return byType(all ?? [], "vacancy")
    .filter((r) => shown(r.data) && s(r.data.slug) && s(r.data.title) && (!s(r.data.closesAt) || s(r.data.closesAt) >= today))
    .map((r) => {
      const d = r.data;
      const jd = d.jd as FileValue | null;
      return {
        id: r.id,
        slug: s(d.slug),
        title: s(d.title),
        department: (nul(d.department) as string | null) ?? null,
        location: s(d.location),
        employmentType: s(d.employmentType) || "Full-time",
        experience: (nul(d.experience) as string | null) ?? null,
        salary: (nul(d.salary) as string | null) ?? null,
        summary: s(d.summary),
        description: (nul(d.description) as string | null) ?? null,
        responsibilities: arr<string>(d.responsibilities),
        requirements: arr<string>(d.requirements),
        jd: jd?.url ? jd : null,
        closesAt: (nul(d.closesAt) as string | null) ?? null,
        updatedAt: r.updated_at,
      };
    });
}
