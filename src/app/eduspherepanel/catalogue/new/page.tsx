import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { UniversityForm } from "@/components/panel/CatalogueForms";
import { PageTitle } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";

export const metadata: Metadata = { title: "Add a university" };

export default async function NewUniversityPage() {
  const e = await getEditor("/eduspherepanel/catalogue/new");
  if (!e.allowed) return null;
  return (
    <>
      <Link href="/eduspherepanel/catalogue" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        Universities and courses
      </Link>
      <PageTitle title="Add a university" intro="It appears in the course finder, its country's list and the apply form straight away. You can add its courses on the next page." />
      <UniversityForm u={null} regions={[]} regionLabel="Region, state or country" />
    </>
  );
}
