import Link from "next/link";
import { ArrowRight, ClipboardCheck, Coins, Info, Landmark, Languages, MapPin, Search } from "lucide-react";
import { UniversityCard } from "@/components/finder/Cards";
import { WhatsAppIcon } from "@/components/icons";
import { CtaBand } from "@/components/pages/CtaBand";
import { PageHero } from "@/components/pages/PageHero";
import { Reveal } from "@/components/ui/Reveal";
import { bookingHref } from "@/lib/booking";
import { applyHref, eligibilityHref, europeCountryStats, topUniversitiesIn } from "@/lib/catalogue";
import { EUROPE_COUNTRIES, type EuropeCountry } from "@/lib/destinations";
import { getSiteContent, whatsappHref } from "@/lib/content";

/** Facts that don't change from year to year. Fees, visas and work rights are for the counsellor to confirm. */
const FACTS: Record<string, { capital: string; currency: string; languages: string; eu: boolean; schengen: boolean }> = {
  germany: { capital: "Berlin", currency: "Euro (EUR)", languages: "German", eu: true, schengen: true },
  ireland: { capital: "Dublin", currency: "Euro (EUR)", languages: "English and Irish", eu: true, schengen: false },
  france: { capital: "Paris", currency: "Euro (EUR)", languages: "French", eu: true, schengen: true },
  netherlands: { capital: "Amsterdam", currency: "Euro (EUR)", languages: "Dutch", eu: true, schengen: true },
  italy: { capital: "Rome", currency: "Euro (EUR)", languages: "Italian", eu: true, schengen: true },
  spain: { capital: "Madrid", currency: "Euro (EUR)", languages: "Spanish", eu: true, schengen: true },
  sweden: { capital: "Stockholm", currency: "Swedish krona (SEK)", languages: "Swedish", eu: true, schengen: true },
  finland: { capital: "Helsinki", currency: "Euro (EUR)", languages: "Finnish and Swedish", eu: true, schengen: true },
  denmark: { capital: "Copenhagen", currency: "Danish krone (DKK)", languages: "Danish", eu: true, schengen: true },
  poland: { capital: "Warsaw", currency: "Polish złoty (PLN)", languages: "Polish", eu: true, schengen: true },
  latvia: { capital: "Riga", currency: "Euro (EUR)", languages: "Latvian", eu: true, schengen: true },
  lithuania: { capital: "Vilnius", currency: "Euro (EUR)", languages: "Lithuanian", eu: true, schengen: true },
  malta: { capital: "Valletta", currency: "Euro (EUR)", languages: "Maltese and English", eu: true, schengen: true },
  cyprus: { capital: "Nicosia", currency: "Euro (EUR)", languages: "Greek and Turkish", eu: true, schengen: false },
  hungary: { capital: "Budapest", currency: "Hungarian forint (HUF)", languages: "Hungarian", eu: true, schengen: true },
  austria: { capital: "Vienna", currency: "Euro (EUR)", languages: "German", eu: true, schengen: true },
  switzerland: { capital: "Bern", currency: "Swiss franc (CHF)", languages: "German, French, Italian and Romansh", eu: false, schengen: true },
  belgium: { capital: "Brussels", currency: "Euro (EUR)", languages: "Dutch, French and German", eu: true, schengen: true },
  norway: { capital: "Oslo", currency: "Norwegian krone (NOK)", languages: "Norwegian", eu: false, schengen: true },
  portugal: { capital: "Lisbon", currency: "Euro (EUR)", languages: "Portuguese", eu: true, schengen: true },
  "czech-republic": { capital: "Prague", currency: "Czech koruna (CZK)", languages: "Czech", eu: true, schengen: true },
  estonia: { capital: "Tallinn", currency: "Euro (EUR)", languages: "Estonian", eu: true, schengen: true },
  greece: { capital: "Athens", currency: "Euro (EUR)", languages: "Greek", eu: true, schengen: true },
  slovakia: { capital: "Bratislava", currency: "Euro (EUR)", languages: "Slovak", eu: true, schengen: true },
  slovenia: { capital: "Ljubljana", currency: "Euro (EUR)", languages: "Slovene", eu: true, schengen: true },
  croatia: { capital: "Zagreb", currency: "Euro (EUR)", languages: "Croatian", eu: true, schengen: true },
  romania: { capital: "Bucharest", currency: "Romanian leu (RON)", languages: "Romanian", eu: true, schengen: true },
  bulgaria: { capital: "Sofia", currency: "Euro (EUR)", languages: "Bulgarian", eu: true, schengen: true },
  luxembourg: { capital: "Luxembourg", currency: "Euro (EUR)", languages: "Luxembourgish, French and German", eu: true, schengen: true },
  iceland: { capital: "Reykjavík", currency: "Icelandic króna (ISK)", languages: "Icelandic", eu: false, schengen: true },
};

