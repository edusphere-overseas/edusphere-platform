import { PortableText } from "@portabletext/react";
import type { PortableTextBlock } from "@portabletext/types";
import { Markdown } from "./Markdown";

/**
 * Formatted text from the content panel (see Markdown), or, until it's re-saved there, text from
 * the old content area (Portable Text).
 */
export function RichText({ value }: { value: string | PortableTextBlock[] | null | undefined }) {
  if (!value) return null;
  if (Array.isArray(value)) return <PortableText value={value} />;
  return <Markdown text={value} />;
}
