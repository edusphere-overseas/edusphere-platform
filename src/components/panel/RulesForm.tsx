"use client";

import { useRouter } from "next/navigation";
import { useActionState, useTransition } from "react";
import { CheckCircle2, Loader2, RotateCcw } from "lucide-react";
import { resetRules, saveRules } from "@/app/eduspherepanel/eligibility/actions";
import { Pill, btnGhost, btnPrimary, input } from "@/components/portal/ui";
import { LEVELS } from "@/lib/catalogue-shared";
import { QUALIFICATIONS, type Rule } from "@/lib/eligibility";

const err = "text-xs font-semibold text-[#b42318]";
const num = `${input} py-2 text-center tabular-nums`;

/** One country's typical entry requirements, a card per level */
export function RulesForm({ country, rules, changed }: { country: string; rules: Record<string, Rule>; changed: string[] }) {
  const router = useRouter();
  const [state, action, pending] = useActionState(saveRules, null);
  const [resetting, start] = useTransition();
  const f = state?.fields ?? {};
  const box = (level: string, k: string, value: number, step: string, max: number, labelText: string) => (
    <label className="grid gap-1 text-xs font-semibold text-deep">
      {labelText}
      <input name={`${level}.${k}`} type="number" step={step} min={0} max={max} defaultValue={value} required className={num} aria-invalid={f[`${level}.${k}`] ? true : undefined} />
      {f[`${level}.${k}`] && <span className={err}>{f[`${level}.${k}`]}</span>}
    </label>
  );
  return (
    <form action={action} className="grid gap-4">
      <input type="hidden" name="country" value={country} />
      {LEVELS.map(({ id, label }) => {
        const r = rules[id];
        if (!r) return null;
        return (
          <fieldset key={id} className="grid gap-4 rounded-2xl bg-white p-5 ring-1 ring-deep/6">
            <legend className="sr-only">{label}</legend>
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-extrabold text-deep">{label}</h2>
              {changed.includes(id) && <Pill tone="amber">Changed from the default</Pill>}
            </div>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {box(id, "min", r.min, "1", 100, "Usual minimum %")}
              {box(id, "competitive", r.competitive, "1", 100, "Better-known universities %")}
              {box(id, "ielts", r.ielts, "0.5", 9, "IELTS overall")}
              {box(id, "band", r.band, "0.5", 9, "No band below")}
            </div>
            <fieldset className="grid gap-2">
              <legend className="mb-1 text-xs font-semibold text-deep">Accepted highest qualifications</legend>
              <div className="flex flex-wrap gap-2">
                {QUALIFICATIONS.map((q) => (
                  <label key={q.id} className="flex cursor-pointer items-center gap-2 rounded-full bg-mist px-3 py-1.5 text-xs font-semibold text-deep has-[:checked]:bg-teal/12 has-[:checked]:ring-1 has-[:checked]:ring-teal">
                    <input type="checkbox" name={`${id}.needs.${q.id}`} defaultChecked={r.needs.includes(q.id)} className="h-4 w-4 accent-teal" />
                    {q.label}
                  </label>
                ))}
              </div>
              {f[`${id}.needs`] && <span className={err}>{f[`${id}.needs`]}</span>}
            </fieldset>
            <label className="grid gap-1 text-xs font-semibold text-deep">
              Notes shown with the requirements (one per line)
              <textarea name={`${id}.notes`} rows={2} defaultValue={(r.notes ?? []).join("\n")} className={`${input} text-sm`} />
            </label>
          </fieldset>
        );
      })}
      <div className="sticky bottom-0 z-10 -mx-4 flex flex-wrap items-center gap-3 border-t border-deep/8 bg-mist/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
        <button type="submit" disabled={pending} className={btnPrimary}>
          {pending && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
          Save
        </button>
        {state?.ok ? (
          <span role="status" className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#17663a]">
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            {state.message}
          </span>
        ) : (
          state?.error && (
            <span role="alert" className="text-sm font-semibold text-[#b42318]">
              {state.error}
            </span>
          )
        )}
        {changed.length > 0 && (
          <button
            type="button"
            disabled={resetting}
            onClick={() =>
              start(async () => {
                await resetRules(country);
                router.refresh();
              })
            }
            className={`${btnGhost} ml-auto`}
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Back to the defaults
          </button>
        )}
      </div>
    </form>
  );
}
