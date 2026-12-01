import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, Briefcase, Clock, Download, MapPin } from "lucide-react";
import { PageHero } from "@/components/pages/PageHero";
import { Reveal } from "@/components/ui/Reveal";
import { cmsVacancies } from "@/lib/cms/store";

export const metadata: Metadata = {
  title: "Careers",
  description: "Work with Edusphere Overseas: open roles in study-abroad counselling, admissions and operations.",
};

export default async function CareersPage() {
  const jobs = await cmsVacancies();
  return (
    <>
      <PageHero
        eyebrow="Careers"
        crumbs={[{ href: "/careers", label: "Careers" }]}
        title={
          <>
            Help students <span className="text-teal-light">study abroad</span>
          </>
        }
        intro="Join the team that guides students from Mangaluru to universities around the world. See our open roles, download the job description and apply online."
      />
      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-5xl px-5 sm:px-8">
          {jobs.length ? (
            <ul className="grid gap-5">
              {jobs.map((j, i) => (
                <Reveal key={j.id} as="li" delay={(i % 4) * 0.05} className="rounded-3xl border border-white/10 bg-panel/60 p-6 sm:p-8">
                  <div className="flex flex-wrap items-start justify-between gap-4">
                    <div className="min-w-0">
                      {j.department && <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-light">{j.department}</p>}
                      <h2 className="mt-1 text-2xl font-extrabold text-white">
                        <Link href={`/careers/${j.slug}`} className="hover:underline">
                          {j.title}
                        </Link>
                      </h2>
                      <p className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-sm text-white/65">
                        <span className="inline-flex items-center gap-1.5">
                          <MapPin className="h-4 w-4" aria-hidden="true" />
                          {j.location}
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <Briefcase className="h-4 w-4" aria-hidden="true" />
                          {j.employmentType}
                        </span>
                        {j.experience && (
                          <span className="inline-flex items-center gap-1.5">
                            <Clock className="h-4 w-4" aria-hidden="true" />
                            {j.experience}
                          </span>
                        )}
                      </p>
                    </div>
                  </div>
                  <p className="mt-4 max-w-3xl leading-relaxed text-white/75">{j.summary}</p>
                  <div className="mt-6 flex flex-wrap gap-3">
                    <Link href={`/careers/${j.slug}`} className="inline-flex items-center gap-2 rounded-full bg-teal px-5 py-3 text-sm font-semibold text-white transition hover:bg-teal-light">
                      View and apply
                      <ArrowRight className="h-4 w-4" aria-hidden="true" />
                    </Link>
                    {j.jd && (
                      <a href={j.jd.url} download={j.jd.name} className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5">
                        <Download className="h-4 w-4" aria-hidden="true" />
                        Job description
                      </a>
                    )}
                  </div>
                </Reveal>
              ))}
            </ul>
          ) : (
            <Reveal className="rounded-3xl border border-dashed border-white/15 p-8 text-center sm:p-12">
              <Briefcase className="mx-auto h-9 w-9 text-teal-light" aria-hidden="true" />
              <h2 className="mt-4 text-2xl font-extrabold text-white">No openings right now</h2>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-white/65">We post new roles here first. Please check again soon.</p>
            </Reveal>
          )}
        </div>
      </section>
    </>
  );
}
