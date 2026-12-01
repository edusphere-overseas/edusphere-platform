"use server";

import { updateTag } from "next/cache";
import { isCountry, LEVELS } from "@/lib/catalogue-shared";
import { editorOrNull } from "@/lib/cms/editor";
import { RULES_TAG } from "@/lib/cms/rules";
import { DEFAULT_RULES, QUALIFICATIONS } from "@/lib/eligibility";

export type RulesState = { ok?: boolean; message?: string; error?: string; fields?: Record<string, string> } | null;

const same = (a: unknown[], b: unknown[]) => a.length === b.length && a.every((x, i) => x === b[i]);

/** Save one country's rules: levels that match the built-in defaults go back to following them */
export async function saveRules(_: RulesState, form: FormData): Promise<RulesState> {
  const e = await editorOrNull();
  if (!e) return { error: "Only admins and content editors can change the rules. Please sign in again." };
  const country = String(form.get("country") ?? "");
  if (!isCountry(country)) return { error: "Unknown country." };
  const fields: Record<string, string> = {};
  const upserts = [];
  const resets: string[] = [];
  for (const { id: level } of LEVELS) {
    const n = (k: string) => Number(String(form.get(`${level}.${k}`) ?? "").trim());
    const min = n("min");
    const competitive = n("competitive");
    const ielts = n("ielts");
    const band = n("band");
    const needs = QUALIFICATIONS.map((q) => q.id).filter((q) => form.get(`${level}.needs.${q}`) === "on");
    const notes = String(form.get(`${level}.notes`) ?? "")
      .split("\n")
      .map((x) => x.trim())
      .filter(Boolean)
      .slice(0, 6)
      .map((x) => x.slice(0, 300));
    if (!(min >= 0 && min <= 100)) fields[`${level}.min`] = "0 to 100";
    if (!(competitive >= 0 && competitive <= 100)) fields[`${level}.competitive`] = "0 to 100";
    else if (competitive < min) fields[`${level}.competitive`] = "At least the usual minimum";
    if (!(ielts >= 0 && ielts <= 9)) fields[`${level}.ielts`] = "0 to 9";
    if (!(band >= 0 && band <= 9)) fields[`${level}.band`] = "0 to 9";
    else if (band > ielts) fields[`${level}.band`] = "Not above the overall score";
    if (!needs.length) fields[`${level}.needs`] = "Choose at least one";
    const d = DEFAULT_RULES[country]?.[level];
    const unchanged = d && d.min === min && d.competitive === competitive && d.ielts === ielts && d.band === band && same(d.needs, needs) && same(d.notes ?? [], notes);
    if (unchanged) resets.push(level);
    else upserts.push({ country, level, min, competitive, ielts, band, needs, notes, updated_by: e.userId });
  }
  if (Object.keys(fields).length) return { error: "Please check the highlighted boxes.", fields };
  if (upserts.length) {
    const { error } = await e.supabase.from("eligibility_rules").upsert(upserts, { onConflict: "country,level" });
    if (error) {
      console.error("[panel] rules failed:", error.message);
      return { error: "Couldn't save. Please try again." };
    }
  }
  if (resets.length) await e.supabase.from("eligibility_rules").delete().eq("country", country).in("level", resets);
  updateTag(RULES_TAG);
  return { ok: true, message: "Saved. The eligibility check and university pages use these now." };
}

/** Back to the built-in defaults for a whole country */
export async function resetRules(country: string) {
  const e = await editorOrNull();
  if (!e) return { error: "Not allowed." };
  await e.supabase.from("eligibility_rules").delete().eq("country", country);
  updateTag(RULES_TAG);
  return { ok: true };
}
