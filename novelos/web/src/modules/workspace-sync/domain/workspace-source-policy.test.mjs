import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_WORKSPACE_SOURCE_PREFERENCE,
  resolveWorkspaceDataSource,
  shouldLoadCloudWorkspaceContent,
} from "./workspace-source-policy.mjs";

test("Cloud is the default source when both project sources exist", () => {
  assert.equal(DEFAULT_WORKSPACE_SOURCE_PREFERENCE, "cloud");
  assert.equal(
    resolveWorkspaceDataSource({
      preference: DEFAULT_WORKSPACE_SOURCE_PREFERENCE,
      localWorkspaceReady: true,
      cloudContentAvailable: true,
    }),
    "cloud",
  );
});

test("an explicit Local preference remains honored when both sources exist", () => {
  assert.equal(
    resolveWorkspaceDataSource({
      preference: "local",
      localWorkspaceReady: true,
      cloudContentAvailable: true,
    }),
    "local",
  );
});

test("local stays selected even when the current local tab has no records", () => {
  assert.equal(
    resolveWorkspaceDataSource({
      preference: "local",
      localWorkspaceReady: true,
      cloudContentAvailable: true,
    }),
    "local",
  );
});

test("only cloud is shown when no local project source exists", () => {
  assert.equal(
    resolveWorkspaceDataSource({
      preference: "local",
      localWorkspaceReady: false,
      cloudContentAvailable: true,
    }),
    "cloud",
  );
});

test("cloud preference is honored when both sources exist", () => {
  assert.equal(
    resolveWorkspaceDataSource({
      preference: "cloud",
      localWorkspaceReady: true,
      cloudContentAvailable: true,
    }),
    "cloud",
  );
});

test("only local is shown when cloud is unavailable", () => {
  assert.equal(
    resolveWorkspaceDataSource({
      preference: "cloud",
      localWorkspaceReady: true,
      cloudContentAvailable: false,
    }),
    "local",
  );
});

test("cloud content remains loadable so explicit source switching and sync can compare both sides", () => {
  assert.equal(shouldLoadCloudWorkspaceContent(), true);
});
