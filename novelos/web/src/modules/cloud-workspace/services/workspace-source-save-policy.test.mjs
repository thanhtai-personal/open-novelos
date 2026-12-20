import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = readFileSync(
  new URL("../presentation/hooks/useCloudWorkspaceRecordSave.ts", import.meta.url),
  "utf8",
);

test("record save writes only the currently selected source", () => {
  assert.match(source, /if \(dataSource === \"local\"\)/);
  assert.doesNotMatch(source, /saveLocalFirst/);
  assert.doesNotMatch(source, /syncLocalSaveToCloud/);
  assert.match(source, /cloudWorkspaceService\.saveRecord/);
});
