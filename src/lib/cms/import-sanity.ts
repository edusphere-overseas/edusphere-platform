import "server-only";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { client as sanity } from "@/sanity/client";
import { newMediaKey, putObject, storageConfigured } from "./media";
import { contentType } from "./schema";
import { cleanItem, itemTitle } from "./values";
import type { Editor } from "./editor";
import type { Json } from "@/lib/supabase/database.types";

/**
 * One-time copy of the old content area (Sanity) into the content panel: every published item of
 * every type, with its photos copied to the website's own storage. Rich text becomes the panel's
 * simple formatting; references (a team member's office) are kept.
 */
export const SANITY_TYPES = [
  "siteSettings",
  "office",
  "tickerItem",
  "banner",
  "destination",
  "service",
  "openNowProgramme",
  "onshoreProgramme",
  "teamMember",
  "testimonial",
  "post",
  "faq",
  "university",
  "scholarship",
] as const;

type Doc = Record<string, unknown> & { _id: string; _type: string };
type Asset = { _id: string; url: string; mimeType?: string; originalFilename?: string; metadata?: { dimensions?: { width: number; height: number } } };

const IMAGE_MIME = ["image/jpeg", "image/png", "image/webp"];

/** Portable Text -> the panel's formatting ("## Heading", "- bullet", **bold**, _italic_, [link](url)) */
export function portableToText(blocks: unknown[]): string {
  const out: string[] = [];
  let n = 0;
  let prevList = "";
  for (const raw of blocks) {
    const b = raw as { _type?: string; style?: string; listItem?: string; children?: { text?: string; marks?: string[] }[]; markDefs?: { _key: string; _type: string; href?: string }[] };
    if (b._type !== "block") continue;
    const links = new Map((b.markDefs ?? []).filter((m) => m._type === "link" && m.href).map((m) => [m._key, m.href!]));
    const text = (b.children ?? [])
      .map((c) => {
        let t = c.text ?? "";
        if (!t.trim()) return t;
        const marks = c.marks ?? [];
        if (marks.includes("strong")) t = `**${t}**`;
        if (marks.includes("em")) t = `_${t}_`;
        const link = marks.map((m) => links.get(m)).find(Boolean);
        if (link) t = `[${t}](${link})`;
        return t;
      })
      .join("")
      .trim();
    if (!text) continue;
    let line: string;
    if (b.listItem === "number") line = `${(n = prevList === "number" ? n + 1 : 1)}. ${text}`;
    else if (b.listItem) line = `- ${text}`;
    else if (b.style === "h2") line = `## ${text}`;
    else if (b.style === "h3" || b.style === "h4") line = `### ${text}`;
    else line = text;
    const sep = b.listItem && prevList === b.listItem ? "\n" : "\n\n";
    out.push(out.length ? sep + line : line);
    prevList = b.listItem ?? "";
  }
  return out.join("");
}

const isBlocks = (v: unknown): v is unknown[] => Array.isArray(v) && v.length > 0 && v.every((x) => (x as { _type?: string })?._type === "block");
const isImage = (v: unknown) => !!v && typeof v === "object" && !!(v as { asset?: { _ref?: string } }).asset?._ref;
const isRef = (v: unknown) => !!v && typeof v === "object" && typeof (v as { _ref?: string })._ref === "string" && !(v as { asset?: unknown }).asset;

export type ImportResult = { ok: boolean; error?: string; counts?: Record<string, number>; images?: number; warnings?: string[] };

