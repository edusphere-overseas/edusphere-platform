import "server-only";
import { randomUUID } from "node:crypto";
import { GetObjectCommand, HeadObjectCommand, PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { bucket, client, deleteObject, signedUploadUrl, storageConfigured } from "@/lib/portal/storage";

/**
 * Website files (photos, job descriptions) and CVs, in the same private bucket as student documents:
 *  - media/<id>/<name>: website files, served to everyone by /media/<id>/<name> (never anything outside media/)
 *  - careers/<id>/<name>: CVs from the Careers page, only through signed links for admins
 */

export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;
export const DOCUMENT_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/msword",
] as const;
export const MAX_IMAGE_BYTES = 8 * 1024 * 1024;
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024;

export type MediaKind = "image" | "document";

const EXT: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/msword": "doc",
};

export { storageConfigured, deleteObject };

/** "Job description – Counsellor.PDF" -> "Job-description-Counsellor.pdf" */
export function cleanName(name: string, mime: string) {
  const base = String(name)
    .normalize("NFKD")
    .replace(/\.[^.]*$/, "")
    .replace(/[^A-Za-z0-9._-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^[-.]+|[-.]+$/g, "")
    .slice(0, 80);
  return `${base || "file"}.${EXT[mime] ?? "bin"}`;
}

export function allowed(kind: MediaKind, mime: string, size: number): string | null {
  const types: readonly string[] = kind === "image" ? IMAGE_TYPES : DOCUMENT_TYPES;
  if (!types.includes(mime)) return kind === "image" ? "Choose a JPG, PNG or WebP photo." : "Choose a PDF or Word document.";
  const max = kind === "image" ? MAX_IMAGE_BYTES : MAX_DOCUMENT_BYTES;
  if (!(size > 0) || size > max) return `The file must be under ${Math.round(max / 1024 / 1024)} MB.`;
  return null;
}

/** /media/<id>/<name> for media/<id>/<name> */
export const mediaUrl = (key: string) => "/" + key;
export const isMediaKey = (key: string) => /^media\/[0-9a-f-]{36}\/[A-Za-z0-9._-]{1,100}$/.test(key);

/** A signed link the browser uses to upload one website file (10 minutes) */
export async function startMediaUpload(kind: MediaKind, name: string, mime: string, size: number) {
  const problem = allowed(kind, mime, size);
  if (problem) return { error: problem } as const;
  const key = `media/${randomUUID()}/${cleanName(name, mime)}`;
  return { key, uploadUrl: await signedUploadUrl(key, mime, size) } as const;
}

/** Checks a file's first bytes: is it really the type it says? */
export function looksLike(mime: string, b: Uint8Array) {
  switch (mime) {
    case "application/pdf":
      return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; // %PDF
    case "image/png":
      return b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    case "image/jpeg":
      return b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    case "image/webp":
      return b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    case "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      return b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04; // zip
    case "application/msword":
      return b[0] === 0xd0 && b[1] === 0xcf && b[2] === 0x11 && b[3] === 0xe0;
    default:
      return false;
  }
}

/** After the browser's upload: the file must be there, the size and type that were signed, and really that type */
export async function finishMediaUpload(key: string, mime: string, size: number): Promise<{ ok: true } | { ok: false; reason: string }> {
  if (!isMediaKey(key)) return { ok: false, reason: "Something went wrong. Please try again." };
  try {
    const head = await client().send(new HeadObjectCommand({ Bucket: bucket(), Key: key }));
    if (head.ContentLength !== size) return { ok: false, reason: "The file size didn't match. Please try again." };
    const part = await client().send(new GetObjectCommand({ Bucket: bucket(), Key: key, Range: "bytes=0-15" }));
    const bytes = new Uint8Array(await part.Body!.transformToByteArray());
    if (!looksLike(mime, bytes)) {
      await deleteObject(key).catch(() => {});
      return { ok: false, reason: "That file isn't what its name says. Please choose another." };
    }
    return { ok: true };
  } catch (error) {
    const name = (error as { name?: string })?.name;
    if (name === "NotFound" || name === "NoSuchKey") return { ok: false, reason: "The upload didn't arrive. Please try again." };
    throw error;
  }
}

/** Uploads from the server (CVs, files copied from the old content area) */
export async function putObject(key: string, body: Uint8Array, mime: string) {
  await client().send(new PutObjectCommand({ Bucket: bucket(), Key: key, Body: body, ContentType: mime, ContentLength: body.byteLength }));
}

export async function getObject(key: string) {
  return client().send(new GetObjectCommand({ Bucket: bucket(), Key: key }));
}

/** A 5-minute link to download a CV */
export async function signedDownload(key: string, fileName: string, mime: string) {
  return getSignedUrl(
    client(),
    new GetObjectCommand({ Bucket: bucket(), Key: key, ResponseContentDisposition: `attachment; filename="${fileName.replace(/"/g, "")}"`, ResponseContentType: mime }),
    { expiresIn: 300 },
  );
}

export const newMediaKey = (name: string, mime: string) => `media/${randomUUID()}/${cleanName(name, mime)}`;
export const newCvKey = (name: string, mime: string) => `careers/${randomUUID()}/${cleanName(name, mime)}`;
