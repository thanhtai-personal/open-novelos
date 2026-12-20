import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const panel = readFileSync(
  new URL("../presentation/components/CloudRecordVersionPanel.tsx", import.meta.url),
  "utf8",
);
const editor = readFileSync(
  new URL("../presentation/components/CloudRecordEditor.tsx", import.meta.url),
  "utf8",
);
const activation = readFileSync(
  new URL("../presentation/hooks/useCloudRecordVersionActivation.ts", import.meta.url),
  "utf8",
);

test("restoring a Cloud release forks a new working version and never performs Local sync", () => {
  assert.match(activation, /workspaceRecordVersionService\.forkReleaseAsWorking/);
  assert.doesNotMatch(panel, /syncLocalSaveToCloud|writeLocalRecord|saveDraft/);
  assert.match(editor, /canMutateCloud=\{cloud\.dataSource === \"cloud\" && !rawReviewOnly\}/);
  assert.match(panel, /if \(!canMutateCloud \|\| !selected \|\| selected\.isActive \|\| !canForkRelease\)/);
  assert.match(activation, /workspaceSyncQueryKeys\.all/);
  assert.match(activation, /cloudWorkspaceQueryKeys\.all/);
});
