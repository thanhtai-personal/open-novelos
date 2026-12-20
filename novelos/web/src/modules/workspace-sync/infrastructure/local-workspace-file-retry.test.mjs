import assert from "node:assert/strict";
import test from "node:test";
import {
  isStaleFileSystemStateError,
  retryStaleFileSystemOperation,
} from "./local-workspace-file-retry.mjs";

test("reacquires filesystem state after Chromium InvalidStateError", async () => {
  let attempts = 0;

  const result = await retryStaleFileSystemOperation(async () => {
    attempts += 1;
    if (attempts === 1) {
      throw new DOMException(
        "An operation that depends on state cached in an interface object was made but the state had changed since it was read from disk.",
        "InvalidStateError",
      );
    }
    return "fresh";
  });

  assert.equal(result, "fresh");
  assert.equal(attempts, 2);
});

test("does not retry non-stale filesystem failures", async () => {
  let attempts = 0;

  await assert.rejects(
    retryStaleFileSystemOperation(async () => {
      attempts += 1;
      throw new DOMException("Permission denied", "NotAllowedError");
    }),
    { name: "NotAllowedError" },
  );

  assert.equal(attempts, 1);
});

test("stops after the bounded number of stale-state attempts", async () => {
  let attempts = 0;

  await assert.rejects(
    retryStaleFileSystemOperation(
      async () => {
        attempts += 1;
        throw new DOMException("Stale", "InvalidStateError");
      },
      { attempts: 2, wait: async () => undefined },
    ),
    { name: "InvalidStateError" },
  );

  assert.equal(attempts, 2);
});

test("recognizes stale state by DOMException name instead of browser message", () => {
  assert.equal(
    isStaleFileSystemStateError(
      new DOMException("Localized browser message", "InvalidStateError"),
    ),
    true,
  );
  assert.equal(isStaleFileSystemStateError(new Error("InvalidStateError")), false);
});
