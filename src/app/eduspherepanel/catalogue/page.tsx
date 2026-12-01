import type { Metadata } from "next";
import Link from "next/link";
import { Plus, Search } from "lucide-react";
import { Notice, PageTitle, Pill, btnPrimary, input } from "@/components/portal/ui";
import { locationLabel } from "@/lib/catalogue";
import { CATALOGUE_COUNTRIES, countryInfo } from "@/lib/catalogue-shared";
import { searchAdmin } from "@/lib/cms/catalogue-admin";
import { getEditor } from "@/lib/cms/editor";

export const metadata: Metadata = { title: "Universities and courses" };

export default async function CataloguePage({ searchParams }: PageProps<"/eduspherepanel/catalogue">) {
  const e = await getEditor("/eduspherepanel/catalogue");
  if (!e.allowed) return null;
  const sp = await searchParams;
  const one = (k: string) => (typeof sp[k] === "string" ? (sp[k] as string).slice(0, 100) : "");
  const q = one("q");
  const country = countryInfo(one("country")) ? one("country") : "";
  const edited = one("edited") === "1";
  const { total, items, editedCount } = await searchAdmin(e, { q, country, edited });

  return (
    <>
      <PageTitle
        title="Universities and courses"
        intro="The course finder's universities and courses come from official lists and the universities' own websites, updated every month. Add your own, correct details, or hide what shouldn't show: your changes stay in place after each monthly update."
      >
        <Link href="/eduspherepanel/catalogue/new" className={btnPrimary}>
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
          Add a university
        </Link>
      </PageTitle>
      {one("deleted") && (
        <div className="mb-4">
          <Notice tone="ok">The university and its courses were deleted.</Notice>
        </div>
      )}
      <form className="mb-4 flex flex-wrap items-end gap-3 rounded-2xl bg-white p-4 ring-1 ring-deep/6" role="search">
        <label className="grid min-w-56 flex-1 gap-1 text-xs font-semibold text-deep">
          University, city or region
          <span className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate" aria-hidden="true" />
            <input name="q" defaultValue={q} placeholder="e.g. Leeds" className={`${input} pl-10`} />
          </span>
        </label>
        <label className="grid gap-1 text-xs font-semibold text-deep">
          Country
          <select name="country" defaultValue={country} className={input}>
            <option value="">All countries</option>
            {CATALOGUE_COUNTRIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-3 text-sm font-semibold text-deep">
          <input type="checkbox" name="edited" value="1" defaultChecked={edited} className="h-4.5 w-4.5 accent-teal" />
          Only ones changed here ({editedCount})
        </label>
        <button className="rounded-full bg-deep px-5 py-3 text-sm font-semibold text-white hover:bg-navy">Search</button>
      </form>
      <p className="mb-2 text-sm text-slate">
        {total.toLocaleString("en-IN")} {total === 1 ? "university" : "universities"}
        {total > items.length ? ` (the first ${items.length}: search to narrow down)` : ""}
      </p>
      <ul className="divide-y divide-deep/6 overflow-hidden rounded-2xl bg-white ring-1 ring-deep/6">
        {items.map((u) => {
          const c = countryInfo(u.country);
          return (
            <li key={u.id}>
              <Link href={`/eduspherepanel/catalogue/${encodeURIComponent(u.id)}`} className="flex items-center gap-3 px-4 py-3 hover:bg-mist/60">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={`/flags/${c?.flag}.svg`} alt="" className="h-4 w-6 shrink-0 rounded-[2px] object-cover ring-1 ring-deep/10" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-deep">{u.name}</span>
                  <span className="block truncate text-sm text-slate">{[u.city, locationLabel(u.country, u.region), c?.name].filter(Boolean).join(", ")}</span>
                </span>
                <span className="flex shrink-0 flex-wrap justify-end gap-1.5">
                  {u.added && <Pill tone="teal">Added here</Pill>}
                  {u.changed && <Pill tone="amber">Changed</Pill>}
                  {u.hidden && <Pill tone="slate">Hidden</Pill>}
                </span>
              </Link>
            </li>
          );
        })}
        {!items.length && <li className="px-4 py-8 text-center text-sm text-slate">No universities match. Try another name, or add it.</li>}
      </ul>
    </>
  );
}
