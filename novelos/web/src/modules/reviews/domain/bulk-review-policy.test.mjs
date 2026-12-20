import test from "node:test";
import assert from "node:assert/strict";
import { splitBulkReviewRows } from "./bulk-review-policy.mjs";

test("bulk approval includes every pending review and tracks stale items", () => {
  const result = splitBulkReviewRows([
    { id: "fresh", status: "PENDING_REVIEW", stale: false },
    { id: "stale", status: "PENDING_REVIEW", stale: true },
    { id: "approved", status: "APPROVED", stale: false },
  ]);
  assert.deepEqual(result.eligible.map((row) => row.id), ["fresh", "stale"]);
  assert.deepEqual(result.stale.map((row) => row.id), ["stale"]);
  assert.deepEqual(result.other.map((row) => row.id), ["approved"]);
});
