import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ItemEditor } from "@/components/panel/ItemEditor";
import { PageTitle } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { referenceOptions } from "@/lib/cms/panel";
import { emptyItem, panelHref, typeByPath } from "@/lib/cms/schema";

export async function generateMetadata({ params }: PageProps<"/eduspherepanel/[type]/new">): Promise<Metadata> {
  const t = typeByPath((await params).type);
  return { title: t ? `Add ${t.label.toLowerCase()}` : "Add" };
}

export default async function NewItemPage({ params }: PageProps<"/eduspherepanel/[type]/new">) {
  const { type: path } = await params;
  const t = typeByPath(path);
  if (!t) notFound();
  if (t.singleton) redirect(panelHref(t.type));
  const e = await getEditor(`/eduspherepanel/${path}/new`);
  if (!e.allowed) return null;
  return (
    <>
      <Link href={panelHref(t.type)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t.plural}
      </Link>
      <PageTitle title={`Add ${t.label.toLowerCase()}`} />
      <ItemEditor type={t.type} id={null} initial={emptyItem(t)} savedAt={null} references={await referenceOptions(e, t)} />
    </>
  );
}
