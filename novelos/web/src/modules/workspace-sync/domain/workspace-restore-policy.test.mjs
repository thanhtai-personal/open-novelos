import test from "node:test";
import assert from "node:assert/strict";
import {
  orderWorkspaceRestoreCandidates,
  rememberedWorkspaceForProject,
} from "./workspace-restore-policy.mjs";

const recent = [
  { workspaceId: "other", name: "Other", savedAt: "2026-09-06T12:00:00.000Z", remoteProjectId: "cloud-other" },
  { workspaceId: "legacy", name: "Legacy", savedAt: "2026-09-06T11:00:00.000Z" },
  { workspaceId: "matching", name: "Matching", savedAt: "2026-09-06T10:00:00.000Z", remoteProjectId: "cloud-target" },
];

test("restores the workspace linked to the requested Cloud project first", () => {
  assert.deepEqual(
    orderWorkspaceRestoreCandidates(recent, "cloud-target").map((row) => row.workspaceId),
    ["matching", "legacy"],
  );
});

test("restores the most recent workspace when no Cloud project was requested", () => {
  assert.deepEqual(
    orderWorkspaceRestoreCandidates(recent).map((row) => row.workspaceId),
    ["other", "legacy", "matching"],
  );
});

test("restores the workspace remembered in localStorage before other recent workspaces", () => {
  assert.deepEqual(
    orderWorkspaceRestoreCandidates(recent, undefined, undefined, "matching").map((row) => row.workspaceId),
    ["matching", "other", "legacy"],
  );
});

test("restores the project-scoped Local workspace before any recent workspace", () => {
  assert.deepEqual(
    orderWorkspaceRestoreCandidates(recent, undefined, "legacy").map((row) => row.workspaceId),
    ["legacy"],
  );
});

test("keeps the selected folder and connection visible before permission is restored", () => {
  assert.equal(
    rememberedWorkspaceForProject(recent, "cloud-target")?.workspaceId,
    "matching",
  );
  assert.equal(
    rememberedWorkspaceForProject(recent, undefined, "legacy")?.workspaceId,
    "legacy",
  );
});
