export type ImportedMarkdown = {
  markdown: string;
  sourceName: string;
  warnings: string[];
};

function escapeHtml(value: string) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/\"/g, "&quot;");
}

function decodeHtml(value: string) {
  return value
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, "\"")
    .replace(/&#39;/gi, "'");
}

function inlineMarkdownToHtml(value: string) {
  let text = escapeHtml(value);
  text = text.replace(/`([^`]+)`/g, "<code>$1</code>");
  text = text.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  text = text.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return text;
}

export function markdownToRichHtml(markdown: string) {
  const lines = String(markdown ?? "").normalize("NFC").replace(/\r\n?/g, "\n").split("\n");
  const blocks: string[] = [];
  let paragraph: string[] = [];
  let list: string[] = [];

  const flushParagraph = () => {
    if (!paragraph.length) return;
    blocks.push(`<p>${inlineMarkdownToHtml(paragraph.join(" ").trim())}</p>`);
    paragraph = [];
  };
  const flushList = () => {
    if (!list.length) return;
    blocks.push(`<ul>${list.map((item) => `<li>${inlineMarkdownToHtml(item)}</li>`).join("")}</ul>`);
    list = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) {
      flushParagraph();
      flushList();
      continue;
    }
    const h1 = line.match(/^#\s+(.+)$/);
    const h2 = line.match(/^##\s+(.+)$/);
    const quote = line.match(/^>\s?(.*)$/);
    const bullet = line.match(/^[-*]\s+(.+)$/);
    if (h1) {
      flushParagraph(); flushList(); blocks.push(`<h1>${inlineMarkdownToHtml(h1[1])}</h1>`); continue;
    }
    if (h2) {
      flushParagraph(); flushList(); blocks.push(`<h2>${inlineMarkdownToHtml(h2[1])}</h2>`); continue;
    }
    if (quote) {
      flushParagraph(); flushList(); blocks.push(`<blockquote>${inlineMarkdownToHtml(quote[1])}</blockquote>`); continue;
    }
    if (bullet) {
      flushParagraph(); list.push(bullet[1]); continue;
    }
    flushList();
    paragraph.push(line.trim());
  }
  flushParagraph();
  flushList();
  return blocks.join("") || "<p><br></p>";
}

/**
 * The rich editor round-trips Markdown through HTML, which joins soft line
 * breaks, collapses blank lines and adds a trailing newline. Two texts that
 * differ only by that normalization are the same manuscript: comparing them
 * byte-for-byte made a freshly loaded chapter look "unsaved" before the
 * author typed anything.
 */
export function normalizeMarkdownForCompare(value: string) {
  return String(value ?? "")
    .normalize("NFC")
    .replace(/\r\n?/g, "\n")
    .replace(/\u00a0/g, " ")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

export function markdownEquivalent(left: string, right: string) {
  return left === right
    || normalizeMarkdownForCompare(left) === normalizeMarkdownForCompare(right);
}

function normalizeMarkdown(value: string) {
  return `${value.replace(/\u00a0/g, " ").replace(/[ \t]+\n/g, "\n").replace(/\n{3,}/g, "\n\n").trimEnd()}\n`;
}

function elementToMarkdown(node: Node): string {
  if (node.nodeType === Node.TEXT_NODE) return node.textContent ?? "";
  if (!(node instanceof HTMLElement)) return "";
  const tag = node.tagName.toLowerCase();
  const inner = Array.from(node.childNodes).map(elementToMarkdown).join("");
  if (tag === "br") return "\n";
  if (tag === "strong" || tag === "b") return `**${inner}**`;
  if (tag === "em" || tag === "i") return `*${inner}*`;
  if (tag === "code") return `\`${inner}\``;
  if (tag === "pre") return `\`\`\`\n${inner.trim()}\n\`\`\`\n\n`;
  if (tag === "h1") return `# ${inner.trim()}\n\n`;
  if (tag === "h2") return `## ${inner.trim()}\n\n`;
  if (tag === "blockquote") return `${inner.trim().split("\n").map((line) => `> ${line}`).join("\n")}\n\n`;
  if (tag === "li") return `- ${inner.trim()}\n`;
  if (tag === "ul" || tag === "ol") return `${inner.trimEnd()}\n\n`;
  if (tag === "p" || tag === "div" || tag === "section" || tag === "article") return `${inner.trim()}\n\n`;
  return inner;
}

export function richElementToMarkdown(root: HTMLElement) {
  return normalizeMarkdown(Array.from(root.childNodes).map(elementToMarkdown).join(""));
}

