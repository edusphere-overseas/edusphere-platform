"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition } from "react";
import {
  ArrowDown,
  ArrowUp,
  Bold,
  CheckCircle2,
  ChevronDown,
  ExternalLink,
  FileText,
  Heading2,
  ImagePlus,
  Italic,
  Link2,
  List,
  ListOrdered,
  Loader2,
  Paperclip,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { deleteItem, saveItem } from "@/app/eduspherepanel/_actions";
import { Markdown } from "@/components/ui/Markdown";
import { btnGhost, btnPrimary, hint, input } from "@/components/portal/ui";
import { contentType, emptyValue, panelHref, slugify, type ContentType, type Field, type FileValue, type ImageValue } from "@/lib/cms/schema";
import type { Errors } from "@/lib/cms/values";
import { sizeText, uploadDocument, uploadImage } from "./upload";

type V = Record<string, unknown>;
export type Refs = Record<string, { value: string; label: string }[]>;

/** Fills in fields an item doesn't have yet (older items, new fields) */
function withDefaults(fields: Field[], v: V | null | undefined): V {
  const out: V = { ...(v ?? {}) };
  for (const f of fields) {
    if (out[f.name] === undefined || out[f.name] === null) {
      if (f.type !== "image" && f.type !== "file") out[f.name] = emptyValue(f);
    } else if (f.type === "object") out[f.name] = withDefaults(f.fields, out[f.name] as V);
  }
  return out;
}

const s = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));
const visible = (f: Field, values: V) => !f.showIf || s(values[f.showIf.field]) === s(f.showIf.equals);
const fieldLabel = "text-sm font-semibold text-deep";
const errorText = "text-xs font-semibold text-[#b42318]";
const smallBtn = "inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-sm font-semibold transition";
const iconBtn = "grid h-8 w-8 shrink-0 place-items-center rounded-full text-slate transition hover:bg-mist hover:text-deep disabled:opacity-30";

const when = (iso: string) => new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