const fmt = (n: number) => n.toLocaleString("en-IN");

/** /destinations/germany and the other European countries (unless the Content area has its own page for one) */
export async function EuropeCountryPage({ country }: { country: EuropeCountry }) {
  const [c, stats, top] = await Promise.all([getSiteContent(), europeCountryStats(), topUniversitiesIn("europe", country.name, 6)]);
  const s = stats[country.name] ?? { universities: 0, courses: 0, cities: [] };
  const f = FACTS[country.id];
  const name = country.name;
  const ask = whatsappHref(c.whatsappNumber, `Hi Edusphere, I'm interested in studying in ${name}.`);
  const facts = [
    { icon: Landmark, label: "Capital", value: f?.capital },
    { icon: Coins, label: "Currency", value: f?.currency },
    { icon: Languages, label: "Official language", value: f ? `${f.languages}; many programmes are taught in English` : "" },
    { icon: MapPin, label: "In Europe", value: f ? [f.eu ? "European Union" : "Not in the EU", f.schengen ? "Schengen area" : "Not in Schengen"].join(" · ") : "" },
  ].filter((x) => x.value);
  const others = EUROPE_COUNTRIES.filter((x) => x.id !== country.id);

  return (
    <>
      <PageHero
        eyebrow="Study in Europe"
        flag={country.flag}
        crumbs={[
          { href: "/destinations", label: "Destinations" },
          { href: "/destinations/europe", label: "Europe" },
          { href: `/destinations/${country.id}`, label: name },
        ]}
        title={
          <>
            Study in <span className="text-teal-light">{name}</span>
          </>
        }
        intro={`${s.universities ? `${fmt(s.universities)} universities and colleges in ${name}` : `Universities in ${name}`}${
          s.courses ? `, with ${fmt(s.courses)} courses taught in English listed from their own websites` : ""
        }. Check your eligibility, apply free, or talk to a counsellor who guides students to ${name}.`}
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Link href={applyHref({ country: country.id })} className="group inline-flex items-center justify-center gap-2 rounded-full bg-teal px-6 py-3.5 font-semibold text-white transition hover:bg-teal-light">
            Apply to a university
            <ArrowRight className="h-4.5 w-4.5 transition-transform group-hover:translate-x-1" aria-hidden="true" />
          </Link>
          <Link href={eligibilityHref({ country: country.id })} className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5">
            <ClipboardCheck className="h-4.5 w-4.5" aria-hidden="true" />
            Check my eligibility
          </Link>
          <a href={ask} target="_blank" rel="noopener noreferrer" className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5">
            <WhatsAppIcon className="h-5 w-5 text-[#25D366]" />
            Ask about {name}
          </a>
        </div>
      </PageHero>

      {facts.length > 0 && (
        <section className="border-b border-white/8 bg-deeper">
          <dl className="mx-auto grid max-w-7xl gap-px px-5 sm:grid-cols-2 sm:px-8 lg:grid-cols-4">
            {facts.map((x) => (
              // A label and its value per group (screen readers read them as a pair); the icon sits inside the label
              <div key={x.label} className="relative py-6 pl-[2.125rem]">
                <dt className="text-xs font-bold uppercase tracking-[0.16em] text-white/60">
                  <x.icon className="absolute top-[1.625rem] left-0 h-5 w-5 text-teal-light" aria-hidden="true" />
                  {x.label}
                </dt>
                <dd className="mt-1.5 font-semibold text-white">{x.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      <section className="py-16 sm:py-20">
        <div className="mx-auto max-w-7xl px-5 sm:px-8">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <Reveal>
              <h2 className="text-3xl font-extrabold tracking-[-0.02em] text-white sm:text-4xl">Universities in {name}</h2>
              <p className="mt-3 max-w-2xl text-white/65">
                {s.universities ? `${fmt(s.universities)} universities and colleges` : "Universities"}
                {s.cities.length ? `, in ${s.cities.slice(0, 5).join(", ")} and more` : ""}. Pick one and apply: your counsellor checks the entry requirements and
                handles the application with you.
              </p>
            </Reveal>
            <div className="flex flex-wrap gap-3">
              {c.sections.courseFinder && s.courses > 0 && (
                <Link
                  href={`/course-finder?country=${country.id}&view=courses`}
                  className="inline-flex items-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white ring-1 ring-white/25 hover:bg-white/5"
                >
                  <Search className="h-4 w-4" aria-hidden="true" />
                  Search courses
                </Link>
              )}
              <Link href={`/destinations/${country.id}/universities`} className="inline-flex items-center gap-2 rounded-full bg-white px-5 py-3 text-sm font-semibold text-deep hover:bg-mist">
                All universities in {name}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>
          </div>
          {top.length > 0 ? (
            <ul className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {top.map((h) => (
                <UniversityCard key={h.u.id} hit={h} />
              ))}
            </ul>
          ) : (
            <p className="mt-8 rounded-2xl border border-white/10 bg-white/[0.03] p-5 text-white/70">
              Our list for {name} is being updated. Tell us where you&apos;d like to study and we&apos;ll send you a shortlist.
            </p>
          )}
        </div>
      </section>

      <section className="border-t border-white/8 bg-deeper py-14 sm:py-16">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 sm:px-8 lg:grid-cols-[1.4fr_1fr]">
          <Reveal className="rounded-3xl border border-white/10 bg-[linear-gradient(140deg,rgba(68,154,168,0.16),rgba(44,96,133,0.12))] p-6 sm:p-8">
            <h2 className="flex items-center gap-3 text-2xl font-extrabold tracking-[-0.02em] text-white">
              <Info className="h-6 w-6 text-teal-light" aria-hidden="true" />
              Good to know
            </h2>
            <ul className="mt-5 grid gap-3 text-[0.97rem] leading-relaxed text-white/80">
              <li>Many universities in {name} teach full degree programmes in English, especially at master&apos;s level. We check the language of every course you shortlist.</li>
              <li>
                Students from India need a long-stay student visa or residence permit for {name}. We give you the checklist for your situation and check it against the
                official rules.
              </li>
              <li>Tuition, scholarships and the right to work during and after your studies differ by country and university: your counsellor confirms them before you apply.</li>
            </ul>
            <Link href="/destinations/europe" className="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-teal-light hover:underline">
              About studying in Europe
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </Reveal>
          <Reveal delay={0.05}>
            <h2 className="text-lg font-bold text-white">Other countries in Europe</h2>
            <ul className="mt-4 flex flex-wrap gap-2">
              {others.map((o) => (
                <li key={o.id}>
                  <Link
                    href={`/destinations/${o.id}`}
                    className="inline-flex items-center gap-2 rounded-full border border-white/12 py-1.5 pr-3.5 pl-1.5 text-sm font-semibold text-white/80 transition hover:border-white/30 hover:text-white"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={`/flags/${o.flag}.svg`} alt="" className="h-5 w-7 rounded-[3px] object-cover ring-1 ring-white/15" />
                    {o.name}
                  </Link>
                </li>
              ))}
            </ul>
          </Reveal>
        </div>
      </section>

      <CtaBand whatsapp={c.whatsappNumber} title={`Thinking about ${name}?`} message={`Hi Edusphere, I'm interested in studying in ${name}.`} consultHref={bookingHref(country.id)} />
    </>
  );
}

/** The country grid on the Europe page and the destinations page */
export async function EuropeCountryGrid({ title = "Choose a country in Europe" }: { title?: string }) {
  const stats = await europeCountryStats();
  return (
    <Reveal>
      <h2 className="text-2xl font-extrabold tracking-[-0.02em] text-white sm:text-3xl">{title}</h2>
      <ul className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {EUROPE_COUNTRIES.map((ct) => {
          const n = stats[ct.name]?.universities ?? 0;
          return (
            <li key={ct.id}>
              <Link
                href={`/destinations/${ct.id}`}
                className="group flex items-center gap-3 rounded-2xl border border-white/10 bg-panel/60 p-3.5 transition hover:border-white/25 hover:bg-panel"
              >
                <span className="block aspect-[4/3] w-10 shrink-0 overflow-hidden rounded-lg ring-1 ring-white/20">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={`/flags/${ct.flag}.svg`} alt="" className="h-full w-full object-cover" />
                </span>
                <span className="min-w-0">
                  <span className="block truncate font-semibold text-white">{ct.name}</span>
                  {n > 0 && <span className="block text-xs text-white/60">{fmt(n)} universities</span>}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </Reveal>
  );
}
