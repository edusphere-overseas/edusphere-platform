import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarDays, GraduationCap, MapPin } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { CtaBand } from "@/components/pages/CtaBand";
import { PageHero } from "@/components/pages/PageHero";
import { Reveal } from "@/components/ui/Reveal";
import { getSiteContent, whatsappHref } from "@/lib/content";

export const metadata: Metadata = {
  title: "UK onshore programmes",
  description: "Already studying in the UK? Universities that offer onshore admission programmes for students in the UK, with free guidance from Edusphere Overseas.",
};

/**
 * Universities offering onshore admission programmes (for students already in the UK).
 * The list is managed in Content → UK onshore programmes.
 */
export default async function UkOnshorePage() {
  const c = await getSiteContent();
  const programmes = c.onshore;
  // one group per university, in the order the Content area gives
  const groups = new Map<string, typeof programmes>();
  for (const p of programmes) {
    const key = p.provider?.trim() || "Other programmes";
    groups.set(key, [...(groups.get(key) ?? []), p]);
  }
  const ask = whatsappHref(c.whatsappNumber, "Hi Edusphere, I'm in the UK and would like to know about onshore programmes.");

  return (
    <>
      <PageHero
        eyebrow="UK onshore"
        flag="gb"
        crumbs={[
          { href: "/services", label: "Services" },
          { href: "/uk-onshore", label: "UK onshore programmes" },
        ]}
        title={
          <>
            Already in the <span className="text-teal-light">UK?</span>
          </>
        }
        intro="These universities offer onshore admission programmes for students who are already studying in the UK. Choose one and we'll check the entry requirements and help with your application."
      >
        <div className="flex flex-col gap-3 sm:flex-row">
          <Link href="/request/uk-onshore" className="inline-flex items-center justify-center gap-2 rounded-full bg-teal px-6 py-3.5 font-semibold text-white transition hover:bg-teal-light">
            Tell us about yourself
            <ArrowRight className="h-4.5 w-4.5" aria-hidden="true" />
          </Link>
          <a href={ask} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5">
            <WhatsAppIcon className="h-5 w-5 text-[#25D366]" />
            Ask on WhatsApp
          </a>
        </div>
      </PageHero>

      <section className="py-14 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          {groups.size === 0 ? (
            <Reveal className="rounded-3xl border border-white/10 bg-white/[0.03] p-8 text-center sm:p-12">
              <GraduationCap className="mx-auto h-10 w-10 text-teal-light" aria-hidden="true" />
              <h2 className="mt-4 text-2xl font-extrabold text-white">Programmes are being added</h2>
              <p className="mx-auto mt-3 max-w-xl leading-relaxed text-white/70">
                Our list of universities with onshore programmes is being updated. Tell us about your current course and visa and we&apos;ll match you with the
                options that fit.
              </p>
              <Link href="/request/uk-onshore" className="mt-6 inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 font-semibold text-deep hover:bg-mist">
                Tell us about yourself
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </Reveal>
          ) : (
            <div className="grid gap-10">
              {[...groups.entries()].map(([provider, list]) => (
                <Reveal key={provider}>
                  <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-white">{provider}</h2>
                  <ul className="mt-5 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {list.map((p) => (
                      <li key={p._id} className="flex flex-col rounded-3xl border border-white/10 bg-panel/60 p-6">
                        <h3 className="text-lg font-bold text-white">{p.title}</h3>
                        <p className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm text-white/60">
                          {p.location && (
                            <span className="inline-flex items-center gap-1.5">
                              <MapPin className="h-4 w-4" aria-hidden="true" />
                              {p.location}
                            </span>
                          )}
                          {p.intakes && (
                            <span className="inline-flex items-center gap-1.5">
                              <CalendarDays className="h-4 w-4" aria-hidden="true" />
                              {p.intakes}
                            </span>
                          )}
                        </p>
                        {p.summary && <p className="mt-3 flex-1 text-[0.95rem] leading-relaxed text-white/75">{p.summary}</p>}
                        <Link
                          href={`/request/uk-onshore?programme=${encodeURIComponent([p.title, p.provider].filter(Boolean).join(", "))}`}
                          className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full bg-teal px-4.5 py-2.5 text-sm font-semibold text-white transition hover:bg-teal-light"
                        >
                          Enquire about this programme
                          <ArrowRight className="h-4 w-4" aria-hidden="true" />
                        </Link>
                      </li>
                    ))}
                  </ul>
                </Reveal>
              ))}
            </div>
          )}
        </div>
      </section>

      <CtaBand whatsapp={c.whatsappNumber} title="Not sure which programme fits?" text="Tell us about your current course and visa, and a counsellor will talk you through your options." consultHref="/book?country=uk" />
    </>
  );
}
