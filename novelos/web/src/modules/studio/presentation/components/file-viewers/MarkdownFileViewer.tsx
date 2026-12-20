import { useMemo, useState, type ElementType, type ReactNode } from "react";
import { BookOpenText, Code2 } from "lucide-react";
import { TextFileViewer } from "@/modules/studio/presentation/components/file-viewers/TextFileViewer";
import { useUiLanguage } from "@/shared/i18n/ui-language";

type MarkdownBlock =
  | { kind: "heading"; level: number; text: string }
  | { kind: "paragraph"; text: string }
  | { kind: "quote"; lines: string[] }
  | { kind: "code"; language: string; code: string }
  | { kind: "list"; ordered: boolean; items: string[] }
  | { kind: "table"; head: string[]; rows: string[][] }
  | { kind: "rule" };

function safeHref(href: string) {
  const value = href.trim();
  return /^(https?:\/\/|mailto:|#|\/)/i.test(value) ? value : null;
}

function renderInline(text: string, keyPrefix: string): ReactNode[] {
  const tokenPattern = /(`[^`]+`|\*\*[^*]+\*\*|__[^_]+__|~~[^~]+~~|\*[^*]+\*|_([^_]+)_|\[[^\]]+\]\([^)]+\))/g;
  const nodes: ReactNode[] = [];
  let cursor = 0;
  let index = 0;

  for (const match of text.matchAll(tokenPattern)) {
    const start = match.index ?? 0;
    if (start > cursor) nodes.push(text.slice(cursor, start));
    const token = match[0];
    const key = `${keyPrefix}-${index++}`;

    if (token.startsWith("`")) nodes.push(<code key={key} className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[0.9em] text-indigo-200">{token.slice(1, -1)}</code>);
    else if (token.startsWith("**") || token.startsWith("__")) nodes.push(<strong key={key} className="font-semibold text-slate-100">{token.slice(2, -2)}</strong>);
    else if (token.startsWith("~~")) nodes.push(<del key={key} className="text-slate-500">{token.slice(2, -2)}</del>);
    else if (token.startsWith("[")) {
      const link = token.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const href = link ? safeHref(link[2]) : null;
      nodes.push(href ? <a key={key} href={href} target={href.startsWith("http") ? "_blank" : undefined} rel={href.startsWith("http") ? "noreferrer" : undefined} className="text-indigo-300 underline decoration-indigo-400/40 underline-offset-2 hover:text-indigo-200">{link?.[1]}</a> : token);
    } else nodes.push(<em key={key} className="italic text-slate-200">{token.slice(1, -1)}</em>);
    cursor = start + token.length;
  }
  if (cursor < text.length) nodes.push(text.slice(cursor));
  return nodes;
}

function splitTableRow(line: string) {
  return line.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
}

function isTableDivider(line: string) {
  const cells = splitTableRow(line);
  return cells.length > 0 && cells.every((cell) => /^:?-{3,}:?$/.test(cell));
}

function startsBlock(line: string, nextLine = "") {
  return !line.trim()
    || /^```/.test(line.trim())
    || /^#{1,6}\s+/.test(line)
    || /^\s*>/.test(line)
    || /^\s*[-*+]\s+/.test(line)
    || /^\s*\d+[.)]\s+/.test(line)
    || /^\s*(---+|___+|\*\*\*+)\s*$/.test(line)
    || (line.includes("|") && isTableDivider(nextLine));
}

function parseMarkdown(content: string): MarkdownBlock[] {
  const lines = content.replace(/\r\n?/g, "\n").split("\n");
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim()) { i += 1; continue; }

    const fence = line.trim().match(/^```([^\s`]*)/);
    if (fence) {
      const code: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith("```")) code.push(lines[i++]);
      if (i < lines.length) i += 1;
      blocks.push({ kind: "code", language: fence[1] || "text", code: code.join("\n") });
      continue;
    }

    const heading = line.match(/^(#{1,6})\s+(.+)$/);
    if (heading) {
      blocks.push({ kind: "heading", level: heading[1].length, text: heading[2].trim() });
      i += 1;
      continue;
    }

    if (/^\s*(---+|___+|\*\*\*+)\s*$/.test(line)) {
      blocks.push({ kind: "rule" });
      i += 1;
      continue;
    }

    if (line.includes("|") && i + 1 < lines.length && isTableDivider(lines[i + 1])) {
      const head = splitTableRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) rows.push(splitTableRow(lines[i++]));
      blocks.push({ kind: "table", head, rows });
      continue;
    }

    if (/^\s*>/.test(line)) {
      const quote: string[] = [];
      while (i < lines.length && /^\s*>/.test(lines[i])) quote.push(lines[i++].replace(/^\s*>\s?/, ""));
      blocks.push({ kind: "quote", lines: quote });
      continue;
    }

    const unordered = line.match(/^\s*[-*+]\s+(.+)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.+)$/);
    if (unordered || ordered) {
      const isOrdered = Boolean(ordered);
      const items: string[] = [];
      const pattern = isOrdered ? /^\s*\d+[.)]\s+(.+)$/ : /^\s*[-*+]\s+(.+)$/;
      while (i < lines.length) {
        const item = lines[i].match(pattern);
        if (!item) break;
        items.push(item[1].trim());
        i += 1;
      }
      blocks.push({ kind: "list", ordered: isOrdered, items });
      continue;
    }

    const paragraph = [line.trim()];
    i += 1;
    while (i < lines.length && !startsBlock(lines[i], lines[i + 1] ?? "")) paragraph.push(lines[i++].trim());
    blocks.push({ kind: "paragraph", text: paragraph.join(" ") });
  }
  return blocks;
}

