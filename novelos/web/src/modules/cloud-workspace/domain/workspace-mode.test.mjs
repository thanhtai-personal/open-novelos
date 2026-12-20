import assert from "node:assert/strict";
import test from "node:test";
import {
  cloudProjectSyncHref,
  isCloudProjectId,
  preferredLocalProject,
  workspaceSyncBackHref,
  workspaceProjectHref,
} from "./workspace-mode.mjs";

test("recognizes Cloud database UUIDs without treating Local slugs as Cloud projects", () => {
  assert.equal(isCloudProjectId("9ac4ffc2-a2a1-5735-9a5c-50ec8999e23f"), true);
  assert.equal(isCloudProjectId("demo-story"), false);
});

test("local project opens directly in the writing workspace", () => {
  assert.equal(
    workspaceProjectHref({ kind: "local", projectId: "demo-story" }),
    "/projects/demo-story/write",
  );
});

test("cloud project opens without going through the Local sync gate", () => {
  assert.equal(
    workspaceProjectHref({ kind: "cloud", projectId: "cloud-project-id" }),
    "/projects/cloud-project-id",
  );
});

test("linked mode keeps sync as an explicit destination", () => {
  assert.equal(
    workspaceProjectHref({
      kind: "linked",
      localWorkspaceId: "local-workspace-id",
      cloudProjectId: "cloud-project-id",
    }),
    "/projects/cloud-project-id?tab=sync",
  );
});

test("Cloud sync deep links stay within the Cloud project route", () => {
  assert.equal(
    cloudProjectSyncHref("cloud project"),
    "/projects/cloud%20project?tab=sync",
  );
});

test("standalone sync returns to its Cloud project instead of the homepage", () => {
  assert.equal(
    workspaceSyncBackHref("cloud project"),
    "/projects/cloud%20project",
  );
  assert.equal(workspaceSyncBackHref(), "/projects");
});

test("prefers the Local project explicitly linked to the Cloud project", () => {
  const local = preferredLocalProject(
    { id: "cloud-id", syncId: "workspace-sync-id", slug: "wrong-slug" },
    [
      { id: "wrong", workspaceId: "other", remoteProjectId: "other-cloud" },
      { id: "local-story", workspaceId: "workspace-sync-id", remoteProjectId: "cloud-id" },
    ],
  );

  assert.equal(local?.id, "local-story");
});

test("falls back to an exact Cloud slug and Local project id match", () => {
  const local = preferredLocalProject(
    { id: "cloud-id", syncId: "workspace-sync-id", slug: "demo-story" },
    [{ id: "demo-story" }],
  );

  assert.equal(local?.id, "demo-story");
});

test("does not guess a Local project from a similar display name", () => {
  const local = preferredLocalProject(
    { id: "cloud-id", syncId: "workspace-sync-id", slug: "story" },
    [{ id: "another-story", name: "Story" }],
  );

  assert.equal(local, null);
});

test("does not redirect to a same-slug Local project linked to another Cloud project", () => {
  const local = preferredLocalProject(
    { id: "cloud-id", syncId: "workspace-sync-id", slug: "story" },
    [{ id: "story", remoteProjectId: "different-cloud-id" }],
  );

  assert.equal(local, null);
});
