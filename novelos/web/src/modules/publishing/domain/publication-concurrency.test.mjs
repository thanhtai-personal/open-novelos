import assert from "node:assert/strict";
import test from "node:test";
import { runWithConcurrency } from "./publication-concurrency.mjs";

test("runs no more than the configured concurrency", async () => {
  let active = 0;
  let maxActive = 0;
  const completed = [];

  await runWithConcurrency([1, 2, 3, 4, 5, 6], 3, async (value) => {
    active += 1;
    maxActive = Math.max(maxActive, active);
    await new Promise((resolve) => setTimeout(resolve, 5));
    completed.push(value);
    active -= 1;
    return value;
  });

  assert.equal(maxActive, 3);
  assert.equal(completed.length, 6);
});

test("stops with an error when any worker fails", async () => {
  await assert.rejects(
    () => runWithConcurrency([1, 2, 3], 2, async (value) => {
      if (value === 2) throw new Error("boom");
      return value;
    }),
    /boom/,
  );
});
