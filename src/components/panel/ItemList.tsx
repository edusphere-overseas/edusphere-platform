"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ExternalLink, ImageIcon, Loader2, Search, Trash2 } from "lucide-react";
import { deleteItem, moveItem } from "@/app/eduspherepanel/_actions";
import { Pill } from "@/components/portal/ui";

export type ListRow = {
  id: string;
  title: string;
  subtitle: string;
  thumb: string | null;
  status: { label: string; tone: "slate" | "teal" | "amber" | "green" | "red" }[];
  view: string | null;
  href: string;
};

const iconBtn = "grid h-9 w-9 shrink-0 place-items-center rounded-full text-slate transition hover:bg-mist hover:text-deep disabled:opacity-30 disabled:hover:bg-transparent";

/** A content type's items: search, open, move up and down, delete (after a second click) */
export function ItemList({ type, rows, ordered, label, thumbs = false }: { type: string; rows: ListRow[]; ordered: boolean; label: string; thumbs?: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [, start] = useTransition();
  const needle = q.trim().toLowerCase();
  const shown = needle ? rows.filter((r) => `${r.title} ${r.subtitle}`.toLowerCase().includes(needle)) : rows;

  const run = (id: string, fn: () => Promise<{ ok: boolean; error?: string }>) => {
    setBusy(id);
    setError("");
    start(async () => {
      const r = await fn();
      if (!r.ok) setError(r.error ?? "Something went wrong.");
      setConfirm(null);
      setBusy(null);
      router.refresh();
    });
  };

  if (!rows.length)
    return (
      <div className="rounded-2xl border border-dashed border-slate/30 bg-white/60 px-6 py-12 text-center">
        <p className="font-bold text-deep">Nothing here yet</p>
        <p className="mt-1 text-sm text-slate">Press “Add {label.toLowerCase()}” to create the first one.</p>
      </div>
    );

  return (
    <div className="grid gap-3">
      {rows.length > 6 && (
        <label className="relative block max-w-sm">
          <span className="sr-only">Search</span>
          <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4.5 w-4.5 -translate-y-1/2 text-slate" aria-hidden="true" />
          <input
            type="search"
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search"
            className="block w-full rounded-full border border-slate/25 bg-white py-2.5 pr-4 pl-10 text-sm outline-none focus:border-teal focus:ring-3 focus:ring-teal/20"
          />
        </label>
      )}
      {error && (
        <p role="alert" className="rounded-xl bg-[#fdecec] px-4 py-2.5 text-sm font-semibold text-[#b42318]">
          {error}
        </p>
      )}
      <ul className="divide-y divide-deep/6 overflow-hidden rounded-2xl bg-white ring-1 ring-deep/6" aria-label={label}>
        {shown.map((r) => {
          const i = rows.indexOf(r);
          return (
            <li key={r.id} className="flex items-center gap-3 px-3 py-3 sm:px-4">
              {thumbs && (
                <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-mist">
                  {r.thumb ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.thumb} alt="" className="h-full w-full object-cover" />
                  ) : (
                    <ImageIcon className="h-5 w-5 text-slate/50" aria-hidden="true" />
                  )}
                </span>
              )}
              <Link href={r.href} className="min-w-0 flex-1 rounded-lg py-0.5 hover:text-teal">
                <span className="block truncate font-semibold text-deep">{r.title}</span>
                {r.subtitle && <span className="block truncate text-sm text-slate">{r.subtitle}</span>}
                <span className="mt-1.5 flex flex-wrap gap-1.5">
                  {r.status.map((st) => (
                    <Pill key={st.label} tone={st.tone}>
                      {st.label}
                    </Pill>
                  ))}
                </span>
              </Link>
              {confirm === r.id ? (
                <span className="flex shrink-0 items-center gap-2">
                  <span className="hidden text-sm font-semibold text-deep sm:inline">Delete?</span>
                  <button
                    type="button"
                    onClick={() => run(r.id, () => deleteItem(type, r.id))}
                    className="rounded-full bg-[#b42318] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#912018]"
                  >
                    {busy === r.id ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Deleting" /> : "Delete"}
                  </button>
                  <button type="button" onClick={() => setConfirm(null)} className="rounded-full px-3 py-2 text-sm font-semibold text-slate ring-1 ring-slate/25 hover:bg-mist">
                    Keep
                  </button>
                </span>
              ) : (
                <span className="flex shrink-0 items-center">
                  {r.view && (
                    <a href={r.view} target="_blank" rel="noopener noreferrer" className={`${iconBtn} hidden sm:grid`} title="View on the website" aria-label={`View ${r.title} on the website`}>
                      <ExternalLink className="h-4.5 w-4.5" aria-hidden="true" />
                    </a>
                  )}
                  {ordered && !needle && (
                    <>
                      <button type="button" disabled={i === 0 || !!busy} onClick={() => run(r.id, () => moveItem(type, r.id, "up"))} className={iconBtn} title="Move up" aria-label={`Move ${r.title} up`}>
                        <ArrowUp className="h-4.5 w-4.5" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        disabled={i === rows.length - 1 || !!busy}
                        onClick={() => run(r.id, () => moveItem(type, r.id, "down"))}
                        className={iconBtn}
                        title="Move down"
                        aria-label={`Move ${r.title} down`}
                      >
                        <ArrowDown className="h-4.5 w-4.5" aria-hidden="true" />
                      </button>
                    </>
                  )}
                  <button type="button" onClick={() => setConfirm(r.id)} className={`${iconBtn} hover:!text-[#b42318]`} title="Delete" aria-label={`Delete ${r.title}`}>
                    <Trash2 className="h-4.5 w-4.5" aria-hidden="true" />
                  </button>
                </span>
              )}
            </li>
          );
        })}
        {!shown.length && <li className="px-4 py-6 text-center text-sm text-slate">Nothing matches “{q}”.</li>}
      </ul>
      {ordered && rows.length > 1 && <p className="text-xs text-slate">The website shows them in this order. Use the arrows to change it.</p>}
    </div>
  );
}
