import assert from "node:assert/strict";
import test from "node:test";
import { usesPersistentWorkspaceShell } from "./workspace-shell-route-policy.mjs";

test("global workspace routes share one persistent shell", () => {
  for (const pathname of [
    "/dashboard",
    "/guide",
    "/ideas",
    "/projects",
    "/projects/",
    "/workspace-sync",
    "/settings/account",
    "/settings/admin-gpts",
    "/admin/projects",
    "/admin/skills/archived",
  ]) {
    assert.equal(usesPersistentWorkspaceShell(pathname), true, pathname);
  }
});

test("public and project-specific shells stay outside the global workspace shell", () => {
  for (const pathname of [
    "/",
    "/stories",
    "/rules",
    "/oauth/consent",
    "/projects/local-project/write",
    "/projects/d0ad992f-0699-5ca5-8576-82b777d32583",
  ]) {
    assert.equal(usesPersistentWorkspaceShell(pathname), false, pathname);
  }
});

test("system admin home stays in the persistent workspace shell", () => {
  assert.equal(usesPersistentWorkspaceShell("/admin"), true);
  assert.equal(usesPersistentWorkspaceShell("/admin/"), true);
});
