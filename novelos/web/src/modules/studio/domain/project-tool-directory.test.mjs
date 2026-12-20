import { test } from "node:test";
import assert from "node:assert/strict";
import { PROJECT_TOOL_CATEGORIES, PROJECT_TOOL_ENTRIES } from "./project-tool-directory.mjs";
import { projectDestinationForStudioTab, projectRouteToStudioTab } from "./studio-navigation-layout.mjs";

test("tool directory has unique navigable destinations", () => {
  const keys = PROJECT_TOOL_ENTRIES.map((entry) => entry.key);
  const tabs = PROJECT_TOOL_ENTRIES.map((entry) => entry.tab);
  assert.equal(new Set(keys).size, keys.length);
  assert.equal(new Set(tabs).size, tabs.length);
  for (const entry of PROJECT_TOOL_ENTRIES) {
    const [destination, view] = projectDestinationForStudioTab(entry.tab);
    assert.equal(projectRouteToStudioTab(destination, view), entry.tab, entry.key);
  }
});
test("writing remains outside the tool directory; core operations remain present", () => {
  assert.ok(!PROJECT_TOOL_ENTRIES.some((entry) => entry.tab === "editor"));
  assert.deepEqual(PROJECT_TOOL_ENTRIES.filter((item) => item.category === "operations").map((item) => item.tab), ["publishing", "sync"]);
  assert.deepEqual(PROJECT_TOOL_CATEGORIES.map((entry) => entry.key), ["operations", "diagnostics"]);
  assert.ok(PROJECT_TOOL_ENTRIES.some((entry) => entry.tab === "aiConfig"));
  assert.ok(PROJECT_TOOL_ENTRIES.some((entry) => entry.tab === "settings"));
  assert.ok(PROJECT_TOOL_ENTRIES.some((entry) => entry.tab === "audits"));
});
