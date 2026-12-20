import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const page = await readFile(new URL("./pages/NotionSyncSettingsPage.tsx", import.meta.url), "utf8");

test("a bound Notion project opens the Cloud authoring editor as canonical content", () => {
  assert.match(page, /Mở editor Cloud/u);
  assert.match(page, /projects\/\$\{encodeURIComponent\(controller\.projectId\)\}\?tab=source/u);
  assert.match(page, /Cloud là bản nội dung chính/u);
});
