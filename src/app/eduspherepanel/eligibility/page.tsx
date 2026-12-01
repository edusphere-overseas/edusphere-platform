import type { Metadata } from "next";
import Link from "next/link";
import { RulesForm } from "@/components/panel/RulesForm";
import { PageTitle } from "@/components/portal/ui";
import { CATALOGUE_COUNTRIES, countryInfo } from "@/lib/catalogue-shared";
import { getEditor } from "@/lib/cms/editor";
import { DEFAULT_RULES, type QualificationId, type Rule } from "@/lib/eligibility";

export const metadata: Metadata = { title: "Eligibility rules" };

export default async function EligibilityPage({ searchParams }: PageProps<"/eduspherepanel/eligibility">) {
  const e = await getEditor("/eduspherepanel/eligibility");
  if (!e.allowed) return null;
  const asked = (await searchParams).country;
  const country = typeof asked === "string" && countryInfo(asked) ? asked : "uk";
  const { data } = await e.supabase.from("eligibility_rules").select("level, min, competitive, ielts, band, needs, notes").eq("country", country);
  const rules: Record<string, Rule> = { ...DEFAULT_RULES[country] };
  for (const r of data ?? [])
    rules[r.level] = { min: Number(r.min), competitive: Number(r.competitive), ielts: Number(r.ielts), band: Number(r.band), needs: r.needs as QualificationId[], notes: r.notes };
  return (
    <>
      <PageTitle
        title="Eligibility rules"
        intro="The typical entry requirements for Indian students that the eligibility check uses, and that university pages show. They're a guide: counsellors confirm with each university."
      />
      <nav aria-label="Countries" className="-mx-1 mb-5 flex gap-1 overflow-x-auto px-1 pb-1">
        {CATALOGUE_COUNTRIES.map((c) => (
          <Link
            key={c.id}
            href={`/eduspherepanel/eligibility?country=${c.id}`}
            aria-current={c.id === country ? "page" : undefined}
            className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${c.id === country ? "bg-deep text-white" : "bg-white text-slate ring-1 ring-deep/8 hover:text-deep"}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={`/flags/${c.flag}.svg`} alt="" className="h-3.5 w-5 rounded-[2px] object-cover" />
            {c.short}
          </Link>
        ))}
      </nav>
      <RulesForm key={country} country={country} rules={rules} changed={(data ?? []).map((r) => r.level)} />
    </>
  );
}
