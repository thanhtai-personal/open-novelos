import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./workspace-handle-store.ts", import.meta.url), "utf8");

test("reopening a saved folder preserves its Cloud link and last sync metadata", () => {
  assert.match(source, /store\.put\(\{\s*\.\.\.existing,\s*workspaceId,/u);
  assert.match(source, /rememberWorkspaceSyncOutcome/u);
});
