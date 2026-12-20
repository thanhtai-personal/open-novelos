import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const [page, selection] = await Promise.all([
  readFile(new URL("pages/AdminInternalDocsPage.tsx", import.meta.url), "utf8"),
  readFile(new URL("hooks/useAdminInternalDocumentSelection.ts", import.meta.url), "utf8"),
]);
test("internal documents provide title search and an explicit empty result", () => {
  assert.match(page, /type="search"/u);
  assert.match(page, /filteredDocuments/u);
  assert.match(page, /Không có tài liệu khớp/u);
  assert.match(page, /aria-current/u);
  assert.match(page, /Back to documents/u);
});
test("docs remain read-only and render source text without HTML injection", () => {
  assert.match(page, /selected\.content/u);
  assert.doesNotMatch(page, /dangerouslySetInnerHTML/u);
  assert.match(page, /aria-label/u);
  assert.match(selection, /selectedId/u);
});
