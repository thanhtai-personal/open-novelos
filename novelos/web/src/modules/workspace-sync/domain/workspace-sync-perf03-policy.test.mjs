import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const read = (file) => readFile(new URL(file, import.meta.url), "utf8");

test("PERF-03 preview builds from manifest metadata, with no full snapshot or detail prefetch", async () => {
  const source = await read("../services/workspace-sync-prepare.service.ts");
  const preview = source.slice(source.indexOf("export async function prepareWorkspaceSync("),
    source.indexOf("/**\n * Load exactly one Cloud content body"));
  assert.match(preview, /buildSyncPlan\(/u);
  assert.doesNotMatch(preview, /cloudWorkspaceApi\.snapshot\(|hydrateSyncManifestRecords\(/u);
  assert.match(source, /await cloudWorkspaceApi\.manifest\(projectRef\)/u);
});

test("PERF-03 execution hydrates exact Cloud owner only immediately before Local write", async () => {
  const source = await read("../services/sync-execution.service.ts");
  assert.match(source, /const cloud = await hydrateCloudSyncItem\(projectId, item\)/u);
  assert.match(source, /if \(local\.contentHash !== cloud\.contentHash\)/u);
});

test("PERF-03 conflict resolver hydrates exactly the selected Cloud item", async () => {
  const preview = await read("../services/conflict-draft.service.ts");
  const resolution = await read("../services/conflict-resolution.service.ts");
  assert.match(preview, /hydrateCloudSyncItem\(projectId, item\)/u);
  assert.match(resolution, /hydrateCloudSyncItem\(preparation\.project\.id, item\)/u);
});

test("PERF-03 does not trigger a blanket full snapshot on 404 or stale hash", async () => {
  const source = await read("../services/workspace-sync-prepare.service.ts");
  const hydrate = await read("./sync-manifest-hydration.mjs");
  assert.match(source, /CLOUD_SYNC_MANIFEST_SERVER_UPGRADE_REQUIRED/u);
  assert.doesNotMatch(source, /cloudWorkspaceApi\.snapshot\(/u);
  assert.doesNotMatch(hydrate, /readFullSnapshot|\.snapshot\(/u);
  assert.match(hydrate, /CLOUD_MANIFEST_RECORD_CHANGED/u);
});
