import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { percentile, summarize } from "./workspace-api-benchmark.mjs";

test("nearest-rank percentiles handle sparse samples deterministically", () => {
  assert.equal(percentile([20, 10, 30, 40, 50], 95), 50);
  assert.equal(percentile([20, 10, 30, 40, 50], 50), 30);
  assert.equal(percentile([], 95), null);
});
test("summary measures response headers, total and payload independently", () => {
  assert.deepEqual(summarize([
    { ttfbMs: 10, totalMs: 30, bytes: 100 },
    { ttfbMs: 20, totalMs: 60, bytes: 200 },
  ]), { count: 2, p50TtfbMs: 10, p95TtfbMs: 20, p95TotalMs: 60, p95PayloadBytes: 200 });
});
test("browse migration covers true nullable composite keyset and exact source", () => {
  const migration = readFileSync(new URL("../../database/migrations/147_workspace_record_browse_indexes.sql", import.meta.url), "utf8");
  assert.match(migration, /timeline_chapter_number asc nulls last, sync_id asc/u);
  assert.match(migration, /timeline_chapter_number desc nulls last, sync_id asc/u);
  assert.match(migration, /metadata_json ->> 'sourcePath'/u);
  assert.match(migration, /idx_story_skills_browse_active_id/u);
  assert.doesNotMatch(migration, /drop\s+(table|index)/iu);
});
