import "server-only";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { courseKey, fold, type CourseEdit, type UniversityEdit } from "@/lib/catalogue";
import { isCountry } from "@/lib/catalogue-shared";
import type { Editor } from "./editor";

/**
 * The panel's view of the course finder: the monthly data (as downloaded, without changes) next to
 * what was added, changed or hidden in the panel, read fresh from the database.
 */

type RawUni = { i: string; n: string; c: string; r?: string; t?: string; w?: string; k?: number; f?: number; cur?: string; p?: number; ty?: string; pub?: number };
type RawCourse = [string, string, string, string, number, number, string];

const dir = () => path.join(process.cwd(), "data", "catalogue");
let unis: Promise<RawUni[]> | null = null;
const courseFiles = new Map<string, Promise<RawCourse[]>>();

async function readJson<T>(file: string): Promise<T | null> {
  try {
    return JSON.parse(await readFile(path.join(dir(), file), "utf8")) as T;
  } catch {
    return null;
  }
}

export function baseUniversities() {
  unis ??= readJson<{ items: RawUni[] }>("universities.json").then((r) => (r?.items ?? []).filter((u) => isCountry(u.c) && u.n));
  return unis;
}

function baseCourseFile(country: string) {
  let p = courseFiles.get(country);
  if (!p) {
    p = readJson<{ items: RawCourse[] }>(`courses-${country}.json`).then((r) => r?.items ?? []);
    courseFiles.set(country, p);
  }
  return p;
}

export type AdminUniversity = {
  id: string;
  country: string;
  name: string;
  region: string;
  city: string;
  website: string;
  type: string;
  feeYear: number;
  currency: string;
  size: number;
  pgwp: boolean;
  added: boolean;
  hidden: boolean;
  changed: boolean;
};

const str = (v: unknown) => (typeof v === "string" ? v : "");

function merge(base: RawUni | null, e: UniversityEdit | undefined): AdminUniversity | null {
  if (!base && !e) return null;
  const d = (e?.data ?? {}) as Record<string, unknown>;
  const pick = <T,>(k: string, fb: T): T => (k in d ? (d[k] as T) : fb);
  return {
    id: base?.i ?? e!.id,
    country: base?.c ?? e!.country,
    name: str(d.name) || base?.n || "",
    region: pick("region", base?.r ?? ""),
    city: pick("city", base?.t ?? ""),
    website: pick("website", base?.w ?? ""),
    type: pick("type", base?.ty ?? (base?.c === "canada" ? (base.pub ? "public" : "private") : "")),
    feeYear: Number(pick("feeYear", base?.f ?? 0)) || 0,
    currency: str(d.currency) || base?.cur || "",
    size: Number(pick("size", base?.k ?? 0)) || 0,
    pgwp: !!pick("pgwp", !!base?.p),
    added: !!e?.added,
    hidden: !!e?.hidden,
    changed: !!e && !e.added && Object.keys(d).length > 0,
  };
}

export async function searchAdmin(e: Editor, { q, country, edited }: { q: string; country: string; edited: boolean }, limit = 60) {
  const [base, { data: edits }] = await Promise.all([baseUniversities(), e.supabase.from("catalogue_universities").select("id, country, added, hidden, data, updated_at")]);
  const byId = new Map((edits ?? []).map((x) => [x.id, x as UniversityEdit]));
  const all = [...base.map((u) => merge(u, byId.get(u.i))!), ...(edits ?? []).filter((x) => x.added).map((x) => merge(null, x as UniversityEdit)!)];
  const needle = fold(q.trim());
  const hits = all.filter(
    (u) => (!country || u.country === country) && (!edited || u.added || u.hidden || u.changed) && (!needle || fold(`${u.name} ${u.city} ${u.region}`).includes(needle)),
  );
  hits.sort((a, b) => Number(b.added) - Number(a.added) || b.size - a.size || a.name.localeCompare(b.name));
  return { total: hits.length, items: hits.slice(0, limit), editedCount: (edits ?? []).length };
}

export type AdminCourse = {
  /** the edit row (changes, hidden, or an added course) */
  editId: string | null;
  sourceKey: string | null;
  title: string;
  level: string;
  subject: string;
  months: number;
  fee: number;
  url: string;
  hidden: boolean;
  added: boolean;
  changed: boolean;
};

export async function adminUniversity(e: Editor, id: string) {
  const [base, { data: edit }, { data: courseEdits }] = await Promise.all([
    baseUniversities(),
    e.supabase.from("catalogue_universities").select("id, country, added, hidden, data, updated_at").eq("id", id).maybeSingle(),
    e.supabase.from("catalogue_courses").select("id, university_id, source_key, hidden, title, level, subject, months, fee, url, updated_at").eq("university_id", id).order("updated_at"),
  ]);
  const raw = base.find((u) => u.i === id) ?? null;
  const u = merge(raw, (edit as UniversityEdit | null) ?? undefined);
  if (!u) return null;
  const edits = ((courseEdits ?? []) as CourseEdit[]).map((c) => ({ ...c, fee: Number(c.fee) || 0 }));
  const bySource = new Map(edits.filter((c) => c.source_key).map((c) => [c.source_key!, c]));
  const courses: AdminCourse[] = [];
  if (raw) {
    for (const [uid, title, level, subject, months, fee, url] of await baseCourseFile(raw.c)) {
      if (uid !== id) continue;
      const key = courseKey(title, level);
      const c = bySource.get(key);
      courses.push(
        c
          ? { editId: c.id, sourceKey: key, title: c.title, level: c.level, subject: c.subject, months: c.months, fee: c.fee, url: c.url, hidden: c.hidden, added: false, changed: true }
          : { editId: null, sourceKey: key, title, level, subject, months: months || 0, fee: fee || 0, url: url || "", hidden: false, added: false, changed: false },
      );
    }
  }
  for (const c of edits.filter((x) => !x.source_key))
    courses.push({ editId: c.id, sourceKey: null, title: c.title, level: c.level, subject: c.subject, months: c.months, fee: c.fee, url: c.url, hidden: c.hidden, added: true, changed: false });
  courses.sort((a, b) => Number(b.added) - Number(a.added) || a.title.localeCompare(b.title));
  return { u, courses, inData: !!raw };
}

/** Regions already used in a country, for the region suggestions */
export async function regionsOf(country: string) {
  const base = await baseUniversities();
  return [...new Set(base.filter((u) => u.c === country && u.r).map((u) => u.r!))].sort();
}
