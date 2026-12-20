import assert from "node:assert/strict";
import test from "node:test";
import { safeNotionEditorUrl } from "./notion-editor-url.mjs";

test("allows secure Notion page URLs", () => {
  assert.equal(safeNotionEditorUrl("https://www.notion.so/workspace/page"), "https://www.notion.so/workspace/page");
  assert.equal(safeNotionEditorUrl("https://team.notion.site/page"), "https://team.notion.site/page");
});

test("rejects non-HTTPS and non-Notion page URLs", () => {
  assert.equal(safeNotionEditorUrl("javascript:alert(1)"), null);
  assert.equal(safeNotionEditorUrl("https://notion.so.evil.example/page"), null);
  assert.equal(safeNotionEditorUrl("http://www.notion.so/page"), null);
});
