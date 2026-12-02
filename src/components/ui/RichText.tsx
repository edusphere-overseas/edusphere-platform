import { Markdown } from "./Markdown";

/** Text in the old content area's format (before the content panel), kept readable without its library. */
export type OldBlock = { _type?: string; style?: string; listItem?: string; children?: { text?: string }[] };

/** Old-format blocks as the content panel's simple formatting: headings, bullets and paragraphs. */
export function oldBlocksToText(blocks: OldBlock[]) {
  return blocks
    .filter((b) => b && b._type === "block")
    .map((b) => {
      const text = (b.children ?? []).map((c) => (typeof c?.text === "string" ? c.text : "")).join("").replace(/\s+/g, " ").trim();
      if (!text) return "";
      if (b.listItem) return `${b.listItem === "number" ? "1." : "-"} ${text}`;
      if (b.style === "h2" || b.style === "h1") return `## ${text}`;
      if (b.style === "h3" || b.style === "h4") return `### ${text}`;
      return `${text}\n`;
    })
    .join("\n");
}

/** Formatted text from the content panel (see Markdown). Always rendered as plain elements, never as HTML. */
export function RichText({ value }: { value: string | OldBlock[] | null | undefined }) {
  if (!value) return null;
  return <Markdown text={Array.isArray(value) ? oldBlocksToText(value) : value} />;
}
