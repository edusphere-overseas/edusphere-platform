import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight, ClipboardCheck, DatabaseZap, GraduationCap, Inbox, Plus } from "lucide-react";
import { ICONS } from "@/components/panel/icons";
import { Card, Notice } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { NAV_GROUPS, contentType, panelHref } from "@/lib/cms/schema";
import { itemTitle } from "@/lib/cms/values";

export const metadata: Metadata = { title: "Overview" };

const when = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: "Asia/Kolkata" });

export default async function PanelHome() {
  const e = await getEditor("/eduspherepanel");
  if (!e.allowed) return null;
  const [{ data: items }, { count: uniEdits }, { count: courseEdits }, { count: ruleEdits }, apps] = await Promise.all([
    e.supabase.from("content_items").select("id, type, data, updated_at").order("updated_at", { ascending: false }),
    e.supabase.from("catalogue_universities").select("id", { count: "exact", head: true }),
    e.supabase.from("catalogue_courses").select("id", { count: "exact", head: true }),
    e.supabase.from("eligibility_rules").select("country", { count: "exact", head: true }),
    e.isAdmin ? e.supabase.from("job_applications").select("id", { count: "exact", head: true }).eq("status", "new") : Promise.resolve({ count: 0 }),
  ]);
  const count = new Map<string, number>();
  for (const r of items ?? []) count.set(r.type, (count.get(r.type) ?? 0) + 1);
  const empty = !(items ?? []).some((r) => r.type === "siteSettings");
  const recent = (items ?? []).slice(0, 6);
  const first = (e.profile.full_name || e.profile.email).split(/[\s@]/)[0];

  return (
    <div className="grid gap-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-[-0.02em] text-deep sm:text-3xl">Hello, {first}</h1>
        <p className="mt-2 max-w-2xl leading-relaxed text-slate">
          Everything on the website is edited here. Choose an area, make your change and press Save: it&apos;s live on the website straight away.
        </p>
      </div>

      {empty && (
        <Notice tone="warn" title="The website still shows the content from the old content area">
          {e.isAdmin ? (
            <>
              Copy it here once, then edit it in this panel.{" "}
              <Link href="/eduspherepanel/import" className="font-semibold underline">
                Copy from the old content area
              </Link>
            </>
          ) : (
            "Ask an admin to copy it here (Tools → Copy from old content area), then edit it in this panel."
          )}
        </Notice>
      )}

      {NAV_GROUPS.map((g) => (
        <section key={g.label}>
          <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.14em] text-slate/80">{g.label}</h2>
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {g.types.map((type) => {
              const t = contentType(type)!;
              const Icon = ICONS[t.icon];
              const n = count.get(type) ?? 0;
              return (
                <li key={type} className="relative flex items-start gap-3.5 rounded-2xl bg-white p-4 ring-1 ring-deep/6 transition hover:ring-teal/40">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal/10 text-teal">{Icon && <Icon className="h-5 w-5" aria-hidden="true" />}</span>
                  <span className="min-w-0 flex-1">
                    <Link href={panelHref(type)} className="font-bold text-deep after:absolute after:inset-0 after:content-['']">
                      {t.plural}
                    </Link>
                    <span className="mt-0.5 block text-sm text-slate">{t.singleton ? "Company, contact, sections" : n === 1 ? "1 item" : `${n} items`}</span>
                  </span>
                  {!t.singleton && (
                    <Link
                      href={`${panelHref(type)}/new`}
                      aria-label={`Add ${t.label.toLowerCase()}`}
                      className="relative z-10 grid h-9 w-9 shrink-0 place-items-center rounded-full text-teal ring-1 ring-teal/30 transition hover:bg-teal hover:text-white"
                    >
                      <Plus className="h-4.5 w-4.5" aria-hidden="true" />
                    </Link>
                  )}
                </li>
              );
            })}
            {g.label === "Careers" && e.isAdmin && (
              <li className="relative flex items-start gap-3.5 rounded-2xl bg-white p-4 ring-1 ring-deep/6 transition hover:ring-teal/40">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal/10 text-teal">
                  <Inbox className="h-5 w-5" aria-hidden="true" />
                </span>
                <span>
                  <Link href="/edusphereuser/careers" className="font-bold text-deep after:absolute after:inset-0 after:content-['']">
                    Applications
                  </Link>
                  <span className="mt-0.5 block text-sm text-slate">{apps.count ? `${apps.count} new` : "In the staff area (admins only)"}</span>
                </span>
              </li>
            )}
          </ul>
        </section>
      ))}

      <section>
        <h2 className="mb-3 text-sm font-bold uppercase tracking-[0.14em] text-slate/80">Course finder</h2>
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {[
            { href: "/eduspherepanel/catalogue", Icon: GraduationCap, title: "Universities and courses", text: `${uniEdits ?? 0} universities and ${courseEdits ?? 0} courses added or changed` },
            { href: "/eduspherepanel/eligibility", Icon: ClipboardCheck, title: "Eligibility rules", text: ruleEdits ? `${ruleEdits} changed from the defaults` : "Typical entry requirements by country and level" },
            ...(e.isAdmin ? [{ href: "/eduspherepanel/import", Icon: DatabaseZap, title: "Copy from old content area", text: "One-time copy of the content and photos" }] : []),
          ].map(({ href, Icon, title, text }) => (
            <li key={href} className="relative flex items-start gap-3.5 rounded-2xl bg-white p-4 ring-1 ring-deep/6 transition hover:ring-teal/40">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-teal/10 text-teal">
                <Icon className="h-5 w-5" aria-hidden="true" />
              </span>
              <span>
                <Link href={href} className="font-bold text-deep after:absolute after:inset-0 after:content-['']">
                  {title}
                </Link>
                <span className="mt-0.5 block text-sm text-slate">{text}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {recent.length > 0 && (
        <Card>
          <h2 className="font-bold text-deep">Recently changed</h2>
          <ul className="mt-3 divide-y divide-deep/6">
            {recent.map((r) => {
              const t = contentType(r.type);
              if (!t) return null;
              return (
                <li key={r.id}>
                  <Link href={t.singleton ? panelHref(r.type) : panelHref(r.type, r.id)} className="flex items-center justify-between gap-3 py-2.5 text-sm hover:text-teal">
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-deep">{itemTitle(t, r.data as Record<string, unknown>)}</span>
                      <span className="text-xs text-slate">
                        {t.label} · {when(r.updated_at)}
                      </span>
                    </span>
                    <ArrowRight className="h-4 w-4 shrink-0 text-slate" aria-hidden="true" />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
    </div>
  );
}
