import assert from "node:assert/strict";
import test from "node:test";
const { resolveCloudLocalAccess } = await import(
  new URL("./cloud-local-access-policy.mjs", import.meta.url)
);

test("an active Local workspace opens Sync without requesting folder access", () => {
  assert.equal(resolveCloudLocalAccess({ activeWorkspace: true }), "OPEN_SYNC");
});

test("a remembered handle restores the same folder instead of opening the directory picker", () => {
  assert.equal(resolveCloudLocalAccess({ rememberedWorkspace: true }), "RESTORE_SAVED");
  assert.equal(
    resolveCloudLocalAccess({
      rememberedWorkspace: true,
      restoreIssueCode: "PERMISSION_REQUIRED",
    }),
    "RESTORE_SAVED",
  );
});

test("the directory picker is used only when there is no reusable saved handle", () => {
  assert.equal(resolveCloudLocalAccess({}), "CHOOSE_FOLDER");
  assert.equal(
    resolveCloudLocalAccess({
      rememberedWorkspace: true,
      restoreIssueCode: "HANDLE_MISSING",
    }),
    "CHOOSE_FOLDER",
  );
});
