import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const accountSettingsSource = await readFile(
  new URL("./pages/AccountSettingsPage.tsx", import.meta.url),
  "utf8",
);
const appPanelSource = await readFile(
  new URL("./components/AuthorChatGptAppPanel.tsx", import.meta.url),
  "utf8",
);
const appHookSource = await readFile(
  new URL("./hooks/useAuthorChatGptApp.ts", import.meta.url),
  "utf8",
);
const packageSource = await readFile(
  new URL("../../../../package.json", import.meta.url),
  "utf8",
);

test("the author account links to the public ChatGPT app without a local ZIP", () => {
  assert.match(accountSettingsSource, /AuthorChatGptAppPanel/u);
  assert.doesNotMatch(accountSettingsSource, /AuthorPluginPanel|gpt-open-id/u);
  assert.match(appHookSource, /chatgpt\.com\/plugins/u);
  assert.match(appPanelSource, /quyền duyệt cần xác nhận riêng cho từng phiên/u);
  assert.match(appPanelSource, /Không có quyền từ chối hay công khai chương/u);
  assert.doesNotMatch(appPanelSource, /download|\.zip|buildAuthorPluginSetup/u);
  assert.doesNotMatch(packageSource, /plugin:build/u);
});

test("authors can inspect and revoke connected OAuth clients", () => {
  assert.match(appPanelSource, /grants/u);
  assert.match(appPanelSource, /revoke/u);
  assert.match(appPanelSource, /Thu hồi quyền/u);
});
