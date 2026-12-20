import assert from "node:assert/strict";
import test from "node:test";
import {
  canEnterNovelOsStudio,
  canAccessStudioPath,
  canRenderWithoutStudioAccountContext,
  requiresAdminRole,
  requiresStudioAuthorization,
  shouldShowHelpAssistant,
} from "./studio-access-policy.mjs";

test("reader-facing story routes bypass Studio authorization", () => {
  assert.equal(requiresStudioAuthorization("/"), false);
  assert.equal(requiresStudioAuthorization("/auth/callback"), false);
  assert.equal(requiresStudioAuthorization("/rules"), false);
  assert.equal(requiresStudioAuthorization("/privacy"), false);
  assert.equal(requiresStudioAuthorization("/terms"), false);
  assert.equal(requiresStudioAuthorization("/support"), false);
  assert.equal(requiresStudioAuthorization("/stories"), false);
  assert.equal(requiresStudioAuthorization("/stories/"), false);
  assert.equal(requiresStudioAuthorization("/stories/demo-story"), false);
  assert.equal(
    requiresStudioAuthorization("/stories/demo-story/chapters/chuong-1"),
    false,
  );
  assert.equal(requiresStudioAuthorization("/dashboard"), true);
  assert.equal(requiresStudioAuthorization("/admin/skills"), true);
  assert.equal(requiresStudioAuthorization("/settings/account"), true);
  assert.equal(requiresStudioAuthorization("/projects/story/write"), true);
});

test("public story pages and the landing page hide the global AI assistant", () => {
  assert.equal(shouldShowHelpAssistant("/stories"), false);
  assert.equal(shouldShowHelpAssistant("/stories/"), false);
  assert.equal(shouldShowHelpAssistant("/stories/demo-story"), false);
  assert.equal(
    shouldShowHelpAssistant("/stories/demo-story/chapters/chuong-1"),
    false,
  );
  assert.equal(shouldShowHelpAssistant("/"), false);
  assert.equal(shouldShowHelpAssistant("/dashboard"), true);
  assert.equal(shouldShowHelpAssistant("/projects/story/write"), true);
});

test("only editor and admin roles can enter NovelOS Studio", () => {
  assert.equal(canEnterNovelOsStudio("reader"), false);
  assert.equal(canEnterNovelOsStudio("editor"), true);
  assert.equal(canEnterNovelOsStudio("admin"), true);
  assert.equal(canEnterNovelOsStudio(null), false);
});

test("an authorized account context stays mounted while rendering a public route", () => {
  assert.equal(canRenderWithoutStudioAccountContext("/", "authorized"), false);
  assert.equal(canRenderWithoutStudioAccountContext("/", "anonymous"), true);
  assert.equal(canRenderWithoutStudioAccountContext("/stories", "anonymous"), true);
  assert.equal(canRenderWithoutStudioAccountContext("/projects", "anonymous"), false);
});

test("admin pages are admin-only while authors may use project features", () => {
  assert.equal(requiresAdminRole("/ideas"), false);
  assert.equal(canAccessStudioPath("/ideas", "editor"), true);
  assert.equal(canAccessStudioPath("/ideas", "admin"), true);
  assert.equal(requiresAdminRole("/admin/docs"), true);
  assert.equal(canAccessStudioPath("/admin/docs", "editor"), false);
  assert.equal(canAccessStudioPath("/admin/docs", "admin"), true);
  assert.equal(canAccessStudioPath("/admin/analytics", "editor"), false);
  assert.equal(canAccessStudioPath("/admin/analytics", "admin"), true);
  assert.equal(requiresAdminRole("/admin/projects"), true);
  assert.equal(canAccessStudioPath("/admin/projects", "editor"), false);
  assert.equal(canAccessStudioPath("/admin/projects", "admin"), true);
  assert.equal(requiresAdminRole("/admin/users"), true);
  assert.equal(canAccessStudioPath("/admin/users", "editor"), false);
  assert.equal(canAccessStudioPath("/admin/users", "admin"), true);
  assert.equal(canAccessStudioPath("/projects", "editor"), true);
});

test("system admin entry is protected without blocking editor skill library", () => {
  assert.equal(requiresStudioAuthorization("/admin"), true);
  assert.equal(requiresAdminRole("/admin"), true);
  assert.equal(requiresAdminRole("/admin/"), true);
  assert.equal(requiresAdminRole("/admin/users"), true);
  assert.equal(requiresAdminRole("/admin/skills"), false);
  assert.equal(requiresAdminRole("/admin/skills/archived"), false);
  assert.equal(requiresAdminRole("/admin/skills/experiences"), false);
  assert.equal(requiresAdminRole("/settings/admin-gpts"), true);
  assert.equal(canAccessStudioPath("/admin", "reader"), false);
  assert.equal(canAccessStudioPath("/admin", "editor"), false);
  assert.equal(canAccessStudioPath("/admin", "admin"), true);
  assert.equal(canAccessStudioPath("/admin/skills", "editor"), true);
  assert.equal(canAccessStudioPath("/admin/skills/archived", "editor"), true);
});

test("PR-D landing configuration is admin-only and archived skill editor URLs survive", () => {
  for (const path of ["/admin/settings/landing", "/admin/settings/landing/"]) {
    assert.equal(requiresStudioAuthorization(path), true);
    assert.equal(requiresAdminRole(path), true);
    assert.equal(canAccessStudioPath(path, "admin"), true);
    assert.equal(canAccessStudioPath(path, "editor"), false);
    assert.equal(canAccessStudioPath(path, "reader"), false);
  }
  for (const path of ["/admin/skills", "/admin/skills/archived", "/admin/skills/experiences"]) {
    assert.equal(canAccessStudioPath(path, "editor"), true);
    assert.equal(canEnterNovelOsStudio("reader"), false);
  }
  assert.equal(canAccessStudioPath("/settings/admin-gpts", "editor"), false);
});
