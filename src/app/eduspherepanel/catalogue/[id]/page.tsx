import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { CourseManager, UniversityActions, UniversityForm } from "@/components/panel/CatalogueForms";
import { Notice, PageTitle, Pill } from "@/components/portal/ui";
import { countryInfo, universityHref } from "@/lib/catalogue-shared";
import { adminUniversity, regionsOf } from "@/lib/cms/catalogue-admin";
import { getEditor } from "@/lib/cms/editor";

export const metadata: Metadata = { title: "University" };

export default async function UniversityEditPage({ params, searchParams }: PageProps<"/eduspherepanel/catalogue/[id]">) {
  const id = decodeURIComponent((await params).id);
  const e = await getEditor(`/eduspherepanel/catalogue/${encodeURIComponent(id)}`);
  if (!e.allowed) return null;
  const found = await adminUniversity(e, id);
  if (!found) notFound();
  const { u, courses } = found;
  const c = countryInfo(u.country);
  const saved = (await searchParams).saved;
  return (
    <>
      <Link href="/eduspherepanel/catalogue" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Universities and courses
      </Link>
      <PageTitle title={u.name} intro={[c?.name, u.added ? "added in the panel" : "from the monthly data"].filter(Boolean).join(" · ")}>
        <div className="flex gap-1.5">
          {u.added && <Pill tone="teal">Added here</Pill>}
          {u.changed && <Pill tone="amber">Changed</Pill>}
          {u.hidden && <Pill tone="slate">Hidden</Pill>}
        </div>
      </PageTitle>
      <div className="grid gap-6">
        {saved && <Notice tone="ok">University added. Now add its courses below.</Notice>}
        {u.hidden && <Notice tone="warn">Hidden: it doesn&apos;t appear in the course finder, its country&apos;s list or the apply form.</Notice>}
        <UniversityActions u={u} website={u.hidden ? null : universityHref(u.id)} />
        <UniversityForm u={u} regions={await regionsOf(u.country)} regionLabel={c?.regionLabel ?? "Region"} />
        <CourseManager universityId={u.id} courses={courses} currency={u.currency || c?.currency || ""} />
      </div>
    </>
  );
}
