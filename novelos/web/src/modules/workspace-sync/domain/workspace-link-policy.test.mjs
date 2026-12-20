import assert from "node:assert/strict";
import test from "node:test";
import {
  canPreviewWorkspaceSync,
  resolveWorkspaceMode,
} from "./workspace-link-policy.mjs";

test("local-only remains a valid independent workspace mode", () => {
  const state = {
    localWorkspaceId: "local-1",
    cloudProjectId: null,
    linkedCloudProjectId: null,
  };

  assert.deepEqual(resolveWorkspaceMode(state), {
    kind: "local",
    projectId: "local-1",
  });
  assert.equal(canPreviewWorkspaceSync(state), false);
});

test("cloud-only remains valid without a Local workspace", () => {
  const state = {
    localWorkspaceId: null,
    cloudProjectId: "cloud-1",
    linkedCloudProjectId: null,
  };

  assert.deepEqual(resolveWorkspaceMode(state), {
    kind: "cloud",
    projectId: "cloud-1",
  });
  assert.equal(canPreviewWorkspaceSync(state), false);
});

test("selecting both endpoints does not silently link them", () => {
  const state = {
    localWorkspaceId: "local-1",
    cloudProjectId: "cloud-1",
    linkedCloudProjectId: null,
  };

  assert.equal(resolveWorkspaceMode(state), null);
  assert.equal(canPreviewWorkspaceSync(state), false);
});

test("preview is enabled only after the selected endpoints are explicitly linked", () => {
  const state = {
    localWorkspaceId: "local-1",
    cloudProjectId: "cloud-1",
    linkedCloudProjectId: "cloud-1",
  };

  assert.deepEqual(resolveWorkspaceMode(state), {
    kind: "linked",
    localWorkspaceId: "local-1",
    cloudProjectId: "cloud-1",
  });
  assert.equal(canPreviewWorkspaceSync(state), true);
});
