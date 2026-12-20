import assert from "node:assert/strict";
import test from "node:test";
import { mergeWorkspaceProjectSources } from "./workspace-project-list.mjs";

test("keeps Local and Cloud projects visible when their names and slugs match", () => {
  const local = [
    { id: "demo-story", name: "Demo Story", source: "local" },
  ];
  const cloud = [
    { id: "cloud-id", name: "Demo Story", source: "cloud" },
  ];

  assert.deepEqual(mergeWorkspaceProjectSources(local, cloud), [...local, ...cloud]);
});
