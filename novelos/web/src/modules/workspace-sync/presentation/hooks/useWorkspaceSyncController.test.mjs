import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./useWorkspaceSyncController.ts", import.meta.url), "utf8");

test("opening Source & Sync does not download the full Cloud snapshot", () => {
  assert.doesNotMatch(source, /cloudWorkspaceSnapshotQuery/u);
  assert.doesNotMatch(source, /cloudSnapshotQuery/u);
});
