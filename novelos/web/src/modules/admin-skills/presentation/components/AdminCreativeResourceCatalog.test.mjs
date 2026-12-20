import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const [catalog, hook, gateway, page] = await Promise.all([
  readFile(new URL("./AdminCreativeResourceCatalog.tsx", import.meta.url), "utf8"),
  readFile(new URL("../hooks/useAdminCreativeResources.ts", import.meta.url), "utf8"),
  readFile(new URL("../../infrastructure/admin-creative-resource.gateway.ts", import.meta.url), "utf8"),
  readFile(new URL("../pages/SkillLibraryPage.tsx", import.meta.url), "utf8"),
]);

test("admin creative resources exclude private author and project ideas", () => {
  assert.doesNotMatch(catalog, /IdeaProjectAssignment|Lightbulb|type === "IDEA"/u);
  assert.doesNotMatch(hook, /reassignAdminIdeaProject|listAdminCloudWorkspaces|reassignProject/u);
  assert.doesNotMatch(gateway, /story-resources\/ideas|reassignAdminIdeaProject/u);
  assert.doesNotMatch(page, /id: "ideas"|type="IDEA"/u);
});
