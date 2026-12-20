import assert from "node:assert/strict";
import test from "node:test";
import { validateAnalyticsCustomRange, analyticsRangeKey } from "./admin-analytics-range.mjs";

test("custom range requires two valid calendar dates in ascending order", () => {
  assert.equal(validateAnalyticsCustomRange("", ""), "missing");
  assert.equal(validateAnalyticsCustomRange("2026-02-01", ""), "missing");
  assert.equal(validateAnalyticsCustomRange("2026-02-30", "2026-03-01"), "invalid");
  assert.equal(validateAnalyticsCustomRange("2026-11-10", "2026-11-01"), "reverse");
  assert.equal(validateAnalyticsCustomRange("2026-10-01", "2026-10-31"), null);
  assert.equal(validateAnalyticsCustomRange("2024-02-29", "2024-03-01"), null);
});

test("range identity changes with preset and custom date edits", () => {
  assert.equal(analyticsRangeKey(30, "", ""), "days:30");
  assert.notEqual(analyticsRangeKey("custom", "2026-10-01", "2026-10-14"), analyticsRangeKey("custom", "2026-10-01", "2026-10-15"));
  assert.notEqual(analyticsRangeKey(7, "", ""), analyticsRangeKey(30, "", ""));
});
