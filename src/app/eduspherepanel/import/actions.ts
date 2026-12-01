"use server";

import { updateTag } from "next/cache";
import { editorOrNull } from "@/lib/cms/editor";
import { importFromSanity, type ImportResult } from "@/lib/cms/import-sanity";
import { CONTENT_TAG } from "@/lib/cms/store";

/** Copy everything from the old content area into the panel (admins only) */
export async function runImport(_: ImportResult | null, form: FormData): Promise<ImportResult> {
  const e = await editorOrNull();
  if (!e?.isAdmin) return { ok: false, error: "Only admins can copy the old content." };
  const result = await importFromSanity(e, form.get("replace") === "on");
  if (result.ok) updateTag(CONTENT_TAG);
  return result;
}
