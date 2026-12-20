import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { isManagedUserOnPage, formatPendingIdentity } from "./admin-users-ux-policy.mjs";

const base = new URL("./", import.meta.url);
const panel = await readFile(new URL("components/AdminUserAccessPanel.tsx", base), "utf8");
const hook = await readFile(new URL("hooks/useAdminUserAccess.ts", base), "utf8");
const pending = await readFile(new URL("components/PendingAuthorRequests.tsx", base), "utf8");
const list = await readFile(new URL("components/ManagedUsersList.tsx", base), "utf8");
const drawer = await readFile(new URL("components/CreateTestUserDrawer.tsx", base), "utf8");

test("pending first, account list second; test account form is a secondary dialog", () => {
  assert.match(panel, /useState<"pending" \| "users">\("pending"\)/u);
  assert.match(panel, /<PendingAuthorRequests/u);
  assert.match(panel, /<ManagedUsersList/u);
  assert.match(panel, /<CreateTestUserDrawer/u);
  assert.match(drawer, /role="dialog"/u);
  assert.match(drawer, /onKeyDown/u);
  assert.match(drawer, /autoComplete="new-password"/u);
});

test("pending entries are not limited by currently loaded user page", () => {
  assert.equal(isManagedUserOnPage("u2", [{ id: "u1" }]), false);
  assert.equal(formatPendingIdentity({ id: "u2", userId: "u2" }, undefined), "u2");
  assert.match(pending, /requests\.filter/u);
  assert.match(pending, /request\.userId/u);
});

test("roles require named confirmation, prevent changing current admin and show server pagination scope", () => {
  assert.match(list, /currentUserId/u);
  assert.match(list, /window\.confirm/u);
  assert.match(list, /onChange/u);
  assert.match(list, /current page|trang hiện tại/u);
  assert.match(list, /access\.totalPages/u);
});

test("hook prevents duplicate mutation and stale paginated responses", () => {
  assert.match(hook, /inFlight\.current/u);
  assert.match(hook, /loadSequence\.current/u);
  assert.match(hook, /requestId !== loadSequence\.current/u);
  assert.match(hook, /setLoading/u);
  assert.match(hook, /setError/u);
});
