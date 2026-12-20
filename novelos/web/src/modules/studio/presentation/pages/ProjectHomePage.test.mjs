import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(
  new URL("../components/ProjectHomeContent.tsx", import.meta.url),
  "utf8",
);
const pageSource = await readFile(new URL("./ProjectHomePage.tsx", import.meta.url), "utf8");
const workspaceSyncRouteSource = await readFile(
  new URL("../../../../routes/workspace-sync.tsx", import.meta.url),
  "utf8",
);
const workspaceSyncPageSource = await readFile(
  new URL("../../../workspace-sync/presentation/pages/WorkspaceSyncPage.tsx", import.meta.url),
  "utf8",
);
const adminListSource = await readFile(
  new URL("../components/AdminCloudProjectList.tsx", import.meta.url),
  "utf8",
);

test("empty project library offers explicit Local and Cloud creation destinations", () => {
  const emptyState = source.match(
    /projects\.length === 0 \? \([\s\S]*?\n        \) : \(/u,
  )?.[0];

  assert.ok(emptyState, "project library must render an empty state");
  assert.match(emptyState, /href="\/workspace-sync\?create=local"[\s\S]*?Tạo Local Workspace/u);
  assert.match(emptyState, /href="\/workspace-sync\?create=cloud"[\s\S]*?Tạo trên Cloud/u);
  assert.match(emptyState, /href="\/ideas\?create=1"[\s\S]*?Tạo ý tưởng/u);
});

test("workspace sync route preserves Local selection and creation mode", () => {
  assert.match(workspaceSyncRouteSource, /function creationMode[\s\S]*?"local"[\s\S]*?"cloud"/u);
  assert.match(workspaceSyncRouteSource, /create: creationMode\(search\.create\)/u);
  assert.match(workspaceSyncRouteSource, /local:[\s\S]*?search\.local/u);
  assert.match(workspaceSyncRouteSource, /requestedLocalWorkspaceId=\{local\}/u);
  assert.match(workspaceSyncRouteSource, /preferredCreationMode=\{create\}/u);
  assert.match(workspaceSyncPageSource, /scrollIntoView/u);
});

test("admins see the all-project Cloud registry instead of the owner project library", () => {
  assert.match(pageSource, /account\.user\.role === "admin"/u);
  assert.match(pageSource, /useProjects\(!isAdmin\)/u);
  assert.match(pageSource, /<AdminCloudProjectList/u);
  assert.match(pageSource, /projects=\{ownership\.adminProjects\}/u);
});

test("admin Cloud project summaries are read-only and never link to project details", () => {
  assert.match(adminListSource, /projects\.map\(\(project\)/u);
  assert.match(adminListSource, /project\.name/u);
  assert.match(adminListSource, /project\.ownerDisplayName/u);
  assert.match(adminListSource, /project\.status/u);
  assert.match(adminListSource, /project\.updatedAt/u);
  assert.doesNotMatch(adminListSource, /<AppLink|href=|<button/u);
});
