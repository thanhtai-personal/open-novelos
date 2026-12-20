import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [panel, hook, page] = await Promise.all([
  readFile(new URL("./WorkspaceIdeasPanel.tsx", import.meta.url), "utf8"),
  readFile(new URL("../hooks/useWorkspaceIdeas.ts", import.meta.url), "utf8"),
  readFile(new URL("../pages/WorkspaceIdeasPage.tsx", import.meta.url), "utf8"),
]);

test("saved ideas offer explicit Cloud and Local Workspace destinations", () => {
  assert.match(panel, /Tạo trên Cloud/u);
  assert.match(panel, /Tạo trong Local Workspace/u);
  assert.match(panel, /AI tạo Cloud \+ dàn ý L1→L3/u);
  assert.match(hook, /createCloudProject/u);
  assert.match(hook, /createLocalProject/u);
  assert.doesNotMatch(hook, /studioService\.createProjectFromWorkspaceIdea/u);
});

test("the workspace idea page always uses the signed-in author's private scope", () => {
  assert.match(page, /scope="author"/u);
  assert.match(page, /Ý tưởng tác giả/u);
  assert.doesNotMatch(page, /scope=\{isAdmin \? "admin"/u);
  assert.doesNotMatch(page, /Hòm ý tưởng toàn cục/u);
});
