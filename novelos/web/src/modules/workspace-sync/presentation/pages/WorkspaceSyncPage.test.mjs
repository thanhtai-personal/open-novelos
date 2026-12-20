import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const pageSource = await readFile(
  new URL("./WorkspaceSyncPage.tsx", import.meta.url),
  "utf8",
);

test("Source & Sync stays focused on synchronization operations", () => {
  assert.doesNotMatch(pageSource, /GptOpenIdPanel/u);
});

test("conflict actions are locked while a record is loading or resolving", async () => {
  const [inbox, resolver] = await Promise.all([
    readFile(new URL("../components/ConflictInbox.tsx", import.meta.url), "utf8"),
    readFile(new URL("../components/ConflictResolver.tsx", import.meta.url), "utf8"),
  ]);
  assert.match(pageSource, /<ConflictInbox[\s\S]*?busy=\{Boolean\(sync\.busy\)\}/u);
  assert.match(inbox, /disabled=\{busy\}/u);
  assert.match(resolver, /aria-busy=\{busy\}/u);
  assert.match(resolver, /inert=\{busy\}/u);
  assert.match(resolver, /Đang xử lý xung đột/u);
});
