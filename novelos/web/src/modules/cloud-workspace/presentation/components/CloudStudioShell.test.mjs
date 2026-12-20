import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./CloudStudioShell.tsx", import.meta.url), "utf8");
const navigationSource = await readFile(new URL("../../../studio/presentation/components/shell/StudioNavigation.tsx", import.meta.url), "utf8");
const syncFlowSource = await readFile(new URL("./CloudBoundStorageSyncLinks.tsx", import.meta.url), "utf8");
const cloudContent = await readFile(new URL("./CloudStudioContent.tsx", import.meta.url), "utf8");

test("Cloud Studio uses the unified project tree for tab selection", () => {
  assert.equal(source.includes("onSelectRoute={selectRoute}"), true);
  assert.equal(source.includes("projectRouteToStudioTab(nextDestination, nextView)"), true);
  assert.equal(navigationSource.includes("onSelectRoute?: (destination: ProjectDestination, view?: string) => void"), true);
});

test("Cloud Studio removes legacy duplicate navigation", () => {
  assert.equal(source.includes("StudioMobileNavigation"), false);
  assert.equal(source.includes("StudioWorkflowNavigation"), false);
  assert.equal(source.includes("ProjectSubviewNavigation"), false);
  assert.equal(source.includes("<StudioSidebar"), true);
  assert.equal(source.includes("<StudioMobileDrawer"), true);
});

test("Cloud header keeps context and utilities only", () => {
  assert.equal(source.includes("{project.name}"), true);
  assert.equal(source.includes("onClick={shell.openSync}"), true);
  assert.equal(source.includes("<ThemeToggle compact />"), true);
  assert.equal(source.includes("<LanguageSwitcher compact />"), true);
});

test("GitHub and Notion project sync flows appear before bindings are configured", () => {
  assert.doesNotMatch(source, /<CloudBoundStorageSyncLinks/u);
  assert.match(cloudContent, /<CloudBoundStorageSyncLinks projectId=\{project\.id\} \/>/u);
  assert.match(syncFlowSource, /Sync Cloud with GitHub/u);
  assert.match(syncFlowSource, /Sync Cloud with Notion/u);
  assert.match(syncFlowSource, /settings\/github-mcp\$\{projectQuery\}/u);
  assert.match(syncFlowSource, /settings\/notion-sync\$\{projectQuery\}/u);
  assert.match(syncFlowSource, /projectQuery = `\?projectId=\$\{encodeURIComponent\(projectId\)\}`/u);
  assert.doesNotMatch(syncFlowSource, /getGithubBinding|getNotionBinding|if \(!destinations/u);
});