function fallbackHtmlToMarkdown(html: string) {
  let text = String(html ?? "").replace(/\r\n?/g, "\n");
  text = text.replace(/<\s*br\s*\/?>/gi, "\n");
  text = text.replace(/<\s*h1[^>]*>([\s\S]*?)<\s*\/h1\s*>/gi, (_, inner) => `# ${inner.trim()}\n\n`);
  text = text.replace(/<\s*h2[^>]*>([\s\S]*?)<\s*\/h2\s*>/gi, (_, inner) => `## ${inner.trim()}\n\n`);
  text = text.replace(/<\s*strong[^>]*>([\s\S]*?)<\s*\/strong\s*>/gi, "**$1**");
  text = text.replace(/<\s*b[^>]*>([\s\S]*?)<\s*\/b\s*>/gi, "**$1**");
  text = text.replace(/<\s*em[^>]*>([\s\S]*?)<\s*\/em\s*>/gi, "*$1*");
  text = text.replace(/<\s*i[^>]*>([\s\S]*?)<\s*\/i\s*>/gi, "*$1*");
  text = text.replace(/<\s*code[^>]*>([\s\S]*?)<\s*\/code\s*>/gi, "`$1`");
  text = text.replace(/<\s*pre[^>]*>([\s\S]*?)<\s*\/pre\s*>/gi, (_, inner) => `\`\`\`\n${stripHtml(inner).trim()}\n\`\`\`\n\n`);
  text = text.replace(/<\s*blockquote[^>]*>([\s\S]*?)<\s*\/blockquote\s*>/gi, (_, inner) => `${stripHtml(inner).trim().split("\n").map((line) => `> ${line.trim()}`).join("\n")}\n\n`);
  text = text.replace(/<\s*li[^>]*>([\s\S]*?)<\s*\/li\s*>/gi, (_, inner) => `- ${stripHtml(inner).trim()}\n`);
  text = text.replace(/<\s*\/(?:ul|ol)\s*>/gi, "\n");
  text = text.replace(/<\s*p[^>]*>([\s\S]*?)<\s*\/p\s*>/gi, "$1\n\n");
  return normalizeMarkdown(stripHtml(text));
}

function stripHtml(value: string) {
  return decodeHtml(String(value ?? "").replace(/<[^>]+>/g, ""));
}

export function htmlToMarkdown(html: string) {
  if (typeof DOMParser !== "undefined") {
    const doc = new DOMParser().parseFromString(`<main>${html}</main>`, "text/html");
    const root = doc.querySelector("main");
    if (root instanceof HTMLElement) return richElementToMarkdown(root);
  }
  return fallbackHtmlToMarkdown(html);
}

export function plainTextToMarkdown(text: string) {
  const normalized = String(text ?? "").normalize("NFC").replace(/\r\n?/g, "\n").trim();
  if (!normalized) return "";
  if (/^#\s+/m.test(normalized)) return normalizeMarkdown(normalized);
  const [firstBlock, ...rest] = normalized.split(/\n\s*\n/);
  const firstLine = firstBlock.trim();
  if (firstLine.length > 0 && firstLine.length <= 120 && !/[.!?。！？]$/.test(firstLine) && rest.length > 0) {
    return normalizeMarkdown(`# ${firstLine}\n\n${rest.join("\n\n").trim()}`);
  }
  return normalizeMarkdown(normalized);
}

function markdownTextToMarkdown(text: string) {
  return normalizeMarkdown(String(text ?? "").normalize("NFC").replace(/\r\n?/g, "\n"));
}

export async function importFileAsMarkdown(file: File): Promise<ImportedMarkdown> {
  const name = file.name;
  if (/\.(?:md|markdown)$/i.test(name)) {
    return { markdown: markdownTextToMarkdown(await file.text()), sourceName: name, warnings: [] };
  }
  if (/\.txt$/i.test(name) || file.type.startsWith("text/")) {
    return { markdown: plainTextToMarkdown(await file.text()), sourceName: name, warnings: [] };
  }
  if (/\.docx$/i.test(name)) {
    const mammoth = await import("mammoth/mammoth.browser");
    const result = await mammoth.convertToHtml({ arrayBuffer: await file.arrayBuffer() });
    return { markdown: htmlToMarkdown(result.value), sourceName: name, warnings: result.messages.map((row) => row.message) };
  }
  throw new Error("Chỉ hỗ trợ import .txt, .md/.markdown và .docx.");
}
