import assert from "node:assert/strict";
import test from "node:test";
import { hydrateSyncManifestRecords } from "./sync-manifest-hydration.mjs";

const record = {
  syncId: "one", recordType: "DOCUMENT", revision: 3,
  contentHash: "sha123", deleted: false, contentMd: "", contentJson: null,
};
test("NOOP and cloud-bound changes never fetch manuscript bodies", async () => {
  let reads = 0;
  const output = await hydrateSyncManifestRecords(
    [record], [{ action: "NOOP", cloud: record }],
    async () => { reads++; throw new Error("unexpected detail"); },
    async () => { throw new Error("unexpected full"); },
  );
  assert.equal(reads, 0);
  assert.deepEqual(output, [record]);
});
test("local write fetches only the selected document content", async () => {
  const body = { ...record, contentMd: "# Story" };
  const next = await hydrateSyncManifestRecords(
    [record], [{ action: "UPDATE_LOCAL", cloud: record }],
    async () => body,
    async () => { throw new Error("unexpected fallback"); },
  );
  assert.deepEqual(next, [body]);
});
test("hash mismatch fails closed rather than silently reading a full snapshot", async () => {
  await assert.rejects(
    hydrateSyncManifestRecords(
      [record], [{ action: "CONFLICT", cloud: record }],
      async () => ({ ...record, contentHash: "other" }),
    ),
    /CLOUD_MANIFEST_RECORD_CHANGED/u,
  );
});
test("deleted Cloud tombstones require no content reads", async () => {
  const deleted = { ...record, deleted: true };
  const next = await hydrateSyncManifestRecords(
    [deleted], [{ action: "CONFLICT", cloud: deleted }],
    async () => { throw new Error("should not fetch"); },
    async () => { throw new Error("should not fallback"); },
  );
  assert.deepEqual(next, [deleted]);
});

test("201 changed records are hydrated in bounded batches, not a giant snapshot", async () => {
  const rows = Array.from({ length: 201 }, (_, i) => ({
    ...record, syncId: `qa-${i}`, contentHash: `hash-${i}`,
  }));
  let active = 0;
  let maxActive = 0;
  let detailReads = 0;
  const output = await hydrateSyncManifestRecords(
    rows, rows.map((cloud) => ({ action: "UPDATE_LOCAL", cloud })),
    async (cloud) => {
      active += 1;
      detailReads += 1;
      maxActive = Math.max(maxActive, active);
      await Promise.resolve();
      active -= 1;
      return { ...cloud, contentMd: "# Synthetic fixture" };
    },
  );
  assert.equal(detailReads, 201);
  assert.ok(maxActive <= 8, `in-flight detail requests exceeded limit: ${maxActive}`);
  assert.equal(output.length, 201);
  assert.equal(output[200].contentMd, "# Synthetic fixture");
});

test("detail request failure does not silently fetch the full workspace", async () => {
  await assert.rejects(hydrateSyncManifestRecords(
    [record], [{ action: "CREATE_LOCAL", cloud: record }],
    async () => { throw new Error("QA_READ_FAILURE"); },
  ), /QA_READ_FAILURE/u);
});

test("PERF-04 10000 changed QA records never exceed eight in-flight detail reads", async () => {
  const rows = Array.from({ length: 10000 }, (_, i) => ({
    ...record, syncId: `qa-large-${i}`, contentHash: `qa-hash-${i}`,
  }));
  let active = 0, peak = 0, calls = 0;
  const output = await hydrateSyncManifestRecords(
    rows, rows.map((cloud) => ({ action: "CREATE_LOCAL", cloud })),
    async (cloud) => {
      active++;
      calls++;
      peak = Math.max(peak, active);
      await Promise.resolve();
      active--;
      return { ...cloud, contentMd: "# QA fixture only" };
    },
  );
  assert.equal(calls, rows.length);
  assert.ok(peak <= 8, `expected at most 8 in flight; got ${peak}`);
  assert.equal(output.length, rows.length);
  assert.equal(output.at(-1).contentMd, "# QA fixture only");
});
