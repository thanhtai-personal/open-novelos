import assert from "node:assert/strict";
import test from "node:test";
import { runSyntheticBenchmark, COUNTS } from "./workspace-synthetic-benchmark.mjs";

test("PERF-04 fixture covers empty, page edges, 1500 and 10000 synthetic rows", () => {
  const report = runSyntheticBenchmark();
  assert.deepEqual(report.rows.map(({ count }) => count), COUNTS);
  assert.equal(report.samples, 11);
  assert.equal(report.payloadChars, 1024);
  assert.match(report.label, /OFFLINE SYNTHETIC/u);
});

test("PERF-04 bounds 30-node page independent of project size and never emits prose", () => {
  const report = runSyntheticBenchmark();
  const [empty, thirty, thirtyOne, many, huge] = report.rows;
  assert.ok(empty.graphPageBytes < thirty.graphPageBytes);
  assert.equal(thirty.graphPageBytes, thirtyOne.graphPageBytes);
  assert.equal(thirty.graphPageBytes, many.graphPageBytes);
  assert.equal(thirty.graphPageBytes, huge.graphPageBytes);
  for (const value of report.rows.filter(({ count }) => count > 0)) {
    assert.ok(value.manifestBytes < value.fullBytes);
    assert.ok(value.metadataRatio < 0.5);
  }
});

test("PERF-04 timings are observational only; don't impose machine-specific thresholds", () => {
  for (const row of runSyntheticBenchmark().rows) {
    assert.ok(row.coldMs.p95Ms >= 0);
    assert.ok(row.warmMs.p95Ms >= 0);
  }
});
