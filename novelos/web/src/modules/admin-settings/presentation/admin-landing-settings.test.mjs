import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const base = new URL("./", import.meta.url);
const [page, route, account, nav, policy, panel] = await Promise.all([
  readFile(new URL("pages/AdminLandingSettingsPage.tsx", base), "utf8"),
  readFile(new URL("../../../routes/admin.settings.landing.tsx", base), "utf8"),
  readFile(new URL("../../auth/presentation/pages/AccountSettingsPage.tsx", base), "utf8"),
  readFile(new URL("../../studio/presentation/components/WorkspaceNavigationTree.tsx", base), "utf8"),
  readFile(new URL("../../auth/domain/studio-access-policy.mjs", base), "utf8"),
  readFile(new URL("components/AdminLandingMusicPanel.tsx", base), "utf8"),
]);
test("landing configuration has an admin-only route and lives outside account", () => {
  assert.match(route, /createFileRoute\("\/admin\/settings\/landing"\)/u);
  assert.match(page, /AdminLandingMusicPanel/u);
  assert.match(page, /role === "admin"/u);
  assert.doesNotMatch(account, /<AdminLandingMusicPanel/u);
  assert.match(nav, /href="\/admin\/settings\/landing"/u);
  assert.match(nav, /active=\{active === "admin-landing"\}/u);
  assert.match(policy, /normalized\.startsWith\("\/admin\/"\)/u);
  assert.match(panel, /useAdminLandingMusic/u);
});
