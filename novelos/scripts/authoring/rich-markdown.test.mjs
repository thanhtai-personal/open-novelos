import assert from "node:assert/strict";
import test from "node:test";
import path from "node:path";
import createJiti from "jiti";

const jiti = createJiti(path.join(process.cwd(), "scripts/authoring/rich-markdown.test.mjs"));
const {
  htmlToMarkdown,
  importFileAsMarkdown,
  markdownToRichHtml,
  plainTextToMarkdown,
} = await jiti.import("../../web/src/modules/authoring/presentation/utils/rich-markdown.ts");

test("markdownToRichHtml renders prose headings, emphasis, quote, and list", () => {
  const html = markdownToRichHtml("# Chương 001 - Mở\n\nĐoạn **đậm** và *nghiêng*.\n\n> lời\n\n- một\n- hai\n");

  assert.match(html, /<h1>Chương 001 - Mở<\/h1>/);
  assert.match(html, /<strong>đậm<\/strong>/);
  assert.match(html, /<em>nghiêng<\/em>/);
  assert.match(html, /<blockquote>lời<\/blockquote>/);
  assert.match(html, /<ul><li>một<\/li><li>hai<\/li><\/ul>/);
});

test("htmlToMarkdown serializes rich editor HTML to markdown", () => {
  const markdown = htmlToMarkdown("<h1>Chương 001 - Mở</h1><p>Đoạn <strong>đậm</strong> và <em>nghiêng</em>.</p><blockquote>lời</blockquote><ul><li>một</li><li>hai</li></ul>");

  assert.equal(markdown, "# Chương 001 - Mở\n\nĐoạn **đậm** và *nghiêng*.\n\n> lời\n\n- một\n- hai\n");
});

test("htmlToMarkdown serializes preformatted blocks as fenced markdown", () => {
  const markdown = htmlToMarkdown("<pre>thuật ngữ\nmệnh đề</pre>");

  assert.equal(markdown, "```\nthuật ngữ\nmệnh đề\n```\n");
});

test("plainTextToMarkdown keeps paragraphs and creates a heading from txt title", () => {
  const markdown = plainTextToMarkdown("Tên chương\n\nĐoạn một.\nĐoạn hai.");

  assert.equal(markdown, "# Tên chương\n\nĐoạn một.\nĐoạn hai.\n");
});

test("importFileAsMarkdown preserves markdown files without txt heading promotion", async () => {
  const result = await importFileAsMarkdown(new File(["Dòng mở đầu\n\nĐoạn sau."], "note.md", { type: "text/markdown" }));

  assert.equal(result.markdown, "Dòng mở đầu\n\nĐoạn sau.\n");
});
