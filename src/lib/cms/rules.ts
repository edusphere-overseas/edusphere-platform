import "server-only";
import { createClient } from "@supabase/supabase-js";
import { cacheLife, cacheTag } from "next/cache";
import { DEFAULT_RULES, type QualificationId, type Rules } from "@/lib/eligibility";
import { portalConfigured, supabaseKey, supabaseUrl } from "@/lib/supabase/env";

export const RULES_TAG = "eligibility";

export type RuleRow = { country: string; level: string; min: number; competitive: number; ielts: number; band: number; needs: string[]; notes: string[]; updated_at: string };

/** The rules changed in the content panel (Eligibility rules) */
export async function ruleEdits(): Promise<RuleRow[]> {
  "use cache";
  cacheTag(RULES_TAG);
  cacheLife("days"); // saves refresh at once
  if (!portalConfigured) return [];
  try {
    const db = createClient(supabaseUrl, supabaseKey, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data, error } = await db.from("eligibility_rules").select("country, level, min, competitive, ielts, band, needs, notes, updated_at");
    if (error) throw new Error(error.message);
    return (data ?? []).map((r) => ({ ...r, min: Number(r.min), competitive: Number(r.competitive), ielts: Number(r.ielts), band: Number(r.band) }));
  } catch (error) {
    console.error("[eligibility] rules could not be loaded:", error instanceof Error ? error.message : error);
    return [];
  }
}

/** The eligibility check's rules: the built-in defaults with the panel's changes */
export async function eligibilityRules(): Promise<Rules> {
  const out: Rules = Object.fromEntries(Object.entries(DEFAULT_RULES).map(([c, levels]) => [c, { ...levels }]));
  for (const r of await ruleEdits()) {
    out[r.country] ??= {};
    out[r.country][r.level] = {
      min: r.min,
      competitive: r.competitive,
      ielts: r.ielts,
      band: r.band,
      needs: r.needs as QualificationId[],
      notes: r.notes.length ? r.notes : undefined,
    };
  }
  return out;
}
