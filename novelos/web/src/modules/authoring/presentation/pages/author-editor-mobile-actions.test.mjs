import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [source, header] = await Promise.all([
  readFile(new URL("./AuthorEditorTab.tsx", import.meta.url), "utf8"),
  readFile(new URL("../components/AuthorEditorHeader.tsx", import.meta.url), "utf8"),
]);

test("mobile authoring keeps version and publishing actions reachable", () => {
  assert.match(source, /mobileToolsOpen/u);
  assert.match(source, /setMobileToolsOpen\(true\)/u);
  assert.match(source, /author\.versions\.resetRawNow\(\)/u);
  assert.match(source, /author\.setVersionsOpen\(true\)/u);
  assert.match(source, /author\.versions\.publishReadyNow\(\)/u);
  assert.match(source, /author\.versions\.activateLatestReadyNow\(\)/u);
});

test("desktop and mobile authoring can open an arbitrary chapter number", () => {
  assert.match(header, /export function ChapterJumpInput/u);
  assert.match(header, /Mở số chương bất kỳ/u);
  assert.match(header, /type="number"/u);
  assert.match(header, /onSwitchChapter\(next\)/u);
  assert.match(source, /<ChapterJumpInput/u);
});
