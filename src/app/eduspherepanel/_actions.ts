"use server";

import { updateTag } from "next/cache";
import { editorOrNull } from "@/lib/cms/editor";
import { finishMediaUpload, startMediaUpload, storageConfigured, type MediaKind } from "@/lib/cms/media";
import { contentType } from "@/lib/cms/schema";
import { CONTENT_TAG } from "@/lib/cms/store";
import { cleanItem, type Errors } from "@/lib/cms/values";
import type { Json } from "@/lib/supabase/database.types";

export type SaveResult = { ok: true; id: string; savedAt: string } | { ok: false; error: string; errors?: Errors };

const NOT_ALLOWED = "Only admins and content editors can change website content. Please sign in again.";

/** Save one item (new when id is empty). The values come as JSON from the panel's form. */
export async function saveItem(type: string, id: string | null, json: string): Promise<SaveResult> {
  const e = await editorOrNull();
  if (!e) return { ok: false, error: NOT_ALLOWED };
  const t = contentType(type);
  if (!t) return { ok: false, error: "Unknown content type." };
  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(json);
  } catch {
    return { ok: false, error: "Something went wrong. Please try again." };
  }
  const { data, errors } = cleanItem(t, raw);
  if (Object.keys(errors).length) return { ok: false, error: "Please check the highlighted fields.", errors };

  // Page addresses must be unique within a type
  if (typeof data.slug === "string" && data.slug) {
    const { data: same } = await e.supabase.from("content_items").select("id").eq("type", type).eq("data->>slug", data.slug).limit(2);
    if ((same ?? []).some((r) => r.id !== id)) return { ok: false, error: "Please check the highlighted fields.", errors: { slug: "Another one already uses this address" } };
  }

  if (id) {
    const { data: row, error } = await e.supabase.from("content_items").update({ data: data as { [key: string]: Json }, updated_by: e.userId }).eq("id", id).eq("type", type).select("id, updated_at").maybeSingle();
    if (error || !row) {
      console.error("[panel] save failed:", error?.message);
      return { ok: false, error: "Couldn't save. Please try again." };
    }
    updateTag(CONTENT_TAG);
    return { ok: true, id: row.id, savedAt: row.updated_at };
  }
  if (t.singleton) {
    const { data: existing } = await e.supabase.from("content_items").select("id").eq("type", type).maybeSingle();
    if (existing) return saveItem(type, existing.id, json);
  }
  // New items go to the end of the list
  const { data: last } = await e.supabase.from("content_items").select("position").eq("type", type).order("position", { ascending: false }).limit(1).maybeSingle();
  const { data: row, error } = await e.supabase
    .from("content_items")
    .insert({ type, data: data as { [key: string]: Json }, position: (last?.position ?? 0) + 10, updated_by: e.userId })
    .select("id, updated_at")
    .single();
  if (error || !row) {
    console.error("[panel] add failed:", error?.message);
    return { ok: false, error: "Couldn't save. Please try again." };
  }
  updateTag(CONTENT_TAG);
  return { ok: true, id: row.id, savedAt: row.updated_at };
}

export async function deleteItem(type: string, id: string): Promise<{ ok: boolean; error?: string }> {
  const e = await editorOrNull();
  if (!e) return { ok: false, error: NOT_ALLOWED };
  const t = contentType(type);
  if (!t || t.singleton) return { ok: false, error: "This can't be deleted." };
  const { error, count } = await e.supabase.from("content_items").delete({ count: "exact" }).eq("id", id).eq("type", type);
  if (error || !count) return { ok: false, error: "Couldn't delete. Please try again." };
  updateTag(CONTENT_TAG);
  return { ok: true };
}

/** Move an item one place up or down its list (the order the website shows them in) */
export async function moveItem(type: string, id: string, dir: "up" | "down"): Promise<{ ok: boolean; error?: string }> {
  const e = await editorOrNull();
  if (!e) return { ok: false, error: NOT_ALLOWED };
  const { data: list } = await e.supabase.from("content_items").select("id, position").eq("type", type).order("position").order("created_at");
  const ids = (list ?? []).map((r) => r.id);
  const i = ids.indexOf(id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= ids.length) return { ok: true };
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const changes = ids.map((rid, n) => ({ id: rid, position: (n + 1) * 10 })).filter((c) => list!.find((r) => r.id === c.id)!.position !== c.position);
  for (const c of changes) {
    const { error } = await e.supabase.from("content_items").update({ position: c.position }).eq("id", c.id);
    if (error) return { ok: false, error: "Couldn't move it. Please try again." };
  }
  updateTag(CONTENT_TAG);
  return { ok: true };
}

/** Step 1 of an upload: a signed link the browser sends the file to */
export async function startUpload(kind: MediaKind, name: string, mime: string, size: number) {
  const e = await editorOrNull();
  if (!e) return { error: NOT_ALLOWED };
  if (!storageConfigured()) return { error: "File storage isn't set up yet." };
  return startMediaUpload(kind, name, mime, size);
}

/** Step 2: check what arrived */
export async function finishUpload(key: string, mime: string, size: number) {
  const e = await editorOrNull();
  if (!e) return { ok: false as const, reason: NOT_ALLOWED };
  return finishMediaUpload(key, mime, size);
}
