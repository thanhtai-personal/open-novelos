import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { canLeaveCloudEditorState } from "./cloud-editor-navigation.mjs";

const editorSource = await readFile(
  new URL("../presentation/components/CloudRecordEditor.tsx", import.meta.url),
  "utf8",
);
const editorStateSource = await readFile(
  new URL("../presentation/hooks/useCloudRecordEditorState.ts", import.meta.url),
  "utf8",
);
const controllerSource = await readFile(
  new URL("../presentation/hooks/useCloudWorkspaceController.ts", import.meta.url),
  "utf8",
);
const pageSource = await readFile(
  new URL("../presentation/pages/CloudWorkspacePage.tsx", import.meta.url),
  "utf8",
);
const studioContentSource = await readFile(
  new URL("../presentation/components/CloudStudioContent.tsx", import.meta.url),
  "utf8",
);
const graphViewSource = await readFile(
  new URL("../presentation/components/CloudStoryGraphView.tsx", import.meta.url),
  "utf8",
);
const cloudQuerySource = await readFile(
  new URL("../queries/cloud-workspace.queries.ts", import.meta.url),
  "utf8",
);
const graphStateSource = await readFile(
  new URL("../presentation/hooks/useCloudStoryGraphState.ts", import.meta.url),
  "utf8",
);


test("clean editors switch without asking to discard", () => {
  let prompted = false;
  assert.equal(canLeaveCloudEditorState({
    dirty: false,
    confirmDiscard: () => { prompted = true; return false; },
  }), true);
  assert.equal(prompted, false);
});

test("dirty editors remain in place when the author declines discard", () => {
  assert.equal(canLeaveCloudEditorState({
    dirty: true,
    confirmDiscard: () => false,
  }), false);
});

test("dirty editors can switch only after the author confirms discard", () => {
  assert.equal(canLeaveCloudEditorState({
    dirty: true,
    confirmDiscard: () => true,
  }), true);
});

test("Cloud record selection goes through the unsaved-edit guard", () => {
  assert.match(editorSource, /canLeaveCloudEditorState/u);
  assert.match(editorSource, /onClick=\{\(\) => selectRecord\(record\.syncId\)\}/u);
  assert.match(editorSource, /disabled=\{cloud\.saving\}[^>]*aria-label/u);
});

test("new-record fields cannot change while their create request is saving", () => {
  assert.match(editorSource, /value=\{newTitle\}[\s\S]*?disabled=\{cloud\.saving\}/u);
  assert.match(editorSource, /value=\{newBody\}[\s\S]*?disabled=\{cloud\.saving\}/u);
});

test("new-record draft dirty state reaches the page-level navigation guard", () => {
  assert.match(editorStateSource, /onUnsavedChange\?\.\(newRecordDirty \|\| recordDirty\)/u);
  assert.match(studioContentSource, /onUnsavedChange=\{onUnsavedChange\}/u);
  assert.match(graphViewSource, /onUnsavedChange=\{onUnsavedChange\}/u);
  assert.match(pageSource, /cloud\.dirty \|\| newRecordDraftDirty/u);
});

test("workspace navigation dirty state includes the Cloud-only graph Markdown editor", () => {
  assert.match(controllerSource, /isCloudRecordEditDirty\(cloudSelected, cloudDraft\)/u);
  assert.match(controllerSource, /saving: recordSave\.saving \|\| cloudRecordSave\.saving/u);
  assert.match(pageSource, /if \(cloud\.saving\)/u);
});

test("Cloud SPA tab transitions revalidate project data only after the cache is stale", () => {
  assert.match(controllerSource, /previousCloudRoute\.current = routeKey/u);
  assert.match(controllerSource, /\[projectId, queryClient, session\?\.userId, tab\]/u);
  assert.match(controllerSource, /cloudWorkspaceQueryKeys\.snapshot\(userId, projectId\)/u);
  assert.match(controllerSource, /cloudWorkspaceQueryKeys\.storyGraph\(userId, projectId\)/u);
  assert.match(controllerSource, /dataUpdatedAt/u);
  assert.match(controllerSource, /CLOUD_SNAPSHOT_STALE_TIME_MS/u);
  assert.match(controllerSource, /invalidateQueries\(\{\s*queryKey: reviewQueryKeys\.list\(projectId, "OUTLINE_LIFECYCLE"\)/u);
  assert.match(controllerSource, /invalidateQueries\(\{\s*queryKey: workspaceSyncQueryKeys\.cloudWorkspaces\(userId\)/u);
  assert.match(controllerSource, /if \(previous === null \|\| previous === routeKey\) return/u);
});

test("remounting Cloud routes reuses fresh snapshot and graph while reviews remain eager", () => {
  assert.equal((cloudQuerySource.match(/refetchOnMount: true/gu) ?? []).length, 2);
  assert.doesNotMatch(cloudQuerySource, /refetchOnMount: "always"/u);
  assert.match(graphStateSource, /refetchOnMount: "always"/u);
});
