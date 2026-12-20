import test from "node:test";
import assert from "node:assert/strict";
import { restoreWorkspaceSession } from "./workspace-session-restore.mjs";

test("silently restores the remembered workspace linked to the requested project", async () => {
  const opened = [];
  const restored = await restoreWorkspaceSession({
    recents: [
      { workspaceId: "other", savedAt: "2026-09-06T12:00:00Z", remoteProjectId: "cloud-other" },
      { workspaceId: "target", savedAt: "2026-09-06T11:00:00Z", remoteProjectId: "cloud-target" },
    ],
    requestedCloudProjectId: "cloud-target",
    loadHandle: async (id) => ({ id }),
    hasReadWritePermission: async () => true,
    openWorkspace: async (handle) => {
      opened.push(handle.id);
      return { manifest: { workspaceId: handle.id }, handle };
    },
    readRegistry: async () => ({ remoteProjectId: "cloud-target" }),
    rememberCloudProject: async () => {},
  });

  assert.equal(restored?.workspace.manifest.workspaceId, "target");
  assert.deepEqual(opened, ["target"]);
});

test("does not open a remembered handle when browser permission is not granted", async () => {
  let opened = false;
  const restored = await restoreWorkspaceSession({
    recents: [{ workspaceId: "target", savedAt: "2026-09-06T11:00:00Z" }],
    loadHandle: async () => ({ id: "handle" }),
    hasReadWritePermission: async () => false,
    openWorkspace: async () => {
      opened = true;
      return {};
    },
    readRegistry: async () => ({}),
    rememberCloudProject: async () => {},
  });

  assert.equal(restored.workspace, null);
  assert.equal(restored.issue?.code, "PERMISSION_REQUIRED");
  assert.equal(opened, false);
});

test("warns when the remembered source folder handle no longer exists", async () => {
  const restored = await restoreWorkspaceSession({
    recents: [{ workspaceId: "deleted", name: "Deleted source", savedAt: "2026-09-06T11:00:00Z" }],
    loadHandle: async () => null,
    hasReadWritePermission: async () => true,
    openWorkspace: async () => ({ manifest: { workspaceId: "deleted" } }),
    readRegistry: async () => ({}),
    rememberCloudProject: async () => {},
  });

  assert.equal(restored.workspace, null);
  assert.deepEqual(restored.issue, {
    code: "HANDLE_MISSING",
    workspaceId: "deleted",
    name: "Deleted source",
  });
});

test("opens a remembered folder only as its original workspace", async () => {
  const openedAs = [];
  const restored = await restoreWorkspaceSession({
    recents: [{ workspaceId: "local-1", name: "Story", savedAt: "2026-09-06T11:00:00Z" }],
    loadHandle: async () => ({ id: "handle" }),
    hasReadWritePermission: async () => true,
    openWorkspace: async (_handle, expectedWorkspaceId) => {
      openedAs.push(expectedWorkspaceId);
      return { manifest: { workspaceId: expectedWorkspaceId } };
    },
    readRegistry: async () => ({}),
    rememberCloudProject: async () => {},
  });

  assert.equal(restored.workspace?.manifest.workspaceId, "local-1");
  assert.deepEqual(openedAs, ["local-1"]);
});

test("indexes the Cloud link discovered from an older sync registry", async () => {
  const remembered = [];
  const restored = await restoreWorkspaceSession({
    recents: [{ workspaceId: "legacy", savedAt: "2026-09-06T11:00:00Z" }],
    requestedCloudProjectId: "cloud-target",
    loadHandle: async () => ({ id: "handle" }),
    hasReadWritePermission: async () => true,
    openWorkspace: async (handle) => ({ manifest: { workspaceId: "legacy" }, handle }),
    readRegistry: async () => ({ remoteProjectId: "cloud-target" }),
    rememberCloudProject: async (...args) => remembered.push(args),
  });

  assert.equal(restored?.registry.remoteProjectId, "cloud-target");
  assert.deepEqual(remembered, [["legacy", "cloud-target"]]);
});

test("restores the workspace even when indexing its Cloud link fails", async () => {
  const restored = await restoreWorkspaceSession({
    recents: [{ workspaceId: "target", savedAt: "2026-09-06T11:00:00Z" }],
    requestedCloudProjectId: "cloud-target",
    loadHandle: async () => ({ id: "handle" }),
    hasReadWritePermission: async () => true,
    openWorkspace: async (handle) => ({
      manifest: { workspaceId: "target" },
      handle,
    }),
    readRegistry: async () => ({ remoteProjectId: "cloud-target" }),
    rememberCloudProject: async () => {
      throw new Error("IndexedDB write failed");
    },
  });

  assert.equal(restored?.workspace.manifest.workspaceId, "target");
});