function Heading({ level, children }: { level: number; children: ReactNode }) {
  const classes = ["", "text-3xl", "text-2xl", "text-xl", "text-lg", "text-base", "text-sm"];
  const Tag = `h${Math.min(6, Math.max(1, level))}` as ElementType;
  return <Tag className={`${classes[level]} mb-3 mt-7 font-semibold tracking-tight text-slate-100 first:mt-0`}>{children}</Tag>;
}

export function MarkdownFileViewer({ content, previewOnly = false }: { content: string; previewOnly?: boolean }) {
  const { t } = useUiLanguage();
  const [mode, setMode] = useState<"read" | "source">("read");
  const blocks = useMemo(() => parseMarkdown(content), [content]);
  const activeMode = previewOnly ? "read" : mode;

  return (
    <div className="overflow-hidden rounded-lg border border-slate-800 bg-slate-950/55">
      {!previewOnly ? <div className="flex items-center justify-between gap-3 border-b border-slate-800 px-3 py-2">
        <span className="text-[11px] font-medium uppercase tracking-wider text-slate-600">Markdown</span>
        <div className="flex rounded-lg border border-slate-800 bg-slate-950 p-0.5 text-xs">
          <button onClick={() => setMode("read")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 ${mode === "read" ? "bg-slate-800 text-slate-100" : "text-slate-500 hover:text-slate-300"}`}><BookOpenText className="h-3.5 w-3.5" /> {t("Đọc", "Read")}</button>
          <button onClick={() => setMode("source")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 ${mode === "source" ? "bg-slate-800 text-slate-100" : "text-slate-500 hover:text-slate-300"}`}><Code2 className="h-3.5 w-3.5" /> {t("Nguồn", "Source")}</button>
        </div>
      </div> : null}
      {activeMode === "source" ? <TextFileViewer content={content} label={t("Nguồn Markdown", "Markdown source")} /> : (
        <article className="max-h-[76vh] overflow-auto px-6 py-5 font-serif text-[15px] leading-7 text-slate-300 md:px-8">
          {blocks.map((block, index) => {
            const key = `${block.kind}-${index}`;
            if (block.kind === "heading") return <Heading key={key} level={block.level}>{renderInline(block.text, key)}</Heading>;
            if (block.kind === "paragraph") return <p key={key} className="my-4">{renderInline(block.text, key)}</p>;
            if (block.kind === "rule") return <hr key={key} className="my-7 border-slate-800" />;
            if (block.kind === "quote") return <blockquote key={key} className="my-5 border-l-2 border-indigo-400/50 bg-indigo-400/5 px-4 py-2 italic text-slate-400">{block.lines.map((row, rowIndex) => <p key={`${key}-${rowIndex}`} className="my-1">{renderInline(row, `${key}-${rowIndex}`)}</p>)}</blockquote>;
            if (block.kind === "code") return <div key={key} className="my-5 overflow-hidden rounded-lg border border-slate-800 bg-slate-950"><div className="border-b border-slate-800 px-4 py-1.5 font-sans text-[11px] uppercase tracking-wider text-slate-600">{block.language}</div><pre className="overflow-auto p-4 font-mono text-xs leading-6 text-slate-300"><code>{block.code}</code></pre></div>;
            if (block.kind === "list") {
              const List = block.ordered ? "ol" : "ul";
              return <List key={key} className={`my-4 space-y-1 pl-6 ${block.ordered ? "list-decimal" : "list-disc"}`}>{block.items.map((item, itemIndex) => <li key={`${key}-${itemIndex}`} className="pl-1">{renderInline(item, `${key}-${itemIndex}`)}</li>)}</List>;
            }
            return <div key={key} className="my-5 overflow-x-auto rounded-lg border border-slate-800"><table className="w-full min-w-[36rem] border-collapse text-left font-sans text-xs"><thead className="bg-slate-900/90 text-slate-200"><tr>{block.head.map((cell, cellIndex) => <th key={`${key}-h-${cellIndex}`} className="border-b border-r border-slate-800 px-3 py-2.5 font-semibold last:border-r-0">{renderInline(cell, `${key}-h-${cellIndex}`)}</th>)}</tr></thead><tbody>{block.rows.map((row, rowIndex) => <tr key={`${key}-r-${rowIndex}`} className="odd:bg-slate-950/30 even:bg-slate-900/20">{block.head.map((_, cellIndex) => <td key={`${key}-${rowIndex}-${cellIndex}`} className="border-b border-r border-slate-800/80 px-3 py-2 align-top last:border-r-0">{renderInline(row[cellIndex] ?? "", `${key}-${rowIndex}-${cellIndex}`)}</td>)}</tr>)}</tbody></table></div>;
          })}
          {!blocks.length && <p className="text-sm text-slate-500">{t("Tệp Markdown trống.", "The Markdown file is empty.")}</p>}
        </article>
      )}
    </div>
  );
}
