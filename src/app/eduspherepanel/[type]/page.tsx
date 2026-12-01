import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Plus } from "lucide-react";
import { ItemEditor } from "@/components/panel/ItemEditor";
import { ItemList, type ListRow } from "@/components/panel/ItemList";
import { PageTitle, btnPrimary } from "@/components/portal/ui";
import { getEditor } from "@/lib/cms/editor";
import { emptyItem, panelHref, typeByPath } from "@/lib/cms/schema";
import { itemTitle } from "@/lib/cms/values";
import { referenceOptions, statuses } from "@/lib/cms/panel";

export async function generateMetadata({ params }: PageProps<"/eduspherepanel/[type]">): Promise<Metadata> {
  const t = typeByPath((await params).type);
  return { title: t?.plural ?? "Content" };
}

type D = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");

export default async function TypePage({ params }: PageProps<"/eduspherepanel/[type]">) {
  const { type: path } = await params;
  const t = typeByPath(path);
  if (!t) notFound();
  const e = await getEditor(`/eduspherepanel/${path}`);
  if (!e.allowed) return null;

  // Website settings: one item, its form straight away
  if (t.singleton) {
    const { data: row } = await e.supabase.from("content_items").select("id, data, updated_at").eq("type", t.type).maybeSingle();
    return (
      <>
        <PageTitle title={t.plural} intro={t.intro} />
        <ItemEditor type={t.type} id={row?.id ?? null} initial={(row?.data as D) ?? emptyItem(t)} savedAt={row?.updated_at ?? null} references={await referenceOptions(e, t)} />
      </>
    );
  }

  const { data } = await e.supabase.from("content_items").select("id, data, position, updated_at").eq("type", t.type).order("position").order("created_at");
  let items = data ?? [];
  if (t.sort === "date") items = [...items].sort((a, b) => s((b.data as D).date).localeCompare(s((a.data as D).date)));
  if (t.sort === "name") items = [...items].sort((a, b) => itemTitle(t, a.data as D).localeCompare(itemTitle(t, b.data as D)));
  if (t.sort === "closes") items = [...items].sort((a, b) => (s((a.data as D).closesAt) || "9999").localeCompare(s((b.data as D).closesAt) || "9999"));

  const rows: ListRow[] = items.map((r) => {
    const d = r.data as D;
    const img = t.image ? (d[t.image] as { url?: string } | null) : null;
    return {
      id: r.id,
      title: itemTitle(t, d),
      subtitle: (t.subtitle ?? []).map((k) => s(d[k])).filter(Boolean).join(" · "),
      thumb: img?.url ?? null,
      status: statuses(t, d),
      view: t.view?.(d) ?? null,
      href: panelHref(t.type, r.id),
    };
  });

  return (
    <>
      <PageTitle title={t.plural} intro={t.intro}>
        <Link href={`${panelHref(t.type)}/new`} className={btnPrimary}>
          <Plus className="h-4.5 w-4.5" aria-hidden="true" />
          Add {t.label.toLowerCase()}
        </Link>
      </PageTitle>
      <ItemList type={t.type} rows={rows} ordered={t.sort === "position"} label={t.label} thumbs={!!t.image} />
    </>
  );
}
