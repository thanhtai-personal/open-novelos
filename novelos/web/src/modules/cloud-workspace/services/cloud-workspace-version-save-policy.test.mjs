import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const service = readFileSync(
  new URL("./cloud-workspace.service.ts", import.meta.url),
  "utf8",
);
const saveHook = readFileSync(
  new URL("../presentation/hooks/useCloudWorkspaceRecordSave.ts", import.meta.url),
  "utf8",
);
const controller = readFileSync(
  new URL("../presentation/hooks/useCloudWorkspaceController.ts", import.meta.url),
  "utf8",
);

test("Cloud record saves keep version upgrades explicit", () => {
  assert.match(service, /options: \{ upgradeVersion\?: boolean \} = \{\}/);
  assert.match(service, /persistThenCommitCloudMutation\([\s\S]*cloudWorkspaceApi\.upsertRecord\([\s\S]*options,/);
  assert.match(saveHook, /!shouldPersistCloudRecordEdit\(selected, draft, options\)/);
  assert.match(saveHook, /if \(dataSource === \"local\"\)/);
  assert.match(saveHook, /if \(options\.upgradeVersion \|\| options\.startAuthorWorking\)/);
  assert.doesNotMatch(saveHook, /syncLocalSaveToCloud/);
  assert.match(saveHook, /cloudWorkspaceService\.saveRecord\(input\.projectId, edited, \{[\s\S]*?upgradeVersion: options\.upgradeVersion/u);
});

test("Cloud record deletion uses the expected revision and commits the Cloud mutation", () => {
  assert.match(service, /async deleteRecord\([\s\S]*cloudWorkspaceApi\.deleteRecord\([\s\S]*record\.revision/);
  assert.match(service, /persistThenCommitCloudMutation\([\s\S]*cloudWorkspaceApi\.commit\(projectId, 1\)/);
  assert.match(saveHook, /async function deleteRecord\([\s\S]*dataSource !== "cloud"/);
  assert.match(saveHook, /mutation\.commitError/);
  assert.match(saveHook, /const \{ record, commitError \} = await cloudWorkspaceService\.createRecord/);
});

test("partial commit warnings survive automatic selection changes", () => {
  assert.match(saveHook, /const \[commitWarning, setCommitWarning\] = useState\(""\)/u);
  assert.match(saveHook, /setCommitWarning\(t\(/u);
  assert.match(controller, /commitWarning: recordSave\.commitWarning/u);
  assert.match(controller, /commitWarning: cloudRecordSave\.commitWarning/u);
  assert.doesNotMatch(controller, /setCommitWarning\(""\)[\s\S]*?\[selected\?\.syncId\]/u);
});

test("discarding a conflicted draft uses the successful refreshed Cloud snapshot", () => {
  assert.match(saveHook, /const refreshed = await input\.refreshSnapshot\(\)/u);
  assert.match(saveHook, /if \(refreshed\.error\) throw refreshed\.error/u);
  assert.match(saveHook, /refreshed\.data\.records\.find/u);
  assert.match(saveHook, /if \(!latest\)[\s\S]*?Your draft is preserved/u);
});

test("delete revision conflicts enter the same safe refresh flow as edits", () => {
  assert.match(saveHook, /async function deleteRecord[\s\S]*?isCloudSyncConflict\(cause\)[\s\S]*?captureCloudConflict\(selected\)/u);
});
