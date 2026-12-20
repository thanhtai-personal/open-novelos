import assert from "node:assert/strict";
import test from "node:test";
import { normalizeAiUsagePercent } from "./ai-usage-percent.mjs";

test("normalizes AI usage percentage into the 0-100 integer range", () => {
  assert.equal(normalizeAiUsagePercent(-4), 0);
  assert.equal(normalizeAiUsagePercent(42.6), 43);
  assert.equal(normalizeAiUsagePercent(150), 100);
  assert.equal(normalizeAiUsagePercent("25"), 25);
  assert.equal(normalizeAiUsagePercent(Number.NaN), 0);
});
