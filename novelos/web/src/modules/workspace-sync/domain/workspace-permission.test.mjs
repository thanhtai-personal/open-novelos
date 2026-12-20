import test from "node:test";
import assert from "node:assert/strict";
import { ensureDirectoryReadWritePermission } from "./workspace-permission.mjs";

test("reuses a granted directory permission without opening a prompt", async () => {
  let requested = false;
  const granted = await ensureDirectoryReadWritePermission({
    queryPermission: async () => "granted",
    requestPermission: async () => {
      requested = true;
      return "granted";
    },
  });

  assert.equal(granted, true);
  assert.equal(requested, false);
});

test("silent restoration never requests permission when the browser returns prompt", async () => {
  let requested = false;
  const granted = await ensureDirectoryReadWritePermission(
    {
      queryPermission: async () => "prompt",
      requestPermission: async () => {
        requested = true;
        return "granted";
      },
    },
    false,
  );

  assert.equal(granted, false);
  assert.equal(requested, false);
});
