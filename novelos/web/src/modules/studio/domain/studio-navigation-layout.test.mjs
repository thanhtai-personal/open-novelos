import assert from "node:assert/strict";
import test from "node:test";
import { PROJECT_DESTINATIONS, PROJECT_NAV_GROUPS, PROJECT_SUBVIEWS, canAccessGlobalStudioItem, projectDestinationHref, projectDestinationForStudioTab, projectRouteToStudioTab } from "./studio-navigation-layout.mjs";

test("admin-only global items stay restricted while authors can open their ideas", () => {
  assert.equal(canAccessGlobalStudioItem("/ideas", "admin"), true);
  assert.equal(canAccessGlobalStudioItem("/ideas", "editor"), true);
  assert.equal(canAccessGlobalStudioItem("/admin/analytics", "admin"), true);
  assert.equal(canAccessGlobalStudioItem("/admin/analytics", "editor"), false);
  assert.equal(canAccessGlobalStudioItem("/admin/users", "admin"), true);
  assert.equal(canAccessGlobalStudioItem("/admin/users", "editor"), false);
  assert.equal(canAccessGlobalStudioItem("/dashboard", "editor"), true);
});

test("Project navigation renders every destination exactly once", () => {
  const items = PROJECT_NAV_GROUPS.flatMap((group) => group.items);
  const expected = ["write", "overview", "plan", "review", "publish", "knowledge", "bible", "quality", "skills", "source-sync", "statistics", "ai-config", "settings"];
  assert.deepEqual([...items].sort(), [...expected].sort());
  assert.equal(new Set(items).size, expected.length);
  assert.deepEqual(PROJECT_DESTINATIONS.map((item) => item.key), expected);
});

test("Publishing and sync are grouped in operations, not in primary authoring", () => {
  const authoring = PROJECT_NAV_GROUPS.find((group) => group.labelEn === "Authoring");
  const operations = PROJECT_NAV_GROUPS.find((group) => group.labelEn === "Publish & sync");
  assert.deepEqual(authoring?.items, ["write", "plan", "review", "bible"]);
  assert.deepEqual(operations?.items, ["publish", "source-sync"]);
});

test("Opening a project always points to the editor route", () => { assert.equal(projectDestinationHref("demo-story", "write"), "/projects/demo-story/write"); });

test("Project routes map secondary views to existing studio capabilities", () => {
  assert.equal(projectRouteToStudioTab("overview"), "overview");
  assert.equal(projectRouteToStudioTab("skills"), "overview");
  assert.equal(projectRouteToStudioTab("plan", "ideas"), "ideas");
  assert.equal(projectRouteToStudioTab("plan", "outline"), "outline");
  assert.equal(projectRouteToStudioTab("plan", "chapters"), "plans");
  assert.equal(projectRouteToStudioTab("review", "raw"), "raw");
  assert.equal(projectRouteToStudioTab("knowledge", "style"), "style");
  assert.equal(projectRouteToStudioTab("bible", "timeline"), "timeline");
  assert.equal(projectRouteToStudioTab("quality", "health"), "structure");
  assert.equal(projectRouteToStudioTab("ai-config"), "aiConfig");
  assert.deepEqual(projectDestinationForStudioTab("aiConfig"), ["ai-config"]);
});

test("Overview, outline, and chapter list keep distinct navigation identities", () => { assert.deepEqual(projectDestinationForStudioTab("overview"), ["overview"]); assert.deepEqual(projectDestinationForStudioTab("outline"), ["plan", "outline"]); assert.deepEqual(projectDestinationForStudioTab("plans"), ["plan", "chapters"]); });
test("Source & Sync remains inside the project shell", () => { assert.equal(projectRouteToStudioTab("source-sync"), "sync"); assert.deepEqual(projectDestinationForStudioTab("sync"), ["source-sync"]); });
test("Grouped destinations expose the expected secondary navigation", () => { assert.deepEqual(PROJECT_SUBVIEWS.plan.map((item) => item.key), ["outline", "ideas", "chapters"]); assert.deepEqual(PROJECT_SUBVIEWS.review.map((item) => item.key), ["gpt", "raw", "versions"]); assert.deepEqual(PROJECT_SUBVIEWS.knowledge.map((item) => item.key), ["source", "style"]); assert.deepEqual(PROJECT_SUBVIEWS.bible.map((item) => item.key), ["canon", "library", "world", "timeline", "foreshadowing"]); assert.deepEqual(PROJECT_SUBVIEWS.quality.map((item) => item.key), ["audit", "health"]); });
