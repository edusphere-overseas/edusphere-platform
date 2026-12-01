import type { Metadata } from "next";
import { ImportForm } from "@/components/panel/ImportForm";
import { Notice, PageTitle } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { SANITY_TYPES } from "@/lib/cms/import-sanity";

export const metadata: Metadata = { title: "Copy old content" };
export const maxDuration = 300;

export default async function ImportPage() {
  const e = await getEditor("/eduspherepanel/import");
  if (!e.allowed) return null;
  if (!e.isAdmin)
    return (
      <div className="max-w-xl">
        <Notice tone="warn" title="Admins only">Only admins can copy the old content.</Notice>
      </div>
    );
  const { count } = await e.supabase.from("content_items").select("id", { count: "exact", head: true }).in("type", [...SANITY_TYPES]);
  return (
    <>
      <PageTitle
        title="Copy the old content"
        intro="Copies everything from the old content area into this panel once: website settings, destinations, services, programmes, team, offices, stories, news, FAQs, partner universities and scholarships, with their photos. After that, all changes are made here."
      />
      <div className="max-w-3xl">
        <ImportForm hasContent={(count ?? 0) > 0} />
      </div>
    </>
  );
}
