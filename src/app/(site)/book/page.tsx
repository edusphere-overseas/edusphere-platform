import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, CalendarCheck, CheckCircle2, MapPin, Phone, Video } from "lucide-react";
import { BookingCalendar } from "@/components/booking/BookingCalendar";
import { WhatsAppIcon } from "@/components/icons";
import { PageHero } from "@/components/pages/PageHero";
import { Reveal } from "@/components/ui/Reveal";
import { getSiteContent, whatsappHref } from "@/lib/content";

export const metadata: Metadata = {
  title: "Book a free consultation",
  description:
    "Pick a time for a free 30-minute session with an Edusphere Overseas counsellor: on a video call, on the phone or at our office in Mangaluru.",
};

const ways = [
  { icon: Video, title: "Video call", text: "Google Meet: the link comes in your confirmation email." },
  { icon: Phone, title: "Phone call", text: "We call you on the number you give." },
  { icon: MapPin, title: "At our office", text: "Empire Mall, MG Road, Mangaluru." },
];

const covered = [
  "Which country, course and universities suit you",
  "Your eligibility: marks, English test and backlogs",
  "Costs, scholarships and education loans",
  "Intakes, deadlines and your next steps",
];

export default async function BookPage() {
  const c = await getSiteContent();
  return (
    <>
      <PageHero
        eyebrow="Free consultation"
        crumbs={[{ href: "/book", label: "Book a consultation" }]}
        title={
          <>
            Book a free <span className="text-teal-light">consultation</span>
          </>
        }
        intro="Pick a time that suits you for a free 30-minute session with a counsellor. Students and parents are both welcome."
      />

      <section className="py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1fr)_20rem]">
          <Reveal className="min-w-0 overflow-hidden rounded-[2rem] border border-white/10 bg-[#102a41]">
            <BookingCalendar />
          </Reveal>

          <Reveal delay={0.08} className="grid content-start gap-8">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/60">Three ways to meet</h2>
              <ul className="mt-4 grid gap-3">
                {ways.map((w) => (
                  <li key={w.title} className="flex items-start gap-3 rounded-2xl border border-white/10 bg-white/[0.03] p-4">
                    <w.icon className="mt-0.5 h-5 w-5 shrink-0 text-teal-light" aria-hidden="true" />
                    <span>
                      <span className="block font-semibold text-white">{w.title}</span>
                      <span className="block text-sm text-white/60">{w.text}</span>
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h2 className="text-sm font-bold uppercase tracking-[0.2em] text-white/60">What we&apos;ll cover</h2>
              <ul className="mt-4 grid gap-2.5">
                {covered.map((t) => (
                  <li key={t} className="flex items-start gap-2.5 text-white/80">
                    <CheckCircle2 className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-light" aria-hidden="true" />
                    {t}
                  </li>
                ))}
              </ul>
            </div>

            <p className="flex items-start gap-2.5 text-sm leading-relaxed text-white/60">
              <CalendarCheck className="mt-0.5 h-4.5 w-4.5 shrink-0 text-teal-light" aria-hidden="true" />
              You&apos;ll get a confirmation email with the details, and you can reschedule or cancel from it.
            </p>

            <div className="grid gap-3">
              <a
                href={whatsappHref(c.whatsappNumber, "Hi Edusphere, I'd like to book a free consultation.")}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-3 rounded-2xl border border-white/12 px-4 py-3.5 transition hover:border-white/30 hover:bg-white/[0.03]"
              >
                <WhatsAppIcon className="h-5.5 w-5.5 text-[#25D366]" />
                <span>
                  <span className="block font-semibold text-white">Prefer WhatsApp?</span>
                  <span className="block text-sm text-white/60">Message us and we&apos;ll find a time</span>
                </span>
              </a>
              <Link href="/contact#enquiry" className="group inline-flex items-center gap-2 text-sm font-semibold text-teal-light hover:underline">
                Or send us an enquiry
                <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
              </Link>
            </div>
          </Reveal>
        </div>
      </section>
    </>
  );
}
