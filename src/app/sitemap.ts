import type { MetadataRoute } from "next";
import { site } from "@/config/site";
import { countryInfo, prebuiltUniversityIds, universityHref } from "@/lib/catalogue";
import { cmsVacancies } from "@/lib/cms/store";
import { getLibrary, getSiteContent } from "@/lib/content";
import { EUROPE_COUNTRIES } from "@/lib/destinations";
import { requestHref, services } from "@/lib/portal/services";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [c, lib, unis, jobs] = await Promise.all([getSiteContent(), getLibrary(), prebuiltUniversityIds(), cmsVacancies()]);
  const pages = [
    "",
    "/destinations",
    "/services",
    "/universities",
    "/scholarships",
    "/success-stories",
    "/news",
    "/faqs",
    "/about",
    "/contact",
    "/book",
    "/privacy",
    "/apply",
    "/check-eligibility",
    "/uk-onshore",
    "/careers",
    ...services.map(requestHref),
    ...(c.sections.courseFinder ? ["/course-finder"] : []),
  ];
  return [
    ...pages.map((p) => ({ url: `${site.url}${p}`, changeFrequency: "weekly" as const, priority: p === "" ? 1 : 0.7 })),
    ...lib.destinations.map((d) => ({ url: `${site.url}/destinations/${d.id}`, changeFrequency: "monthly" as const, priority: 0.8 })),
    ...lib.destinations
      .filter((d) => countryInfo(d.id))
      .map((d) => ({ url: `${site.url}/destinations/${d.id}/universities`, changeFrequency: "monthly" as const, priority: 0.6 })),
    ...EUROPE_COUNTRIES.flatMap((e) => [
      { url: `${site.url}/destinations/${e.id}`, changeFrequency: "monthly" as const, priority: 0.7 },
      { url: `${site.url}/destinations/${e.id}/universities`, changeFrequency: "monthly" as const, priority: 0.5 },
    ]),
    ...unis.map((id) => ({ url: `${site.url}${universityHref(id)}`, changeFrequency: "monthly" as const, priority: 0.5 })),
    ...jobs.map((j) => ({ url: `${site.url}/careers/${j.slug}`, changeFrequency: "weekly" as const, priority: 0.5 })),
    ...lib.posts.map((p) => ({ url: `${site.url}/news/${p.slug}`, lastModified: p.date, changeFrequency: "yearly" as const, priority: 0.5 })),
  ];
}
