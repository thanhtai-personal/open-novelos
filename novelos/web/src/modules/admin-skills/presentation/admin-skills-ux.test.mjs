import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
const root = new URL("./", import.meta.url);
const files = {
  page: "pages/SkillLibraryPage.tsx",
  view: "components/SkillCatalogView.tsx",
  catalog: "components/AdminCreativeResourceCatalog.tsx",
  archived: "pages/ArchivedSkillLibraryPage.tsx",
  library: "hooks/useAdminSkills.ts",
  resources: "hooks/useAdminCreativeResources.ts",
  archiveDrawer: "components/ArchivedSkillsDrawer.tsx",
  state: "hooks/useSkillLibraryPageState.ts",
};
const content = Object.fromEntries(await Promise.all(
  Object.entries(files).map(async ([key, file]) => [key, await readFile(new URL(file, root), "utf8")]),
));

test("editor library remains available while admin-only governance stays isolated", () => {
  assert.match(content.page, /canUseSkills/);
  assert.match(content.page, /admin \? "admin-skills" : "skills"/);
  assert.match(content.page, /initialSkillId/);
  assert.match(content.page, /state\.openArchive/);
  assert.match(content.page, /experiences/);
  assert.match(content.archived, /canUseSkills/);
});

test("skill browsing keeps one mobile view, back navigation and a collapsible explanation", () => {
  assert.match(content.view, /useMobileDetailState/u);
  assert.match(content.view, /setMobileDetailOpen\(false\)/u);
  assert.match(content.view, /<details/u);
  assert.match(content.view, /<summary/u);
  assert.match(content.view, /skills\.filters/u);
  assert.match(content.view, /onOpenArchive/u);
});

test("resource archive is confirmed and remains available when a mutation fails", () => {
  assert.match(content.catalog, /window\.confirm/u);
  assert.match(content.catalog, /resources\.archive/u);
  assert.match(content.resources, /catch \(value\)/u);
  assert.match(content.resources, /requestSequence/u);
});

test("stale skill responses cannot overwrite current filters and selection", () => {
  assert.match(content.library, /loadRequestRef/u);
  assert.match(content.library, /detailRequestRef/u);
  assert.match(content.library, /requestId === loadRequestRef\.current/u);
});

test("archived skills use one drill-down pane instead of nested desktop/mobile scrolls", () => {
  assert.match(content.archiveDrawer, /useMobileDetailState/u);
  assert.match(content.archiveDrawer, /setDetailOpen\(true\)/u);
  assert.match(content.archiveDrawer, /Quay lại kho lưu trữ/u);
  assert.doesNotMatch(content.archiveDrawer, /lg:grid-cols-\[/u);
  assert.match(content.archived, /admin \? "admin-skills" : "skills"/u);
});

test("resource tabs are keyboard accessible without mixing editor and admin controls", () => {
  assert.match(content.page, /aria-controls=\{"resource-panel-" \+ id\}/u);
  assert.match(content.page, /ArrowRight/u);
  assert.match(content.page, /ArrowLeft/u);
  assert.match(content.page, /role="tabpanel"/u);
  assert.match(content.page, /openDeepLinkedSkill=\{Boolean\(initialSkillId\)\}/u);
});
