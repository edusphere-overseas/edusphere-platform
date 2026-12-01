"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useState, useTransition } from "react";
import { CheckCircle2, ExternalLink, EyeOff, Eye, Loader2, Pencil, Plus, RotateCcw, Search, Trash2 } from "lucide-react";
import { resetCourse, resetUniversity, saveCourse, saveUniversity, setCourseHidden, setUniversityHidden, type FormState } from "@/app/eduspherepanel/catalogue/actions";
import { Pill, btnGhost, btnPrimary, hint, input, label } from "@/components/portal/ui";
import { CATALOGUE_COUNTRIES, LEVELS, SUBJECTS, levelShort } from "@/lib/catalogue-shared";
import type { AdminCourse, AdminUniversity } from "@/lib/cms/catalogue-admin";

const err = "text-xs font-semibold text-[#b42318]";

function Message({ state }: { state: FormState }) {
  if (!state) return null;
  if (state.ok)
    return (
      <p role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#17663a]">
        <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
        {state.message}
      </p>
    );
  return (
    <p role="alert" className="text-sm font-semibold text-[#b42318]">
      {state.error}
    </p>
  );
}

/** A university's details (new: also its country) */
export function UniversityForm({ u, regions, regionLabel }: { u: AdminUniversity | null; regions: string[]; regionLabel: string }) {
  const [state, action, pending] = useActionState(saveUniversity, null);
  const [country, setCountry] = useState(u?.country ?? "");
  const f = state?.fields ?? {};
  const currency = CATALOGUE_COUNTRIES.find((c) => c.id === country)?.currency ?? "";
  return (
    <form action={action} className="grid gap-5 rounded-2xl bg-white p-5 ring-1 ring-deep/6 sm:p-7">
      {u && <input type="hidden" name="id" value={u.id} />}
      {!u && (
        <label className={`${label} max-w-sm`}>
          Country
          <select name="country" required value={country} onChange={(e) => setCountry(e.target.value)} className={input} aria-invalid={f.country ? true : undefined}>
            <option value="">Choose…</option>
            {CATALOGUE_COUNTRIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          {f.country && <span className={err}>{f.country}</span>}
        </label>
      )}
      <label className={label}>
        Name
        <input name="name" required defaultValue={u?.name} maxLength={200} className={input} aria-invalid={f.name ? true : undefined} />
        {f.name && <span className={err}>{f.name}</span>}
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={label}>
          {regionLabel || "Region"}
          <input name="region" list="regions" defaultValue={u?.region} maxLength={80} className={input} />
          <datalist id="regions">
            {regions.map((r) => (
              <option key={r} value={r} />
            ))}
          </datalist>
          {country === "europe" && <span className={hint}>The country in Europe, e.g. Germany.</span>}
        </label>
        <label className={label}>
          City
          <input name="city" defaultValue={u?.city} maxLength={80} className={input} />
        </label>
      </div>
      <label className={label}>
        Website
        <input name="website" type="url" defaultValue={u?.website} placeholder="https://…" className={input} aria-invalid={f.website ? true : undefined} />
        {f.website && <span className={err}>{f.website}</span>}
      </label>
      <div className="grid gap-5 sm:grid-cols-3">
        <label className={label}>
          Type
          <select name="type" defaultValue={u?.type ?? ""} className={input}>
            <option value="">Not shown</option>
            <option value="public">Public</option>
            <option value="private">Private</option>
          </select>
        </label>
        <label className={label}>
          Typical fee a year
          <input name="feeYear" inputMode="numeric" defaultValue={u?.feeYear || ""} placeholder="e.g. 18500" className={input} aria-invalid={f.feeYear ? true : undefined} />
          <span className={hint}>For international students; leave empty if you don&apos;t know.</span>
          {f.feeYear && <span className={err}>{f.feeYear}</span>}
        </label>
        <label className={label}>
          Currency
          <input name="currency" defaultValue={u?.currency || currency} maxLength={3} placeholder={currency || "GBP"} className={`${input} uppercase`} />
        </label>
      </div>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className={label}>
          Students (optional)
          <input name="size" inputMode="numeric" defaultValue={u?.size || ""} className={input} aria-invalid={f.size ? true : undefined} />
          <span className={hint}>Bigger universities are listed first.</span>
          {f.size && <span className={err}>{f.size}</span>}
        </label>
        {(country === "canada" || u?.country === "canada") && (
          <label className="flex items-center gap-2.5 self-center text-sm font-semibold text-deep">
            <input type="checkbox" name="pgwp" defaultChecked={u?.pgwp} className="h-5 w-5 accent-teal" />
            Programmes lead to a post-graduation work permit
          </label>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {u ? "Save" : "Add university"}
        </button>
        <Message state={state} />
      </div>
    </form>
  );
}

/** Hide / show / undo changes / delete */
export function UniversityActions({ u, website }: { u: AdminUniversity; website: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [confirm, setConfirm] = useState(false);
  const [problem, setProblem] = useState("");
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean } | undefined>) =>
    start(async () => {
      const r = (await fn()) as { error?: string } | undefined;
      setProblem(r?.error ?? "");
      setConfirm(false);
      router.refresh();
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      {website && (
        <a href={website} target="_blank" rel="noopener noreferrer" className={btnGhost}>
          View on website
          <ExternalLink className="h-4 w-4" aria-hidden="true" />
        </a>
      )}
      <button type="button" disabled={pending} onClick={() => run(() => setUniversityHidden(u.id, !u.hidden))} className={btnGhost}>
        {u.hidden ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
        {u.hidden ? "Show in the course finder" : "Hide from the course finder"}
      </button>
      {(u.changed || u.added || u.hidden) &&
        (confirm ? (
          <span className="flex items-center gap-2">
            <span className="text-sm font-semibold text-deep">{u.added ? "Delete this university and its courses?" : "Undo all your changes to it?"}</span>
            <button type="button" onClick={() => run(() => resetUniversity(u.id))} className="rounded-full bg-[#b42318] px-4 py-2 text-sm font-semibold text-white">
              {u.added ? "Delete" : "Undo"}
            </button>
            <button type="button" onClick={() => setConfirm(false)} className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate ring-1 ring-slate/25">
              Keep
            </button>
          </span>
        ) : (
          <button type="button" onClick={() => setConfirm(true)} className="inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold text-[#b42318] hover:bg-[#fdecec]">
            {u.added ? <Trash2 className="h-4 w-4" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
            {u.added ? "Delete" : "Undo my changes"}
          </button>
        ))}
      {pending && <Loader2 className="h-4 w-4 animate-spin text-slate" aria-label="Working" />}
      {problem && <span className={err}>{problem}</span>}
    </div>
  );
}

function CourseForm({ universityId, course, onDone, currency }: { universityId: string; course: AdminCourse | null; onDone: () => void; currency: string }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveCourse, null);
  useEffect(() => {
    if (state?.ok) {
      router.refresh();
      onDone();
    }
  }, [state, router, onDone]);
  const f = state?.fields ?? {};
  return (
    <form action={action} className="grid gap-4 rounded-xl bg-mist/60 p-4 ring-1 ring-deep/8">
      <input type="hidden" name="university" value={universityId} />
      <input type="hidden" name="editId" value={course?.editId ?? ""} />
      <input type="hidden" name="sourceKey" value={course?.sourceKey ?? ""} />
      <label className={label}>
        Course name
        <input name="title" required defaultValue={course?.title} maxLength={200} placeholder="e.g. MSc Data Science" className={input} aria-invalid={f.title ? true : undefined} />
        {f.title && <span className={err}>{f.title}</span>}
      </label>
      <div className="grid gap-4 sm:grid-cols-2">
        <label className={label}>
          Level
          <select name="level" required defaultValue={course?.level ?? "master"} className={input}>
            {LEVELS.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label className={label}>
          Subject
          <select name="subject" defaultValue={course?.subject ?? "other"} className={input}>
            {SUBJECTS.map((x) => (
              <option key={x.id} value={x.id}>
                {x.label}
              </option>
            ))}
            {!SUBJECTS.some((x) => x.id === "other") && <option value="other">Other</option>}
          </select>
        </label>
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <label className={label}>
          Length (months)
          <input name="months" inputMode="numeric" defaultValue={course?.months || ""} placeholder="12" className={input} aria-invalid={f.months ? true : undefined} />
          {f.months && <span className={err}>{f.months}</span>}
        </label>
        <label className={label}>
          Fee ({currency || "local currency"})
          <input name="fee" inputMode="numeric" defaultValue={course?.fee || ""} className={input} aria-invalid={f.fee ? true : undefined} />
          <span className={hint}>International, a year (Australia: the whole course).</span>
          {f.fee && <span className={err}>{f.fee}</span>}
        </label>
        <label className={label}>
          Course page (optional)
          <input name="url" type="url" defaultValue={course?.url} placeholder="https://…" className={input} aria-invalid={f.url ? true : undefined} />
          {f.url && <span className={err}>{f.url}</span>}
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          {course ? "Save course" : "Add course"}
        </button>
        <button type="button" onClick={onDone} className={btnGhost}>
          Cancel
        </button>
        <Message state={state?.ok ? null : state} />
      </div>
    </form>
  );
}

const money = (n: number, cur: string) => (n ? `${cur} ${n.toLocaleString("en-IN")}` : "");

/** A university's courses: search, add, edit, hide */
export function CourseManager({ universityId, courses, currency }: { universityId: string; courses: AdminCourse[]; currency: string }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [editing, setEditing] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pending, start] = useTransition();
  const [problem, setProblem] = useState("");
  const key = (c: AdminCourse) => c.editId ?? c.sourceKey ?? c.title;
  const needle = q.trim().toLowerCase();
  const shown = needle ? courses.filter((c) => c.title.toLowerCase().includes(needle)) : courses;
  const run = (fn: () => Promise<{ error?: string } | { ok: boolean }>) =>
    start(async () => {
      const r = (await fn()) as { error?: string };
      setProblem(r?.error ?? "");
      router.refresh();
    });

  return (
    <section className="grid gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-extrabold text-deep">
          Courses <span className="text-base font-semibold text-slate">({courses.filter((c) => !c.hidden).length} shown)</span>
        </h2>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)} className={btnPrimary}>
            <Plus className="h-4.5 w-4.5" aria-hidden="true" />
            Add a course
          </button>
        )}
      </div>
      {adding && <CourseForm universityId={universityId} course={null} onDone={() => setAdding(false)} currency={currency} />}
      {courses.length > 8 && (
        <label className="relative block max-w-sm">
          <span className="sr-only">Search courses</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search courses" className={`${input} rounded-full py-2.5 pl-10`} />
        </label>
      )}
      {problem && <p className={err}>{problem}</p>}
      {courses.length === 0 && !adding && <p className="rounded-2xl bg-white px-4 py-6 text-center text-sm text-slate ring-1 ring-deep/6">No courses listed yet. Students can still type their course when they apply.</p>}
      {shown.length > 0 && (
        <ul className="divide-y divide-deep/6 overflow-hidden rounded-2xl bg-white ring-1 ring-deep/6">
          {shown.slice(0, 300).map((c) =>
            editing === key(c) ? (
              <li key={key(c)} className="p-3">
                <CourseForm universityId={universityId} course={c} onDone={() => setEditing(null)} currency={currency} />
              </li>
            ) : (
              <li key={key(c)} className={`flex items-center gap-3 px-4 py-3 ${c.hidden ? "bg-mist/50" : ""}`}>
                <span className="min-w-0 flex-1">
                  <span className={`block font-semibold ${c.hidden ? "text-slate line-through" : "text-deep"}`}>{c.title}</span>
                  <span className="block text-sm text-slate">{[levelShort(c.level), c.months ? `${c.months} months` : "", money(c.fee, currency)].filter(Boolean).join(" · ")}</span>
                </span>
                <span className="hidden shrink-0 gap-1.5 sm:flex">
                  {c.added && <Pill tone="teal">Added here</Pill>}
                  {c.changed && !c.hidden && <Pill tone="amber">Changed</Pill>}
                  {c.hidden && <Pill tone="slate">Hidden</Pill>}
                </span>
                <span className="flex shrink-0 items-center">
                  <button type="button" onClick={() => setEditing(key(c))} className="grid h-9 w-9 place-items-center rounded-full text-slate hover:bg-mist hover:text-deep" aria-label={`Edit ${c.title}`} title="Edit">
                    <Pencil className="h-4 w-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    disabled={pending}
                    onClick={() => run(() => setCourseHidden(universityId, c, !c.hidden))}
                    className="grid h-9 w-9 place-items-center rounded-full text-slate hover:bg-mist hover:text-deep"
                    aria-label={c.hidden ? `Show ${c.title}` : `Hide ${c.title}`}
                    title={c.hidden ? "Show" : "Hide"}
                  >
                    {c.hidden ? <Eye className="h-4 w-4" aria-hidden="true" /> : <EyeOff className="h-4 w-4" aria-hidden="true" />}
                  </button>
                  {c.editId && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => run(() => resetCourse(c.editId!))}
                      className="grid h-9 w-9 place-items-center rounded-full text-slate hover:bg-[#fdecec] hover:text-[#b42318]"
                      aria-label={c.added ? `Delete ${c.title}` : `Undo changes to ${c.title}`}
                      title={c.added ? "Delete" : "Undo my changes"}
                    >
                      {c.added ? <Trash2 className="h-4 w-4" aria-hidden="true" /> : <RotateCcw className="h-4 w-4" aria-hidden="true" />}
                    </button>
                  )}
                </span>
              </li>
            ),
          )}
        </ul>
      )}
      {shown.length > 300 && <p className="text-xs text-slate">Showing the first 300: search to find others.</p>}
    </section>
  );
}
