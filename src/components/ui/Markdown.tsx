import { Fragment, type ReactNode } from "react";

/**
 * Text with simple formatting, as written in the content panel: paragraphs, "## Heading",
 * "### Subheading", "- bullet", "1. numbered", **bold**, _italic_ and [links](https://…).
 * Rendered as plain elements (never as HTML), so it's safe in the browser and on the server.
 */
export function Markdown({ text }: { text: string }) {
  return <>{blocks(text)}</>;
}

type Block = { kind: "p" | "h2" | "h3"; text: string } | { kind: "ul" | "ol"; items: string[] };

export function parse(src: string): Block[] {
  const out: Block[] = [];
  let para: string[] = [];
  const flush = () => {
    if (para.length) out.push({ kind: "p", text: para.join(" ") });
    para = [];
  };
  for (const raw of src.replace(/\r\n?/g, "\n").split("\n")) {
    const line = raw.trim();
    if (!line) {
      flush();
      continue;
    }
    const h = line.match(/^(#{2,3})\s+(.*)$/);
    const ul = line.match(/^[-*•]\s+(.*)$/);
    const ol = line.match(/^\d+[.)]\s+(.*)$/);
    if (h) {
      flush();
      out.push({ kind: h[1].length === 2 ? "h2" : "h3", text: h[2] });
    } else if (ul || ol) {
      flush();
      const kind = ul ? "ul" : "ol";
      const last = out[out.length - 1];
      if (last && last.kind === kind) last.items.push((ul ?? ol)![1]);
      else out.push({ kind, items: [(ul ?? ol)![1]] });
    } else para.push(line);
  }
  flush();
  return out;
}

function blocks(src: string) {
  return parse(src).map((b, i) => {
    switch (b.kind) {
      case "h2":
        return <h2 key={i}>{inline(b.text)}</h2>;
      case "h3":
        return <h3 key={i}>{inline(b.text)}</h3>;
      case "ul":
        return (
          <ul key={i}>
            {b.items.map((t, j) => (
              <li key={j}>{inline(t)}</li>
            ))}
          </ul>
        );
      case "ol":
        return (
          <ol key={i}>
            {b.items.map((t, j) => (
              <li key={j}>{inline(t)}</li>
            ))}
          </ol>
        );
      default:
        return <p key={i}>{inline(b.text)}</p>;
    }
  });
}

const SAFE_LINK = /^(https?:\/\/|\/(?!\/)|mailto:|tel:)/i;

/** **bold**, _italic_ and [text](link); everything else is plain text (no HTML) */
function inline(text: string): ReactNode[] {
  const out: ReactNode[] = [];
  const re = /\*\*([^*]+)\*\*|_([^_]+)_|\[([^\]]+)\]\(([^)\s]+)\)/g;
  let last = 0;
  let m: RegExpExecArray | null;
  let k = 0;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(<Fragment key={k++}>{text.slice(last, m.index)}</Fragment>);
    if (m[1]) out.push(<strong key={k++}>{m[1]}</strong>);
    else if (m[2]) out.push(<em key={k++}>{m[2]}</em>);
    else if (SAFE_LINK.test(m[4])) {
      const external = /^https?:/i.test(m[4]);
      out.push(
        <a key={k++} href={m[4]} {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
          {m[3]}
        </a>,
      );
    } else out.push(<Fragment key={k++}>{m[3]}</Fragment>);
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push(<Fragment key={k++}>{text.slice(last)}</Fragment>);
  return out;
}
