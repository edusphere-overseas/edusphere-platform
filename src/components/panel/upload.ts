"use client";

import { finishUpload, startUpload } from "@/app/eduspherepanel/_actions";
import type { FileValue, ImageValue } from "@/lib/cms/schema";

const IMAGE = ["image/jpeg", "image/png", "image/webp"];
const DOCS = ["application/pdf", "application/vnd.openxmlformats-officedocument.wordprocessingml.document", "application/msword"];

/** Browsers sometimes leave the type empty for Word files: work it out from the name */
function typeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase();
  return ext === "pdf" ? "application/pdf" : ext === "docx" ? DOCS[1] : ext === "doc" ? DOCS[2] : ext === "png" ? "image/png" : ext === "webp" ? "image/webp" : "image/jpeg";
}

async function send(kind: "image" | "document", file: File) {
  const mime = typeOf(file);
  if (!(kind === "image" ? IMAGE : DOCS).includes(mime)) throw new Error(kind === "image" ? "Choose a JPG, PNG or WebP photo." : "Choose a PDF or Word document.");
  const start = await startUpload(kind, file.name, mime, file.size);
  if ("error" in start && start.error) throw new Error(start.error);
  const { key, uploadUrl } = start as { key: string; uploadUrl: string };
  const res = await fetch(uploadUrl, { method: "PUT", body: file, headers: { "Content-Type": mime } });
  if (!res.ok) throw new Error("The upload didn't go through. Please try again.");
  const done = await finishUpload(key, mime, file.size);
  if (!done.ok) throw new Error(done.reason);
  return { key, url: "/" + key, mime };
}

export async function uploadImage(file: File, alt = ""): Promise<ImageValue> {
  let width: number | undefined;
  let height: number | undefined;
  try {
    const bmp = await createImageBitmap(file);
    width = bmp.width;
    height = bmp.height;
    bmp.close();
  } catch {
    /* dimensions are optional */
  }
  const { key, url } = await send("image", file);
  const name = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
  return { key, url, alt: alt || name, width, height };
}

export async function uploadDocument(file: File): Promise<FileValue> {
  const { key, url, mime } = await send("document", file);
  return { key, url, name: file.name.slice(0, 120), size: file.size, mime };
}

export const sizeText = (n: number) => (n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