export function ItemEditor({ type, id, initial, savedAt, references }: { type: string; id: string | null; initial: V; savedAt: string | null; references: Refs }) {
  const t = contentType(type) as ContentType;
  const router = useRouter();
  const [values, setValues] = useState<V>(() => withDefaults(t.fields, initial));
  const [dirty, setDirty] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [saved, setSaved] = useState(savedAt);
  const [tab, setTab] = useState(t.groups?.[0]?.id ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [uploads, setUploads] = useState(0);
  const [saving, start] = useTransition();
  const formRef = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);

  const change = (path: string, next: unknown) => {
    setValues((prev) => {
      const updated = setPath(prev, path, next);
      // a page address follows its title until it's changed by hand
      if (!path.includes(".")) {
        for (const f of t.fields) {
          if (f.type === "slug" && f.from === path && (!s(prev[f.name]) || s(prev[f.name]) === slugify(s(prev[path])))) updated[f.name] = slugify(s(next));
        }
      }
      return updated;
    });
    setDirty(true);
    setMsg(null);
    setErrors((prev) => (Object.keys(prev).some((k) => k === path || k.startsWith(path + ".")) ? Object.fromEntries(Object.entries(prev).filter(([k]) => !(k === path || k.startsWith(path + ".")))) : prev));
  };

  const save = () => {
    if (uploads) {
      setMsg({ ok: false, text: "Please wait for the upload to finish." });
      return;
    }
    start(async () => {
      const r = await saveItem(type, id, JSON.stringify(values));
      if (r.ok) {
        setDirty(false);
        setErrors({});
        setSaved(r.savedAt);
        setMsg({ ok: true, text: "Saved. It's live on the website." });
        if (!id && !t.singleton) router.replace(panelHref(type, r.id));
        else router.refresh();
      } else {
        const errs = r.errors ?? {};
        setErrors(errs);
        setMsg({ ok: false, text: r.error });
        const firstField = Object.keys(errs)[0]?.split(".")[0];
        const g = t.fields.find((f) => f.name === firstField)?.group;
        if (g) setTab(g);
        requestAnimationFrame(() => formRef.current?.querySelector('[aria-invalid="true"]')?.scrollIntoView({ block: "center", behavior: "smooth" }));
      }
    });
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "s") {
        e.preventDefault();
        save();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const remove = () =>
    start(async () => {
      const r = await deleteItem(type, id!);
      if (r.ok) {
        setDirty(false);
        router.push(panelHref(type));
      } else setMsg({ ok: false, text: r.error ?? "Couldn't delete." });
    });

  const groupErrors = (g: string) => Object.keys(errors).filter((k) => t.fields.find((f) => f.name === k.split(".")[0])?.group === g).length;
  const fields = t.fields.filter((f) => !t.groups || f.group === tab || !f.group);
  const view = id && t.view ? t.view(values) : null;
  const ctx: Ctx = { errors, change, refs: references, setUploads };

  return (
    <form
      ref={formRef}
      onSubmit={(e) => {
        e.preventDefault();
        save();
      }}
      noValidate
      className="grid gap-5"
    >
      {t.groups && (
        <div role="tablist" aria-label="Sections" className="-mx-1 flex gap-1 overflow-x-auto px-1 pb-1">
          {t.groups.map((g) => {
            const n = groupErrors(g.id);
            return (
              <button
                key={g.id}
                type="button"
                role="tab"
                aria-selected={tab === g.id}
                onClick={() => setTab(g.id)}
                className={`flex shrink-0 items-center gap-2 rounded-full px-4 py-2 text-sm font-semibold transition ${tab === g.id ? "bg-deep text-white" : "bg-white text-slate ring-1 ring-deep/8 hover:text-deep"}`}
              >
                {g.label}
                {n > 0 && <span className="rounded-full bg-[#b42318] px-1.5 text-xs text-white">{n}</span>}
              </button>
            );
          })}
        </div>
      )}

      <div className="grid gap-5 rounded-2xl bg-white p-5 ring-1 ring-deep/6 sm:p-7">
        {fields.filter((f) => visible(f, values)).map((f) => (
          <FieldView key={f.name} f={f} path={f.name} value={values[f.name]} ctx={ctx} />
        ))}
      </div>

      <div className="sticky bottom-0 z-20 -mx-4 border-t border-deep/8 bg-mist/95 px-4 py-3 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border sm:px-5">
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={saving} className={btnPrimary}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
            {saving ? "Saving…" : "Save"}
          </button>
          <p className="min-w-0 flex-1 text-sm" role="status" aria-live="polite">
            {msg ? (
              <span className={msg.ok ? "inline-flex items-center gap-1.5 font-semibold text-[#17663a]" : "font-semibold text-[#b42318]"}>
                {msg.ok && <CheckCircle2 className="h-4 w-4" aria-hidden="true" />}
                {msg.text}
              </span>
            ) : dirty ? (
              <span className="font-semibold text-[#9a5b00]">Unsaved changes</span>
            ) : saved ? (
              <span className="text-slate">Saved {when(saved)}</span>
            ) : (
              <span className="text-slate">Not saved yet</span>
            )}
          </p>
          {view && (
            <a href={view} target="_blank" rel="noopener noreferrer" className={`${btnGhost} hidden sm:inline-flex`}>
              View on website
              <ExternalLink className="h-4 w-4" aria-hidden="true" />
            </a>
          )}
          {id && !t.singleton &&
            (confirmDelete ? (
              <span className="flex items-center gap-2">
                <span className="text-sm font-semibold text-deep">Delete for good?</span>
                <button type="button" onClick={remove} className="rounded-full bg-[#b42318] px-4 py-2 text-sm font-semibold text-white hover:bg-[#912018]">
                  Delete
                </button>
                <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full px-3.5 py-2 text-sm font-semibold text-slate ring-1 ring-slate/25 hover:bg-white">
                  Keep
                </button>
              </span>
            ) : (
              <button type="button" onClick={() => setConfirmDelete(true)} className={`${smallBtn} text-[#b42318] hover:bg-[#fdecec]`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Delete
              </button>
            ))}
        </div>
      </div>
    </form>
  );
}

/** Sets a value at "contacts.1.value" (copying along the way) */
function setPath(obj: V, path: string, value: unknown): V {
  const [head, ...rest] = path.split(".");
  if (!rest.length) return { ...obj, [head]: value };
  const child = obj[head];
  if (Array.isArray(child)) {
    const i = Number(rest[0]);
    const copy = [...child];
    copy[i] = rest.length === 1 ? value : setPath((copy[i] ?? {}) as V, rest.slice(1).join("."), value);
    return { ...obj, [head]: copy };
  }
  return { ...obj, [head]: setPath((child ?? {}) as V, rest.join("."), value) };
}

type Ctx = { errors: Errors; change: (path: string, v: unknown) => void; refs: Refs; setUploads: React.Dispatch<React.SetStateAction<number>> };

function Label({ f, htmlFor, children }: { f: Field; htmlFor?: string; children?: React.ReactNode }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3">
      <label htmlFor={htmlFor} className={fieldLabel}>
        {f.label}
        {f.required && <span className="ml-1 text-[#b42318]" aria-hidden="true">*</span>}
      </label>
      {children}
    </div>
  );
}

function Counter({ value, max }: { value: string; max?: number }) {
  if (!max) return null;
  return <span className={`text-xs ${value.length > max ? "font-bold text-[#b42318]" : "text-slate"}`}>{value.length}/{max}</span>;
}

function FieldView({ f, path, value, ctx }: { f: Field; path: string; value: unknown; ctx: Ctx }) {
  const id = `f-${path.replace(/\./g, "-")}`;
  const err = ctx.errors[path];
  const invalid = err ? { "aria-invalid": true as const, "aria-describedby": `${id}-err` } : {};
  const help = f.help && <span className={hint}>{f.help}</span>;
  const error = err && (
    <span id={`${id}-err`} className={errorText}>
      {err}
    </span>
  );

  switch (f.type) {
    case "string":
    case "url":
    case "email":
    case "slug": {
      const v = s(value);
      return (
        <div className="grid gap-1.5">
          <Label f={f} htmlFor={id}>
            {"max" in f && <Counter value={v} max={f.max} />}
          </Label>
          <input
            id={id}
            type={f.type === "email" ? "email" : f.type === "url" ? "url" : "text"}
            inputMode={f.type === "url" ? "url" : undefined}
            value={v}
            placeholder={"placeholder" in f ? f.placeholder : f.type === "url" ? (f.relative ? "/contact or https://…" : "https://…") : undefined}
            onChange={(e) => ctx.change(path, f.type === "slug" ? e.target.value.toLowerCase().replace(/[^a-z0-9-]+/g, "-") : e.target.value)}
            className={input}
            {...invalid}
          />
          {help}
          {error}
        </div>
      );
    }
    case "text": {
      const v = s(value);
      return (
        <div className="grid gap-1.5">
          <Label f={f} htmlFor={id}>
            <Counter value={v} max={f.max} />
          </Label>
          <textarea id={id} rows={f.rows ?? 3} value={v} placeholder={f.placeholder} onChange={(e) => ctx.change(path, e.target.value)} className={`${input} resize-y leading-relaxed`} {...invalid} />
          {help}
          {error}
        </div>
      );
    }
    case "richtext":
      return <RichTextField f={f} id={id} value={s(value)} onChange={(v) => ctx.change(path, v)} invalid={invalid} help={help} error={error} />;
    case "number":
      return (
        <div className="grid max-w-xs gap-1.5">
          <Label f={f} htmlFor={id} />
          <input
            id={id}
            type="number"
            inputMode="decimal"
            step={f.step ?? "any"}
            min={f.min}
            max={f.maxValue}
            value={value === null || value === undefined ? "" : String(value)}
            onChange={(e) => ctx.change(path, e.target.value === "" ? "" : Number(e.target.value))}
            className={input}
            {...invalid}
          />
          {help}
          {error}
        </div>
      );
    case "boolean": {
      const on = value === true;
      return (
        <div className="grid gap-1">
          <button
            type="button"
            role="switch"
            aria-checked={on}
            id={id}
            onClick={() => ctx.change(path, !on)}
            className="flex w-fit items-center gap-3 rounded-xl py-1 text-left"
          >
            <span className={`relative h-6 w-11 shrink-0 rounded-full transition ${on ? "bg-teal" : "bg-slate/30"}`}>
              <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-[1.375rem]" : "left-0.5"}`} />
            </span>
            <span className={fieldLabel}>{f.label}</span>
          </button>
          {f.mustBeTrue && !on && <span className="text-xs font-semibold text-[#9a5b00]">{f.mustBeTrue}</span>}
          {help}
          {error}
        </div>
      );
    }
    case "date":
      return (
        <div className="grid max-w-xs gap-1.5">
          <Label f={f} htmlFor={id} />
          <div className="flex items-center gap-2">
            <input id={id} type="date" value={s(value)} onChange={(e) => ctx.change(path, e.target.value)} className={input} {...invalid} />
            {s(value) && !f.required && (
              <button type="button" onClick={() => ctx.change(path, "")} className={iconBtn} aria-label={`Clear ${f.label}`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {help}
          {error}
        </div>
      );
    case "datetime":
      return (
        <div className="grid max-w-sm gap-1.5">
          <Label f={f} htmlFor={id} />
          <div className="flex items-center gap-2">
            <input
              id={id}
              type="datetime-local"
              value={isoToLocal(s(value))}
              onChange={(e) => ctx.change(path, e.target.value ? new Date(e.target.value).toISOString() : "")}
              className={input}
              {...invalid}
            />
            {s(value) && (
              <button type="button" onClick={() => ctx.change(path, "")} className={iconBtn} aria-label={`Clear ${f.label}`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            )}
          </div>
          {help ?? <span className={hint}>In your computer&apos;s time zone.</span>}
          {error}
        </div>
      );
    case "select":
      if (f.radio)
        return (
          <fieldset className="grid gap-2">
            <legend className={`${fieldLabel} mb-1.5`}>
              {f.label}
              {f.required && <span className="ml-1 text-[#b42318]" aria-hidden="true">*</span>}
            </legend>
            <div className="flex flex-wrap gap-2">
              {f.options.map((o) => (
                <label
                  key={o.value}
                  className="cursor-pointer rounded-full bg-white px-4 py-2 text-sm font-semibold text-deep ring-1 ring-slate/25 has-[:checked]:bg-teal/10 has-[:checked]:ring-2 has-[:checked]:ring-teal"
                >
                  <input type="radio" name={id} value={o.value} checked={s(value) === o.value} onChange={() => ctx.change(path, o.value)} className="sr-only" />
                  {o.label}
                </label>
              ))}
            </div>
            {help}
            {error}
          </fieldset>
        );
      return (
        <div className="grid max-w-md gap-1.5">
          <Label f={f} htmlFor={id} />
          <select id={id} value={s(value)} onChange={(e) => ctx.change(path, e.target.value)} className={input} {...invalid}>
            <option value="">{f.required ? "Choose…" : "None"}</option>
            {f.options.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {help}
          {error}
        </div>
      );
    case "reference": {
      const opts = ctx.refs[f.to] ?? [];
      return (
        <div className="grid max-w-md gap-1.5">
          <Label f={f} htmlFor={id} />
          <select id={id} value={s(value)} onChange={(e) => ctx.change(path, e.target.value)} className={input} {...invalid}>
            <option value="">None</option>
            {opts.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
          {!opts.length && <span className={hint}>Add one first in its own section of the panel.</span>}
          {error}
        </div>
      );
    }
    case "image":
      return <ImageField f={f} id={id} value={(value as ImageValue | null) ?? null} onChange={(v) => ctx.change(path, v)} ctx={ctx} help={help} error={error} />;
    case "images":
      return <ImagesField f={f} id={id} value={(value as ImageValue[]) ?? []} onChange={(v) => ctx.change(path, v)} ctx={ctx} help={help} error={error} />;
    case "file":
      return <FileField f={f} id={id} value={(value as FileValue | null) ?? null} onChange={(v) => ctx.change(path, v)} ctx={ctx} help={help} error={error} />;
    case "strings":
      return <StringsField f={f} id={id} path={path} value={(value as string[]) ?? []} ctx={ctx} help={help} error={error} />;
    case "objects":
      return <ObjectsField f={f} path={path} value={(value as V[]) ?? []} ctx={ctx} help={help} error={error} />;
    case "object": {
      const v = (value as V) ?? {};
      const allBooleans = f.fields.every((x) => x.type === "boolean");
      const nested = f.fields.every((x) => x.type === "object");
      return (
        <fieldset className="grid gap-3">
          <legend className={`${fieldLabel} mb-1`}>{f.label}</legend>
          {help}
          {nested ? (
            <div className="grid gap-2">
              {f.fields.map((x) => (
                <details key={x.name} className="group rounded-xl ring-1 ring-deep/10 open:bg-mist/50">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3 [&::-webkit-details-marker]:hidden">
                    <span className="font-semibold text-deep">{x.label}</span>
                    <span className="flex items-center gap-2 text-xs font-semibold text-slate">
                      {(v[x.name] as V)?.show === false ? "Off" : "On"}
                      {s((v[x.name] as V)?.price) && ` · ${s((v[x.name] as V)?.price)}`}
                      <ChevronDown className="h-4 w-4 transition group-open:rotate-180" aria-hidden="true" />
                    </span>
                  </summary>
                  <div className="px-4 pb-4">
                    <FieldView f={{ ...x, label: "" } as Field} path={`${path}.${x.name}`} value={v[x.name]} ctx={ctx} />
                  </div>
                </details>
              ))}
            </div>
          ) : (
            <div className={allBooleans || ("columns" in f && f.columns) ? "grid gap-x-6 gap-y-3 sm:grid-cols-2" : "grid gap-4"}>
              {f.fields.map((x) => (
                <FieldView key={x.name} f={x} path={`${path}.${x.name}`} value={v[x.name]} ctx={ctx} />
              ))}
            </div>
          )}
          {error}
        </fieldset>
      );
    }
  }
}

function isoToLocal(iso: string) {
  if (!iso) return "";
  const d = new Date(iso);
  if (isNaN(+d)) return "";
  const p = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

type Extras = { help?: React.ReactNode; error?: React.ReactNode };

const TOOLS = [
  { label: "Heading", Icon: Heading2 },
  { label: "Bold", Icon: Bold },
  { label: "Italic", Icon: Italic },
  { label: "Bullet list", Icon: List },
  { label: "Numbered list", Icon: ListOrdered },
  { label: "Link", Icon: Link2 },
] as const;

function RichTextField({
  f,
  id,
  value,
  onChange,
  invalid,
  help,
  error,
}: { f: Field; id: string; value: string; onChange: (v: string) => void; invalid: object } & Extras) {
  const ref = useRef<HTMLTextAreaElement>(null);
  const [preview, setPreview] = useState(false);
  const wrap = (before: string, after = before, placeholder = "text") => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = value.slice(a, b) || placeholder;
    const next = value.slice(0, a) + before + sel + after + value.slice(b);
    onChange(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + before.length, a + before.length + sel.length);
    });
  };
  const prefix = (p: string) => {
    const el = ref.current;
    if (!el) return;
    const a = value.lastIndexOf("\n", el.selectionStart - 1) + 1;
    const lineEnd = value.indexOf("\n", el.selectionEnd);
    const b = lineEnd === -1 ? value.length : lineEnd;
    const lines = value.slice(a, b).split("\n").map((l, i) => (p === "1. " ? `${i + 1}. ` : p) + l.replace(/^(#{2,3}\s|[-*]\s|\d+[.)]\s)/, ""));
    onChange(value.slice(0, a) + lines.join("\n") + value.slice(b));
    requestAnimationFrame(() => el.focus());
  };
  const apply = (tool: (typeof TOOLS)[number]["label"]) => {
    if (tool === "Heading") prefix("## ");
    else if (tool === "Bold") wrap("**");
    else if (tool === "Italic") wrap("_");
    else if (tool === "Bullet list") prefix("- ");
    else if (tool === "Numbered list") prefix("1. ");
    else wrap("[", "](https://)", "link text");
  };
  return (
    <div className="grid gap-1.5">
      <Label f={f} htmlFor={id}>
        {"max" in f && <Counter value={value} max={f.max} />}
      </Label>
      <div className="overflow-hidden rounded-xl border border-slate/25 bg-white focus-within:border-teal focus-within:ring-3 focus-within:ring-teal/20">
        <div className="flex flex-wrap items-center gap-0.5 border-b border-slate/15 bg-mist/60 px-1.5 py-1">
          {TOOLS.map(({ label, Icon }) => (
            <button key={label} type="button" onClick={() => apply(label)} disabled={preview} title={label} aria-label={label} className={iconBtn}>
              <Icon className="h-4 w-4" aria-hidden="true" />
            </button>
          ))}
          <button type="button" onClick={() => setPreview((p) => !p)} className="ml-auto rounded-full px-3 py-1 text-xs font-semibold text-teal hover:bg-white">
            {preview ? "Edit" : "Preview"}
          </button>
        </div>
        {preview ? (
          <div className="prose-panel min-h-40 space-y-3 px-4 py-3 text-[0.95rem] leading-relaxed text-ink [&_a]:font-semibold [&_a]:text-teal [&_a]:underline [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-deep [&_h3]:font-bold [&_h3]:text-deep [&_li]:ml-5 [&_ol]:list-decimal [&_ul]:list-disc">
            {value ? <Markdown text={value} /> : <p className="text-slate">Nothing written yet.</p>}
          </div>
        ) : (
          <textarea ref={ref} id={id} rows={10} value={value} onChange={(e) => onChange(e.target.value)} className="block w-full resize-y px-4 py-3 text-[0.95rem] leading-relaxed outline-none" {...invalid} />
        )}
      </div>
      <span className={hint}>Leave an empty line between paragraphs. Use the buttons for headings, bold, lists and links.</span>
      {help}
      {error}
    </div>
  );
}

function useUpload(ctx: Ctx) {
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState("");
  const run = async <T,>(fn: () => Promise<T>): Promise<T | null> => {
    setBusy(true);
    setProblem("");
    ctx.setUploads((n) => n + 1);
    try {
      return await fn();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The upload didn't work. Please try again.");
      return null;
    } finally {
      setBusy(false);
      ctx.setUploads((n) => n - 1);
    }
  };
  return { busy, problem, run };
}

function ImageField({ f, id, value, onChange, ctx, help, error }: { f: Field; id: string; value: ImageValue | null; onChange: (v: ImageValue | null) => void; ctx: Ctx } & Extras) {
  const { busy, problem, run } = useUpload(ctx);
  const wide = f.type === "image" && f.wide;
  const pick = async (file?: File) => {
    if (!file) return;
    const img = await run(() => uploadImage(file, value?.alt));
    if (img) onChange(img);
  };
  return (
    <div className="grid gap-2">
      <Label f={f} htmlFor={id} />
      {value ? (
        <div className={`grid gap-3 ${wide ? "" : "sm:grid-cols-[10rem_minmax(0,1fr)]"}`}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={value.url} alt={value.alt ?? ""} className={`rounded-xl bg-mist object-cover ring-1 ring-deep/8 ${wide ? "aspect-[16/7] w-full" : "aspect-square w-40"}`} />
          <div className="grid content-start gap-2">
            <label className="grid gap-1 text-xs font-semibold text-deep">
              Describe the photo (for people using screen readers)
              <input value={value.alt ?? ""} onChange={(e) => onChange({ ...value, alt: e.target.value })} className={input} maxLength={200} />
            </label>
            <div className="flex flex-wrap gap-2">
              <label className={`${smallBtn} cursor-pointer text-deep ring-1 ring-slate/25 hover:bg-mist`}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
                {busy ? "Uploading…" : "Replace"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
              </label>
              <button type="button" onClick={() => onChange(null)} className={`${smallBtn} text-[#b42318] hover:bg-[#fdecec]`}>
                <X className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            </div>
          </div>
        </div>
      ) : (
        <label
          htmlFor={id}
          className={`flex cursor-pointer flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-slate/30 bg-mist/40 px-4 text-center transition hover:border-teal hover:bg-teal/5 ${wide ? "py-10" : "w-full max-w-sm py-8"}`}
        >
          {busy ? <Loader2 className="h-6 w-6 animate-spin text-teal" aria-hidden="true" /> : <ImagePlus className="h-6 w-6 text-teal" aria-hidden="true" />}
          <span className="text-sm font-semibold text-deep">{busy ? "Uploading…" : "Upload a photo"}</span>
          <span className="text-xs text-slate">JPG, PNG or WebP, up to 8 MB</span>
          <input id={id} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
      {problem && <span className={errorText}>{problem}</span>}
      {help}
      {error}
    </div>
  );
}

function ImagesField({ f, id, value, onChange, ctx, help, error }: { f: Field; id: string; value: ImageValue[]; onChange: (v: ImageValue[]) => void; ctx: Ctx } & Extras) {
  const { busy, problem, run } = useUpload(ctx);
  const latest = useRef(value);
  useEffect(() => {
    latest.current = value;
  }, [value]);
  const add = async (files: FileList | null) => {
    for (const file of Array.from(files ?? [])) {
      const img = await run(() => uploadImage(file));
      if (img) onChange([...latest.current, img]);
    }
  };
  const move = (i: number, d: number) => {
    const copy = [...value];
    [copy[i], copy[i + d]] = [copy[i + d], copy[i]];
    onChange(copy);
  };
  return (
    <div className="grid gap-2">
      <Label f={f} htmlFor={id} />
      {value.length > 0 && (
        <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {value.map((img, i) => (
            <li key={img.key} className="grid gap-2 rounded-xl p-2 ring-1 ring-deep/8">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={img.url} alt={img.alt ?? ""} className="aspect-[4/3] w-full rounded-lg bg-mist object-cover" />
              <input aria-label="Describe the photo" placeholder="Describe the photo" value={img.alt ?? ""} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, alt: e.target.value } : x)))} className={`${input} py-2 text-sm`} maxLength={200} />
              <div className="flex items-center">
                <button type="button" disabled={i === 0} onClick={() => move(i, -1)} className={iconBtn} aria-label="Move earlier">
                  <ArrowUp className="h-4 w-4 -rotate-90" aria-hidden="true" />
                </button>
                <button type="button" disabled={i === value.length - 1} onClick={() => move(i, 1)} className={iconBtn} aria-label="Move later">
                  <ArrowDown className="h-4 w-4 -rotate-90" aria-hidden="true" />
                </button>
                <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className={`${iconBtn} ml-auto hover:!text-[#b42318]`} aria-label="Remove photo">
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <label htmlFor={id} className={`${smallBtn} w-fit cursor-pointer text-deep ring-1 ring-slate/25 hover:bg-mist`}>
        {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <ImagePlus className="h-4 w-4" aria-hidden="true" />}
        {busy ? "Uploading…" : "Add photos"}
        <input id={id} type="file" multiple accept="image/jpeg,image/png,image/webp" className="sr-only" disabled={busy} onChange={(e) => add(e.target.files)} />
      </label>
      {problem && <span className={errorText}>{problem}</span>}
      {help}
      {error}
    </div>
  );
}

function FileField({ f, id, value, onChange, ctx, help, error }: { f: Field; id: string; value: FileValue | null; onChange: (v: FileValue | null) => void; ctx: Ctx } & Extras) {
  const { busy, problem, run } = useUpload(ctx);
  const pick = async (file?: File) => {
    if (!file) return;
    const doc = await run(() => uploadDocument(file));
    if (doc) onChange(doc);
  };
  const accept = ".pdf,.doc,.docx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  return (
    <div className="grid gap-2">
      <Label f={f} htmlFor={id} />
      {value ? (
        <div className="flex flex-wrap items-center gap-3 rounded-xl bg-mist/60 p-3 ring-1 ring-deep/8">
          <FileText className="h-8 w-8 shrink-0 text-teal" aria-hidden="true" />
          <span className="min-w-0 flex-1">
            <a href={value.url} target="_blank" rel="noopener noreferrer" className="block truncate font-semibold text-deep hover:text-teal">
              {value.name}
            </a>
            <span className="text-xs text-slate">{sizeText(value.size)}</span>
          </span>
          <label className={`${smallBtn} cursor-pointer text-deep ring-1 ring-slate/25 hover:bg-white`}>
            {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Paperclip className="h-4 w-4" aria-hidden="true" />}
            {busy ? "Uploading…" : "Replace"}
            <input type="file" accept={accept} className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
          </label>
          <button type="button" onClick={() => onChange(null)} className={`${smallBtn} text-[#b42318] hover:bg-[#fdecec]`}>
            <X className="h-4 w-4" aria-hidden="true" />
            Remove
          </button>
        </div>
      ) : (
        <label htmlFor={id} className={`${smallBtn} w-fit cursor-pointer text-deep ring-1 ring-slate/25 hover:bg-mist`}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : <Paperclip className="h-4 w-4" aria-hidden="true" />}
          {busy ? "Uploading…" : "Attach a file"}
          <input id={id} type="file" accept={accept} className="sr-only" disabled={busy} onChange={(e) => pick(e.target.files?.[0])} />
        </label>
      )}
      <span className={hint}>PDF or Word, up to 10 MB.</span>
      {problem && <span className={errorText}>{problem}</span>}
      {help}
      {error}
    </div>
  );
}

function StringsField({ f, id, path, value, ctx, help, error }: { f: Field; id: string; path: string; value: string[]; ctx: Ctx } & Extras) {
  const list = value.length ? value : [];
  const max = f.type === "strings" ? f.maxItems : undefined;
  const set = (v: string[]) => ctx.change(path, v);
  const refs = useRef<(HTMLInputElement | null)[]>([]);
  const add = () => {
    set([...list, ""]);
    requestAnimationFrame(() => refs.current[list.length]?.focus());
  };
  return (
    <fieldset className="grid gap-2">
      <legend className={`${fieldLabel} mb-1`}>{f.label}</legend>
      {list.map((item, i) => {
        const err = ctx.errors[`${path}.${i}`];
        return (
          <div key={i} className="grid gap-1">
            <div className="flex items-center gap-1">
              <input
                ref={(el) => {
                  refs.current[i] = el;
                }}
                id={i === 0 ? id : undefined}
                aria-label={`${f.label}, line ${i + 1}`}
                value={item}
                placeholder={f.type === "strings" ? f.placeholder : undefined}
                onChange={(e) => set(list.map((x, j) => (j === i ? e.target.value : x)))}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    if (i === list.length - 1 && (!max || list.length < max)) add();
                    else refs.current[i + 1]?.focus();
                  }
                }}
                aria-invalid={err ? true : undefined}
                className={`${input} py-2.5`}
              />
              <button type="button" disabled={i === 0} onClick={() => set(swap(list, i, i - 1))} className={iconBtn} aria-label="Move up">
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" disabled={i === list.length - 1} onClick={() => set(swap(list, i, i + 1))} className={iconBtn} aria-label="Move down">
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => set(list.filter((_, j) => j !== i))} className={`${iconBtn} hover:!text-[#b42318]`} aria-label={`Remove line ${i + 1}`}>
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {err && <span className={errorText}>{err}</span>}
          </div>
        );
      })}
      {(!max || list.length < max) && (
        <button type="button" onClick={add} className={`${smallBtn} w-fit text-teal ring-1 ring-teal/30 hover:bg-teal/5`}>
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add a line
        </button>
      )}
      {help}
      {error}
    </fieldset>
  );
}

const swap = <T,>(list: T[], a: number, b: number) => {
  const copy = [...list];
  [copy[a], copy[b]] = [copy[b], copy[a]];
  return copy;
};

function ObjectsField({ f, path, value, ctx, help, error }: { f: Field & { type: "objects" }; path: string; value: V[]; ctx: Ctx } & Extras) {
  const [open, setOpen] = useState<number | null>(null);
  const set = (v: V[]) => ctx.change(path, v);
  const summary = (item: V) => f.summary.map((k) => s(item[k])).filter(Boolean).join(" · ") || `New ${f.itemLabel}`;
  const hasError = (i: number) => Object.keys(ctx.errors).some((k) => k.startsWith(`${path}.${i}.`));
  return (
    <fieldset className="grid gap-2">
      <legend className={`${fieldLabel} mb-1`}>{f.label}</legend>
      {help}
      {value.map((item, i) => {
        const isOpen = open === i || hasError(i);
        return (
          <div key={i} className={`rounded-xl ring-1 ${hasError(i) ? "ring-[#b42318]/40" : "ring-deep/10"} ${isOpen ? "bg-mist/50" : "bg-white"}`}>
            <div className="flex items-center gap-1 px-2 py-1.5">
              <button type="button" onClick={() => setOpen(isOpen ? null : i)} aria-expanded={isOpen} className="flex min-w-0 flex-1 items-center gap-2 rounded-lg px-2 py-1.5 text-left">
                <ChevronDown className={`h-4 w-4 shrink-0 text-slate transition ${isOpen ? "rotate-180" : ""}`} aria-hidden="true" />
                <span className="truncate text-sm font-semibold text-deep">{summary(item)}</span>
                {item.show === false && <span className="shrink-0 text-xs font-semibold text-slate">hidden</span>}
              </button>
              <button type="button" disabled={i === 0} onClick={() => set(swap(value, i, i - 1))} className={iconBtn} aria-label="Move up">
                <ArrowUp className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" disabled={i === value.length - 1} onClick={() => set(swap(value, i, i + 1))} className={iconBtn} aria-label="Move down">
                <ArrowDown className="h-4 w-4" aria-hidden="true" />
              </button>
              <button type="button" onClick={() => set(value.filter((_, j) => j !== i))} className={`${iconBtn} hover:!text-[#b42318]`} aria-label={`Remove ${f.itemLabel}`}>
                <Trash2 className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            {isOpen && (
              <div className="grid gap-4 border-t border-deep/8 px-4 pt-3 pb-4">
                {f.fields.map((x) => (
                  <FieldView key={x.name} f={x} path={`${path}.${i}.${x.name}`} value={item[x.name]} ctx={ctx} />
                ))}
              </div>
            )}
          </div>
        );
      })}
      {(!f.maxItems || value.length < f.maxItems) && (
        <button
          type="button"
          onClick={() => {
            set([...value, Object.fromEntries(f.fields.map((x) => [x.name, emptyValue(x)]))]);
            setOpen(value.length);
          }}
          className={`${smallBtn} w-fit text-teal ring-1 ring-teal/30 hover:bg-teal/5`}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          Add {f.itemLabel}
        </button>
      )}
      {error}
    </fieldset>
  );
}
