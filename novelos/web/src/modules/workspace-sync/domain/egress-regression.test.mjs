import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const localSaveSource = await readFile(
  new URL("../services/local-save-cloud-sync.service.ts", import.meta.url),
  "utf8",
);
const historySource = await readFile(
  new URL("../../authoring/presentation/hooks/useAuthorDocumentVersionHistory.ts", import.meta.url),
  "utf8",
);
const querySource = await readFile(
  new URL("../../cloud-workspace/queries/cloud-workspace.queries.ts", import.meta.url),
  "utf8",
);
const controllerSource = await readFile(
  new URL("../../cloud-workspace/presentation/hooks/useCloudWorkspaceController.ts", import.meta.url),
  "utf8",
);

test("local autosave reuses its fresh preview instead of downloading a second snapshot", () => {
  assert.match(localSaveSource, /revalidateBeforeExecute:\s*false/u);
});

test("author version history is lazy until its drawer opens", () => {
  assert.match(historySource, /enabled:\s*Boolean\(open\s*&&\s*remoteProjectId\s*&&\s*sourceRef\)/u);
  assert.match(historySource, /enabled:\s*Boolean\(open\s*&&\s*remoteProjectId\s*&&\s*record\)/u);
});

test("fresh workspace queries are reused across component remounts", () => {
  assert.doesNotMatch(querySource, /refetchOnMount:\s*["']always["']/u);
  assert.match(controllerSource, /dataUpdatedAt/u);
  assert.match(controllerSource, /CLOUD_SNAPSHOT_STALE_TIME_MS/u);
});
