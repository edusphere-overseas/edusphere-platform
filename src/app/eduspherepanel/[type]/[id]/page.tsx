import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { ItemEditor } from "@/components/panel/ItemEditor";
import { PageTitle } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { referenceOptions } from "@/lib/cms/panel";
import { panelHref, typeByPath } from "@/lib/cms/schema";
import { itemTitle } from "@/lib/cms/values";

export const metadata: Metadata = { title: "Edit" };

export default async function EditItemPage({ params }: PageProps<"/eduspherepanel/[type]/[id]">) {
  const { type: path, id } = await params;
  const t = typeByPath(path);
  if (!t || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  if (t.singleton) redirect(panelHref(t.type));
  const e = await getEditor(`/eduspherepanel/${path}/${id}`);
  if (!e.allowed) return null;
  const { data: row } = await e.supabase.from("content_items").select("id, data, updated_at").eq("id", id).eq("type", t.type).maybeSingle();
  if (!row) notFound();
  const data = row.data as Record<string, unknown>;
  return (
    <>
      <Link href={panelHref(t.type)} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-teal hover:text-navy">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
        {t.plural}
      </Link>
      <PageTitle title={itemTitle(t, data)} intro={t.label} />
      <ItemEditor type={t.type} id={row.id} initial={data} savedAt={row.updated_at} references={await referenceOptions(e, t)} />
    </>
  );
}
