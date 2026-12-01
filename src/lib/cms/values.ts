/**
 * Checks and tidies a content item before it's saved: only the fields its type has, each the right
 * kind of value, within its limits. Errors are keyed by the field's path ("contacts.1.value").
 */
import { slugify, type ContentType, type Field } from "./schema";

export type Errors = Record<string, string>;

const MEDIA_KEY = /^media\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,100}$/;
const DOC_TYPES = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

const str = (v: unknown) => (typeof v === "string" ? v : v == null ? "" : String(v));

function validUrl(v: string, relative: boolean) {
  if (relative && /^\/(?!\/)[^\s]*$/.test(v)) return true;
  try {
    const u = new URL(v);
    return u.protocol === "https:" || u.protocol === "http:" || (relative && (u.protocol === "mailto:" || u.protocol === "tel:"));
  } catch {
    return false;
  }
}

function cleanField(f: Field, raw: unknown, path: string, errors: Errors, item: Record<string, unknown>): unknown {
  const fail = (msg: string) => {
    errors[path] ??= msg;
  };
  switch (f.type) {
    case "string":
    case "url":
    case "email": {
      const v = str(raw).replace(/\s+/g, " ").trim();
      if (!v) {
        if (f.required) fail("Required");
        return "";
      }
      if (f.max && v.length > f.max) fail(`At most ${f.max} characters (now ${v.length})`);
      if (f.type === "url" && !validUrl(v, !!f.relative)) fail(f.relative ? "A full link (https://…) or a page on this site (/contact)" : "A full link, starting with https://");
      if (f.type === "email" && !EMAIL.test(v)) fail("Enter a valid email address");
      if (f.type === "string" && f.pattern && !new RegExp(f.pattern.re).test(v)) fail(f.pattern.message);
      return v;
    }
    case "text":
    case "richtext": {
      const v = str(raw).replace(/\r\n?/g, "\n").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
      if (!v) {
        if (f.required) fail("Required");
        return "";
      }
      if (f.max && v.length > f.max) fail(`At most ${f.max} characters (now ${v.length})`);
      return v;
    }
    case "slug": {
      const v = slugify(str(raw)) || slugify(str(item[f.from]));
      if (!v && f.required) fail("Required");
      return v;
    }
    case "number": {
      if (raw === "" || raw == null) return f.default ?? null;
      const n = Number(raw);
      if (!Number.isFinite(n)) {
        fail("Enter a number");
        return null;
      }
      if (f.min != null && n < f.min) fail(`At least ${f.min}`);
      if (f.maxValue != null && n > f.maxValue) fail(`At most ${f.maxValue}`);
      return n;
    }
    case "boolean":
      // Not set at all (e.g. copied from the old content area): the field's default
      if (raw === undefined || raw === null) return f.default === true;
      return raw === true || raw === "true" || raw === "on";
    case "date": {
      const v = str(raw).trim();
      if (!v) {
        if (f.required) fail("Required");
        return "";
      }
      if (!/^\d{4}-\d{2}-\d{2}$/.test(v) || isNaN(Date.parse(v))) fail("Choose a date");
      return v;
    }
    case "datetime": {
      const v = str(raw).trim();
      if (!v) {
        if (f.required) fail("Required");
        return "";
      }
      const t = Date.parse(v);
      if (isNaN(t)) {
        fail("Choose a date and time");
        return "";
      }
      return new Date(t).toISOString();
    }
    case "select": {
      const v = str(raw).trim();
      if (!v) {
        if (f.required) fail("Choose one");
        return "";
      }
      if (!f.options.some((o) => o.value === v)) fail("Choose one of the options");
      return v;
    }
    case "reference": {
      const v = str(raw).trim();
      if (v && !/^[0-9a-f-]{36}$/.test(v)) fail("Choose one of the options");
      return v;
    }
    case "image": {
      const img = cleanImage(raw);
      if (!img) {
        if (f.required) fail("Add a photo");
        return null;
      }
      return img;
    }
    case "images": {
      const list = (Array.isArray(raw) ? raw : []).map(cleanImage).filter(Boolean);
      if (list.length > 30) fail("At most 30 photos");
      return list.slice(0, 30);
    }
    case "file": {
      const x = raw as Record<string, unknown> | null;
      if (!x || typeof x !== "object" || !MEDIA_KEY.test(str(x.key)) || !DOC_TYPES.includes(str(x.mime))) {
        if (f.required) fail("Attach a file");
        return null;
      }
      return { key: str(x.key), url: "/" + str(x.key), name: str(x.name).slice(0, 120) || "document", size: Number(x.size) || 0, mime: str(x.mime) };
    }
    case "strings": {
      const list = (Array.isArray(raw) ? raw : []).map((x) => str(x).replace(/\s+/g, " ").trim()).filter(Boolean);
      if (f.maxItems && list.length > f.maxItems) fail(`At most ${f.maxItems}`);
      list.forEach((v, i) => {
        if (f.max && v.length > f.max) errors[`${path}.${i}`] ??= `At most ${f.max} characters`;
        if (f.pattern && !new RegExp(f.pattern.re).test(v)) errors[`${path}.${i}`] ??= f.pattern.message;
      });
      return list;
    }
    case "objects": {
      const list = (Array.isArray(raw) ? raw : []).filter((x) => x && typeof x === "object") as Record<string, unknown>[];
      if (f.maxItems && list.length > f.maxItems) fail(`At most ${f.maxItems}`);
      return list.map((x, i) => cleanFields(f.fields, x, `${path}.${i}`, errors));
    }
    case "object":
      return cleanFields(f.fields, (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>, path, errors);
  }
}

function cleanImage(raw: unknown) {
  const x = raw as Record<string, unknown> | null;
  if (!x || typeof x !== "object" || !MEDIA_KEY.test(str(x.key))) return null;
  const out: Record<string, unknown> = { key: str(x.key), url: "/" + str(x.key), alt: str(x.alt).trim().slice(0, 200) };
  if (str(x.caption).trim()) out.caption = str(x.caption).trim().slice(0, 200);
  const w = Number(x.width);
  const h = Number(x.height);
  if (w > 0 && h > 0) Object.assign(out, { width: Math.round(w), height: Math.round(h) });
  return out;
}

function cleanFields(fields: Field[], raw: Record<string, unknown>, prefix: string, errors: Errors) {
  const out: Record<string, unknown> = {};
  for (const f of fields) {
    if (f.showIf && raw[f.showIf.field] !== f.showIf.equals && String(raw[f.showIf.field] ?? "") !== String(f.showIf.equals)) continue;
    out[f.name] = cleanField(f, raw[f.name], prefix ? `${prefix}.${f.name}` : f.name, errors, raw);
  }
  return out;
}

export function cleanItem(t: ContentType, raw: Record<string, unknown>) {
  const errors: Errors = {};
  const data = cleanFields(t.fields, raw ?? {}, "", errors);
  return { data, errors };
}

/** The text shown for an item in lists */
export function itemTitle(t: ContentType, d: Record<string, unknown>) {
  return str(d[t.title]).trim() || `Untitled ${t.label.toLowerCase()}`;
}
