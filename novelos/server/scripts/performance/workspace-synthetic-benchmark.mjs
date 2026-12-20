import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { performance } from "node:perf_hooks";
import { pathToFileURL } from "node:url";

// PERF-04 synthetic QA ONLY. No Supabase, HTTP, project data or credentials.
export const COUNTS = [0, 30, 31, 1500, 10000];
export const PAYLOAD_CHARS = 1024;
export const SAMPLES = 11;

function percentile(values, rank) {
  if (!values.length) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.ceil(sorted.length * rank / 100) - 1];
}

function syntheticRows(count) {
  return Array.from({ length: count }, (_, i) => {
    const id = `qa-${String(i).padStart(7, "0")}`;
    const chapter = (i % 7) + 1;
    return {
      syncId: id, recordType: "DOCUMENT", subtype: "CHAPTER",
      title: `Synthetic QA chapter ${i}`,
      sourceRef: `manuscript/drafts/${id}.md`,
      revision: 1, status: "APPROVED", deleted: false,
      contentMd: `# Chapter ${chapter}\n${"x".repeat(PAYLOAD_CHARS)}`,
      contentJson: { scope: "synthetic", chapterNumber: chapter },
    };
  });
}

function canonicalMetadata(rows) {
  return rows.map(({ contentMd, contentJson, ...rest }) => ({
    ...rest,
    // This is only a synthetic hashing cost model, NOT NovelOS canonical hash.
    contentHash: createHash("sha256")
      .update(JSON.stringify({ ...rest, contentMd, contentJson }), "utf8")
      .digest("hex"),
    contentMd: "", contentJson: null,
  }));
}

function samples(fn) {
  const elapsed = [];
  for (let i = -1; i < SAMPLES; i++) {
    const start = performance.now();
    fn();
    if (i >= 0) elapsed.push(performance.now() - start);
  }
  return {
    p50Ms: +percentile(elapsed, 50).toFixed(3),
    p95Ms: +percentile(elapsed, 95).toFixed(3),
  };
}

export function runSyntheticBenchmark() {
  const rows = [];
  for (const count of COUNTS) {
    const full = syntheticRows(count);
    const metadata = canonicalMetadata(full);
    const fullBytes = Buffer.byteLength(JSON.stringify({ records: full }));
    const manifestBytes = Buffer.byteLength(JSON.stringify({ records: metadata }));
    const graphPageBytes = Buffer.byteLength(JSON.stringify({ nodes: metadata.slice(0, 30) }));
    const coldMs = samples(() => JSON.stringify({ records: canonicalMetadata(full) }));
    const warmMs = samples(() => JSON.stringify({ records: metadata }));
    const fullSerializationMs = samples(() => JSON.stringify({ records: full }));
    if (count) {
      assert.ok(manifestBytes < fullBytes, "Metadata must be smaller than a full Snapshot");
      assert.ok(graphPageBytes <= manifestBytes + 100, "Graph page must remain bounded");
    }
    assert.ok(metadata.every((row) => row.contentMd === "" && row.contentJson === null));
    rows.push({
      count, fullBytes, manifestBytes, graphPageBytes,
      metadataRatio: count ? +(manifestBytes / fullBytes).toFixed(4) : null,
      coldMs, warmMs, fullSerializationMs,
    });
  }
  return {
    label: "OFFLINE SYNTHETIC NODE BENCHMARK (NOT NOVELOS PRODUCTION)",
    samples: SAMPLES, payloadChars: PAYLOAD_CHARS,
    nodeVersion: process.version, rows,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  console.log(JSON.stringify(runSyntheticBenchmark(), null, 2));
}