export async function importFromSanity(e: Editor, replace: boolean): Promise<ImportResult> {
  if (!e.isAdmin) return { ok: false, error: "Only admins can copy the old content." };
  const warnings: string[] = [];
  let docs: Doc[];
  let assets: Asset[];
  const reader = sanity.withConfig({ timeout: 30_000 });
  try {
    // Local testing only: the old content from a file
    const fixture = process.env.CMS_IMPORT_FIXTURE;
    if (fixture) ({ docs, assets } = JSON.parse(await readFile(fixture, "utf8")));
    else [docs, assets] = await Promise.all([
      reader.fetch<Doc[]>(`*[_type in $types && !(_id in path("drafts.**"))]`, { types: [...SANITY_TYPES] }),
      reader.fetch<Asset[]>(`*[_type == "sanity.imageAsset"]{ _id, url, mimeType, originalFilename, metadata { dimensions } }`),
    ]);
  } catch (error) {
    console.error("[import] Sanity could not be read:", error instanceof Error ? error.message : error);
    return { ok: false, error: "The old content area couldn't be reached. Please try again in a minute." };
  }
  if (!docs.length) return { ok: false, error: "The old content area has no published content to copy." };

  const { count } = await e.supabase.from("content_items").select("id", { count: "exact", head: true }).in("type", [...SANITY_TYPES]);
  if ((count ?? 0) > 0 && !replace) return { ok: false, error: "The panel already has content. Tick “Replace” to copy again." };

  const assetById = new Map(assets.map((a) => [a._id, a]));
  const newId = new Map(docs.map((d) => [d._id, randomUUID()]));
  const copied = new Map<string, Record<string, unknown> | null>();
  let images = 0;

  const copyImage = async (v: { asset: { _ref: string }; alt?: string; caption?: string; crop?: { top: number; bottom: number; left: number; right: number } }) => {
    const ref = v.asset._ref;
    const a = assetById.get(ref);
    // Keep a crop made in the old content area
    const dim = a?.metadata?.dimensions;
    const c = v.crop;
    const rect =
      dim && c && (c.top || c.bottom || c.left || c.right)
        ? [Math.round(c.left * dim.width), Math.round(c.top * dim.height), Math.round((1 - c.left - c.right) * dim.width), Math.round((1 - c.top - c.bottom) * dim.height)]
        : null;
    const cacheKey = rect ? `${ref}#${rect.join(",")}` : ref;
    if (!copied.has(cacheKey)) {
      let value: Record<string, unknown> | null = null;
      if (a?.url && storageConfigured()) {
        try {
          const res = await fetch(rect ? `${a.url}?rect=${rect.join(",")}` : a.url, { signal: AbortSignal.timeout(30_000) });
          const mime = (res.headers.get("content-type") ?? a.mimeType ?? "").split(";")[0];
          if (!res.ok) throw new Error(`HTTP ${res.status}`);
          if (!IMAGE_MIME.includes(mime)) warnings.push(`A ${mime || "file"} image wasn't copied (only JPG, PNG and WebP): ${a.originalFilename ?? ref}`);
          else {
            const bytes = new Uint8Array(await res.arrayBuffer());
            const key = newMediaKey(a.originalFilename ?? "photo", mime);
            await putObject(key, bytes, mime);
            images++;
            value = { key, url: "/" + key, width: rect ? rect[2] : dim?.width, height: rect ? rect[3] : dim?.height };
          }
        } catch (error) {
          warnings.push(`A photo couldn't be copied (${a.originalFilename ?? ref}): ${error instanceof Error ? error.message : "error"}`);
        }
      } else warnings.push(`A photo is missing in the old content area (${ref}).`);
      copied.set(cacheKey, value);
    }
    const base = copied.get(cacheKey);
    return base ? { ...base, alt: v.alt ?? "", ...(v.caption ? { caption: v.caption } : {}) } : null;
  };

  const convert = async (v: unknown): Promise<unknown> => {
    if (isBlocks(v)) return portableToText(v);
    if (isImage(v)) return copyImage(v as { asset: { _ref: string } });
    if (isRef(v)) return newId.get((v as { _ref: string })._ref) ?? "";
    if (Array.isArray(v)) return Promise.all(v.map(convert));
    if (v && typeof v === "object") {
      const o = v as Record<string, unknown>;
      if (o._type === "slug" && typeof o.current === "string") return o.current;
      const out: Record<string, unknown> = {};
      for (const [k, x] of Object.entries(o)) if (!k.startsWith("_")) out[k] = await convert(x);
      return out;
    }
    return v;
  };

  const rows = [];
  const counts: Record<string, number> = {};
  for (const d of docs) {
    const t = contentType(d._type);
    if (!t) continue;
    const raw = (await convert(d)) as Record<string, unknown>;
    const position = typeof d.order === "number" ? d.order : 10;
    const { data, errors } = cleanItem(t, raw);
    const problems = Object.keys(errors);
    if (problems.length) warnings.push(`${t.label} “${itemTitle(t, data) || d._id}”: please check ${problems.slice(0, 4).join(", ")}${problems.length > 4 ? "…" : ""}`);
    rows.push({ id: newId.get(d._id)!, type: d._type, data: data as { [key: string]: Json }, position, updated_by: e.userId });
    counts[d._type] = (counts[d._type] ?? 0) + 1;
  }
  if (!rows.some((r) => r.type === "siteSettings")) warnings.push("The old content area had no Website settings: the website keeps showing its built-in details until you save Website settings here.");

  if (replace) {
    const { error } = await e.supabase.from("content_items").delete().in("type", [...SANITY_TYPES]);
    if (error) return { ok: false, error: "Couldn't clear the panel's copy. Please try again." };
  }
  const { error } = await e.supabase.from("content_items").insert(rows);
  if (error) {
    console.error("[import] insert failed:", error.message);
    return { ok: false, error: "Couldn't save the copied content. Please try again." };
  }
  return { ok: true, counts, images, warnings };
}
