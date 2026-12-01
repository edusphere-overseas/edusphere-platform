import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Briefcase, CalendarClock, Clock, Download, IndianRupee, MapPin } from "lucide-react";
import { ApplyForm } from "@/components/careers/ApplyForm";
import { PageHero } from "@/components/pages/PageHero";
import { JsonLd } from "@/components/seo/JsonLd";
import { RichText } from "@/components/ui/RichText";
import { cmsVacancies } from "@/lib/cms/store";
import { getSiteContent } from "@/lib/content";
import { formatDate } from "@/lib/format";
import { site } from "@/config/site";

// Waits for the page's data on the server: its shell can't be prerendered for addresses
// added after the build, and must be rebuilt whenever content is saved in the panel
export const instant = false;

export async function generateStaticParams() {
  const jobs = await cmsVacancies();
  // At least one entry is needed to prerender; an unknown address shows the 404 page.
  return jobs.length ? jobs.map((j) => ({ slug: j.slug })) : [{ slug: "openings" }];
}

export async function generateMetadata({ params }: PageProps<"/careers/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  const j = (await cmsVacancies()).find((x) => x.slug === slug);
  return j ? { title: `${j.title} – Careers`, description: j.summary } : {};
}

export default async function VacancyPage({ params }: PageProps<"/careers/[slug]">) {
  const { slug } = await params;
  const [jobs, c] = await Promise.all([cmsVacancies(), getSiteContent()]);
  const j = jobs.find((x) => x.slug === slug);
  if (!j) notFound();
  const facts = [
    { Icon: MapPin, text: j.location },
    { Icon: Briefcase, text: j.employmentType },
    ...(j.experience ? [{ Icon: Clock, text: j.experience }] : []),
    ...(j.salary ? [{ Icon: IndianRupee, text: j.salary }] : []),
    ...(j.closesAt ? [{ Icon: CalendarClock, text: `Apply by ${formatDate(j.closesAt)}` }] : []),
  ];
  const list = (title: string, items: string[]) =>
    items.length > 0 && (
      <section>
        <h2 className="text-xl font-extrabold text-white">{title}</h2>
        <ul className="mt-3 grid gap-2 text-white/80">
          {items.map((x) => (
            <li key={x} className="flex gap-3 leading-relaxed">
              <span className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-teal-light" aria-hidden="true" />
              {x}
            </li>
          ))}
        </ul>
      </section>
    );
  return (
    <>
      <JsonLd
        data={{
          "@context": "https://schema.org",
          "@type": "JobPosting",
          title: j.title,
          description: [j.summary, j.description ?? ""].join("\n\n"),
          datePosted: j.updatedAt.slice(0, 10),
          ...(j.closesAt ? { validThrough: j.closesAt } : {}),
          employmentType: j.employmentType.toUpperCase().replace("-", "_"),
          hiringOrganization: { "@type": "Organization", name: c.companyName, sameAs: site.url },
          jobLocation: { "@type": "Place", address: { "@type": "PostalAddress", addressLocality: j.location, addressCountry: "IN" } },
        }}
      />
      <PageHero
        eyebrow={j.department ? `Careers · ${j.department}` : "Careers"}
        crumbs={[
          { href: "/careers", label: "Careers" },
          { href: `/careers/${j.slug}`, label: j.title },
        ]}
        title={j.title}
        intro={j.summary}
      >
        <div className="flex flex-wrap gap-x-5 gap-y-2 text-sm text-white/75">
          {facts.map(({ Icon, text }) => (
            <span key={text} className="inline-flex items-center gap-1.5">
              <Icon className="h-4 w-4 text-teal-light" aria-hidden="true" />
              {text}
            </span>
          ))}
        </div>
      </PageHero>
      <section className="py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl items-start gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
          <div className="grid gap-8">
            {j.jd && (
              <a
                href={j.jd.url}
                download={j.jd.name}
                className="flex w-fit items-center gap-3 rounded-2xl border border-white/12 bg-white/[0.04] px-5 py-4 transition hover:border-teal-light/50"
              >
                <Download className="h-5 w-5 text-teal-light" aria-hidden="true" />
                <span>
                  <span className="block font-semibold text-white">Download the job description</span>
                  <span className="block text-xs text-white/55">{j.jd.name}</span>
                </span>
              </a>
            )}
            {j.description && (
              <div className="space-y-4 leading-relaxed text-white/80 [&_a]:font-semibold [&_a]:text-teal-light [&_a]:underline [&_h2]:mt-6 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-white [&_h3]:font-bold [&_h3]:text-white [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc">
                <RichText value={j.description} />
              </div>
            )}
            {list("What you'll do", j.responsibilities)}
            {list("What we're looking for", j.requirements)}
            <Link href="/careers" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-light hover:underline">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              All openings
            </Link>
          </div>
          <div id="apply" className="scroll-mt-24 rounded-3xl bg-white p-6 text-ink scheme-light shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] sm:p-8 lg:sticky lg:top-24">
            <ApplyForm vacancy={j.slug} title={j.title} />
          </div>
        </div>
      </section>
    </>
  );
}
