"use client";

import Link from "next/link";
import { useActionState } from "react";
import { AlertTriangle, CheckCircle2, CloudDownload, Loader2 } from "lucide-react";
import { runImport } from "@/app/eduspherepanel/import/actions";
import { btnPrimary } from "@/components/portal/ui";
import { contentType, panelHref } from "@/lib/cms/schema";

/** One button that copies the old content area's content into the panel, then a short report */
export function ImportForm({ hasContent }: { hasContent: boolean }) {
  const [state, action, pending] = useActionState(runImport, null);
  return (
    <div className="grid gap-5">
      <form action={action} className="grid gap-4 rounded-2xl bg-white p-5 ring-1 ring-deep/6 sm:p-6">
        {hasContent && (
          <label className="flex items-start gap-3 rounded-xl bg-[#fff6e5] p-4 text-sm text-deep ring-1 ring-[#f5b041]/40">
            <input type="checkbox" name="replace" className="mt-0.5 h-4.5 w-4.5 accent-[#b54708]" />
            <span>
              <span className="block font-semibold">Replace what&apos;s in the panel now</span>
              The panel already has content. Ticking this deletes it (not reviews or vacancies) and copies everything again from the old content area. Changes made here since the last copy will be lost.
            </span>
          </label>
        )}
        <div>
          <button className={btnPrimary} disabled={pending}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <CloudDownload className="h-4 w-4" aria-hidden="true" />}
            {pending ? "Copying… (this can take a minute)" : "Copy the content now"}
          </button>
        </div>
        {state?.error && (
          <p role="alert" className="flex items-center gap-2 text-sm font-semibold text-[#b42318]">
            <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            {state.error}
          </p>
        )}
      </form>
      {state?.ok && (
        <div role="status" className="rounded-2xl bg-white p-5 ring-1 ring-[#17663a]/25 sm:p-6">
          <p className="flex items-center gap-2 font-bold text-[#17663a]">
            <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            Done. The website now shows the content from this panel.
          </p>
          <ul className="mt-4 grid gap-1.5 text-sm sm:grid-cols-2">
            {Object.entries(state.counts ?? {}).map(([type, n]) => (
              <li key={type}>
                <Link href={panelHref(type)} className="font-semibold text-teal hover:text-navy">
                  {contentType(type)?.plural ?? type}
                </Link>{" "}
                <span className="text-slate">{n}</span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-sm text-slate">{state.images ?? 0} photos copied.</p>
          {!!state.warnings?.length && (
            <details className="mt-4 rounded-xl bg-mist/60 p-4 text-sm">
              <summary className="cursor-pointer font-semibold text-deep">{state.warnings.length} things to check</summary>
              <ul className="mt-2 grid list-disc gap-1 pl-5 text-slate">
                {state.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </details>
          )}
        </div>
      )}
    </div>
  );
}
