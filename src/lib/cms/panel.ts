import "server-only";
import type { ListRow } from "@/components/panel/ItemList";
import type { Editor } from "./editor";
import type { ContentType } from "./schema";

type D = Record<string, unknown>;
const s = (v: unknown) => (typeof v === "string" ? v : "");
const day = (iso: string) => new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });

/** What the website does with an item right now (shown as labels in the lists) */
export function statuses(t: ContentType, d: D): ListRow["status"] {
  const now = Date.now();
  const out: ListRow["status"] = [];
  if (t.type === "office") {
    if (d.showOnWebsite !== true) out.push({ label: "Hidden", tone: "slate" });
    else if (!(Array.isArray(d.addressLines) && d.addressLines.length)) out.push({ label: "Needs an address", tone: "amber" });
  } else if (t.type === "openNowProgramme" ? d.show !== true : d.show === false) out.push({ label: t.type === "vacancy" ? "Closed" : "Hidden", tone: "slate" });
  if ((t.type === "testimonial" || t.type === "review") && d.consent !== true) out.push({ label: "Needs consent", tone: "amber" });
  if (d.active === false) out.push({ label: "Switched off", tone: "slate" });
  if (s(d.startsAt) && Date.parse(s(d.startsAt)) > now) out.push({ label: `Starts ${day(s(d.startsAt))}`, tone: "amber" });
  if (s(d.endsAt) && Date.parse(s(d.endsAt)) <= now) out.push({ label: "Ended", tone: "slate" });
  if (t.type === "vacancy" && s(d.closesAt) && s(d.closesAt) < new Date().toISOString().slice(0, 10)) out.push({ label: "Closing date passed", tone: "slate" });
  if (t.type === "openNowProgramme" && s(d.closesAt) && Date.parse(s(d.closesAt)) <= now) out.push({ label: "Closed", tone: "slate" });
  if (t.type === "post" && s(d.kind) === "event" && s(d.eventStart) && Date.parse(s(d.eventStart)) <= now) out.push({ label: "Past event", tone: "slate" });
  if (!out.length) out.push({ label: "On the website", tone: "green" });
  return out;
}

/** Options for reference fields (a team member's office) */
export async function referenceOptions(e: Editor, t: ContentType) {
  const to = [...new Set(t.fields.flatMap((f) => (f.type === "reference" ? [f.to] : [])))];
  const out: Record<string, { value: string; label: string }[]> = {};
  for (const type of to) {
    const { data } = await e.supabase.from("content_items").select("id, data").eq("type", type).order("position");
    out[type] = (data ?? []).map((r) => ({ value: r.id, label: String((r.data as D).name ?? (r.data as D).title ?? "Untitled") }));
  }
  return out;
}
