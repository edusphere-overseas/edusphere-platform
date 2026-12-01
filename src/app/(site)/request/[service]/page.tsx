import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { connection } from "next/server";
import { Suspense } from "react";
import { ArrowRight, CheckCircle2 } from "lucide-react";
import { WhatsAppIcon } from "@/components/icons";
import { PageHero } from "@/components/pages/PageHero";
import { PortalServiceIcon } from "@/components/portal/ServiceIcon";
import { ServiceRequestForm } from "@/components/request/ServiceRequestForm";
import { getSiteContent, whatsappHref } from "@/lib/content";
import { destination } from "@/lib/destinations";
import { services, serviceBySlug } from "@/lib/portal/services";
import { portalConfigured } from "@/lib/supabase/env";
import { createClient } from "@/lib/supabase/server";

// Waits for the page's data on the server: its shell can't be prerendered for addresses
// added after the build, and must be rebuilt whenever content is saved in the panel
export const instant = false;

export function generateStaticParams() {
  return services.map((s) => ({ service: s.slug }));
}

export async function generateMetadata({ params }: PageProps<"/request/[service]">): Promise<Metadata> {
  const def = serviceBySlug((await params).service);
  if (!def) return {};
  return { title: def.title, description: `${def.summary} Request it free from Edusphere Overseas.` };
}

export default async function RequestPage({ params, searchParams }: PageProps<"/request/[service]">) {
  const def = serviceBySlug((await params).service);
  if (!def) notFound();
  const c = await getSiteContent();

  return (
    <>
      <PageHero
        eyebrow="Student services"
        crumbs={[
          { href: "/services", label: "Services" },
          { href: `/request/${def.slug}`, label: def.title },
        ]}
        title={<span className="text-white">{def.title}</span>}
        intro={def.weDo}
      />
      <section className="py-12 sm:py-16">
        <div className="mx-auto grid max-w-7xl grid-cols-1 items-start gap-10 px-5 sm:px-8 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
          <div className="rounded-3xl bg-white p-6 text-ink scheme-light shadow-[0_30px_80px_-30px_rgba(0,0,0,0.6)] sm:p-8">
            <Suspense fallback={<div className="h-[40rem] animate-pulse rounded-2xl bg-mist" />}>
              <RequestForm slug={def.slug} searchParams={searchParams} />
            </Suspense>
          </div>
          <aside className="grid gap-5">
            <div className="flex items-center gap-3">
              <span className="grid h-11 w-11 place-items-center rounded-2xl bg-teal/20 text-teal-light">
                <PortalServiceIcon icon={def.icon} className="h-5 w-5" />
              </span>
              <h2 className="text-xl font-extrabold text-white">How it works</h2>
            </div>
            <ol className="grid gap-3">
              {def.steps.map((s, i) => (
                <li key={s.key} className="flex items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-teal text-xs font-bold text-white">{i + 1}</span>
                  <span className="font-semibold text-white/85">{i === 0 ? "You send this request" : s.label}</span>
                </li>
              ))}
            </ol>
            <p className="text-sm leading-relaxed text-white/60">
              Your request appears in your student portal, where you can follow each step and message your counsellor. There&apos;s no charge unless a price is shown
              before you send it.
            </p>
            <a
              href={whatsappHref(c.whatsappNumber, `Hi Edusphere, I'd like help with ${def.title.toLowerCase()}.`)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-2 rounded-full px-6 py-3.5 font-semibold text-white ring-1 ring-white/25 transition hover:bg-white/5"
            >
              <WhatsAppIcon className="h-5 w-5 text-[#25D366]" />
              Prefer to chat? WhatsApp us
            </a>
            <Link href="/services" className="inline-flex items-center gap-1.5 text-sm font-semibold text-teal-light hover:underline">
              All student services
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </aside>
        </div>
      </section>
    </>
  );
}

async function RequestForm({ slug, searchParams }: { slug: string; searchParams: PageProps<"/request/[service]">["searchParams"] }) {
  const def = serviceBySlug(slug)!;
  const sp = await searchParams;
  await connection();
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 200) : "");
  const { portalServices } = await getSiteContent();

  // Signed in: the portal has the same form, for their own account
  if (portalConfigured) {
    const supabase = await createClient();
    const { data } = await supabase.auth.getClaims();
    const uid = data?.claims?.sub;
    if (uid) {
      const { data: profile } = await supabase.from("profiles").select("role, full_name, onboarded_at").eq("id", uid).maybeSingle();
      const staff = profile?.role === "admin" || profile?.role === "counsellor" || profile?.role === "editor";
      if (staff || profile?.onboarded_at) {
        return (
          <div>
            <h2 className="flex items-center gap-2 text-xl font-extrabold text-deep">
              <CheckCircle2 className="h-5 w-5 text-teal" aria-hidden="true" />
              Signed in as {profile?.full_name || "you"}
            </h2>
            <p className="mt-2 leading-relaxed text-slate">
              {staff ? (
                <>
                  Add a service request for a student from their page in the{" "}
                  <Link href="/edusphereuser/students" className="font-semibold text-teal hover:text-navy">
                    staff dashboard
                  </Link>
                  .
                </>
              ) : (
                "Request it from your student portal: it's added to your Services and your counsellor is told."
              )}
            </p>
            {!staff && (
              <Link
                href={`/portal/services/new/${def.key}`}
                className="mt-5 inline-flex items-center gap-2 rounded-full bg-teal px-6 py-3 font-semibold text-white transition hover:bg-teal-light"
              >
                Request {def.title.toLowerCase()}
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            )}
          </div>
        );
      }
    }
  }

  // Filled in from the address: ?country=germany (or a country's name), ?programme=…, ?course=…, ?university=…
  const country = destination(one("country"))?.name ?? one("country");
  const initial: Record<string, string> = {};
  for (const f of def.fields) {
    const v = f.name === "country" ? country : one(f.name);
    if (v && (f.type !== "select" || f.options?.includes(v))) initial[f.name] = v;
  }
  return <ServiceRequestForm service={def.key} setting={portalServices[def.settingsKey]} initial={initial} />;
}
