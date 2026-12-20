import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canEnterNovelOsStudio, canAccessStudioPath, requiresAdminRole } from "../../auth/domain/studio-access-policy.mjs";
import { usesPersistentWorkspaceShell } from "../domain/workspace-shell-route-policy.mjs";

const root = new URL("./", import.meta.url);
const [tree, admin, skillRoute, shell, nav, account, landing, gpt, docs] = await Promise.all([
  readFile(new URL("../../../routeTree.gen.ts", root), "utf8"),
  readFile(new URL("../../../routes/admin.tsx", root), "utf8"),
  readFile(new URL("../../../routes/admin.skills.tsx", root), "utf8"),
  readFile(new URL("components/WorkspaceShell.tsx", root), "utf8"),
  readFile(new URL("components/WorkspaceNavigationTree.tsx", root), "utf8"),
  readFile(new URL("../../auth/presentation/pages/AccountSettingsPage.tsx", root), "utf8"),
  readFile(new URL("../../admin-settings/presentation/pages/AdminLandingSettingsPage.tsx", root), "utf8"),
  readFile(new URL("../../auth/presentation/pages/AdminGptSettingsPage.tsx", root), "utf8"),
  readFile(new URL("../../admin-docs/presentation/pages/AdminInternalDocsPage.tsx", root), "utf8"),
]);

test("admin and editor permissions preserve all old deep links", () => {
  for (const path of ["/admin", "/admin/users", "/admin/projects", "/admin/docs", "/admin/analytics", "/settings/admin-gpts", "/admin/settings/landing"]) {
    assert.equal(canAccessStudioPath(path, "admin"), true);
    assert.equal(canAccessStudioPath(path, "editor"), false);
    assert.equal(requiresAdminRole(path), true);
  }
  for (const path of ["/admin/skills", "/admin/skills/archived", "/admin/skills/experiences"]) {
    assert.equal(canAccessStudioPath(path, "editor"), true);
    assert.equal(requiresAdminRole(path), false);
  }
  assert.equal(canEnterNovelOsStudio("reader"), false);
  assert.equal(canEnterNovelOsStudio("editor"), true);
  assert.equal(canEnterNovelOsStudio("admin"), true);
  assert.equal(usesPersistentWorkspaceShell("/admin/settings/landing"), true);
});

test("TanStack route tree registration and parent outlets support direct entry", () => {
  assert.match(tree, /AdminSettingsLandingRouteImport/u);
  assert.match(tree, /'\/admin\/settings\/landing': typeof AdminSettingsLandingRoute/u);
  assert.match(tree, /AdminSettingsLandingRoute: AdminSettingsLandingRoute/u);
  assert.match(admin, /<Outlet\s*\/>/u);
  assert.match(admin, /<AdminOverviewPage\s*\/>/u);
  assert.match(skillRoute, /<Outlet\s*\/>/u);
  assert.match(skillRoute, /<SkillLibraryPage initialSkillId=\{skillId\}/u);
});

test("one sidebar contains overview, preserved shortcuts, GPT and landing settings", () => {
  for (const route of ["/admin", "/admin/users", "/admin/projects", "/admin/skills", "/admin/analytics", "/admin/docs", "/admin/settings/landing", "/settings/admin-gpts"]) {
    assert.ok(nav.includes('href="' + route + '"'), route);
  }
  assert.match(nav, /admin-landing/u);
  assert.match(shell, /active: "admin-landing"/u);
  assert.doesNotMatch(account, /<AdminLandingMusicPanel/u);
  assert.match(landing, /<AdminLandingMusicPanel/u);
});

test("admin GPT keys remain ephemeral and internal docs remain read-only", () => {
  assert.match(gpt, /createdKey/u);
  assert.match(gpt, /settings\.dismissCreatedKey/u);
  assert.match(gpt, /window\.confirm/u);
  assert.doesNotMatch(gpt, /localStorage|sessionStorage/u);
  assert.match(docs, /selected\.content/u);
  assert.doesNotMatch(docs, /dangerouslySetInnerHTML/u);
  assert.match(docs, /type="search"/u);
});
