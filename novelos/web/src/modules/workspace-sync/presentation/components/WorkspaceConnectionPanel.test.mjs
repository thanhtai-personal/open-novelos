import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("./WorkspaceConnectionPanel.tsx", import.meta.url),
  "utf8",
);
const providerSelection = await Promise.all(
  [
    "../../../github-sync/presentation/hooks/useGithubMcpSettings.ts",
    "../../../notion-sync/presentation/hooks/useNotionSyncSettings.ts",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
);
const providerRoutes = await Promise.all(
  [
    "../../../../routes/settings.github-mcp.tsx",
    "../../../../routes/settings.notion-sync.tsx",
  ].map((path) => readFile(new URL(path, import.meta.url), "utf8")),
);

test("a moved remembered folder can be explicitly reselected from the picker", () => {
  assert.match(source, /onClick=\{\(\) => void sync\.actions\.chooseLocalWorkspace\(\)\}/u);
  assert.match(source, /Chọn lại thư mục/u);
  assert.doesNotMatch(source, /reconnectSavedFolder/u);
});

test("connection and last sync state remain visible after leaving the screen", () => {
  assert.match(source, /Đã kết nối/u);
  assert.match(source, /remembered\.lastSyncAt/u);
  assert.match(source, /Thư mục và liên kết đám mây đã được lưu/u);
});

test("cloud entry directs readers to Google sign-in instead of password login", () => {
  assert.match(source, /Đăng nhập bằng Google/u);
  assert.doesNotMatch(source, /type="password"/u);
  assert.doesNotMatch(source, /sync\.actions\.signIn\(\)/u);
});

test("Cloud creation validates the normalized slug before submitting", () => {
  assert.match(source, /buildCloudWorkspaceCreateInput/u);
  assert.match(source, /validateCloudWorkspaceSlug/u);
  assert.match(source, /Slug này đã được một dự án khác/u);
  assert.match(source, /cloudSlugValidation\.valid/u);
  assert.match(source, /sync\.cloudLoading/u);
});

test("selected Cloud project has direct Cloud-to-GitHub and Cloud-to-Notion sync entries", () => {
  assert.match(source, /Đồng bộ Cloud ↔ GitHub/u);
  assert.match(source, /Đồng bộ Cloud ↔ Notion/u);
  assert.match(source, /settings\/github-mcp\$\{selectedCloudProjectQuery\}/u);
  assert.match(source, /settings\/notion-sync\$\{selectedCloudProjectQuery\}/u);
  assert.match(source, /selectedCloudProjectQuery = sync\.cloudProject/u);
  assert.match(source, /encodeURIComponent\(sync\.cloudProject\.id\)/u);
  assert.match(source, /sync\.cloudProject\s*\?\s*\(/u);
  assert.match(source, /Sau khi lưu ràng buộc/u);
  for (const [index, hook] of providerSelection.entries()) {
    assert.match(hook, /requestedProjectId/u);
    assert.match(hook, /project\.id === requestedProjectId/u);
    assert.match(providerRoutes[index], /search\.projectId/u);
  }
});
