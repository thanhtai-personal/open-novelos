import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const root = new URL("./", import.meta.url);
const [page, hook] = await Promise.all([
  readFile(new URL("AdminGptSettingsPage.tsx", root), "utf8"),
  readFile(new URL("../hooks/useAdminGptSettings.ts", root), "utf8"),
]);
test("revoke requires an explicit confirmation identifying the key", () => {
  assert.match(page, /window\.confirm/u);
  assert.match(page, /key\.tokenPrefix/u);
  assert.match(page, /settings\.revoke\(key\.id\)/u);
  assert.match(hook, /adminGptService\.revokeKey\(id\)/u);
});
test("new key remains copy-once and may be explicitly dismissed", () => {
  assert.match(page, /createdKey/u);
  assert.match(page, /settings\.dismissCreatedKey/u);
  assert.match(hook, /setCreatedKey\(value\.apiKey\)/u);
  assert.match(hook, /setCreatedKey\("..."\)|setCreatedKey\(""\)/u);
  assert.doesNotMatch(page, /localStorage|sessionStorage/u);
});
test("failed admin mutations display an error without false success", () => {
  assert.match(page, /settings\.error/u);
  assert.match(hook, /setError/u);
  assert.match(hook, /catch \(cause\)/u);
  assert.match(hook, /setBusy\(false\)/u);
});
