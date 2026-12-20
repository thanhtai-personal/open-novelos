import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const file = (path) => readFile(new URL(path, import.meta.url), "utf8");
const [workspace, cloudShell, projectDrawer, projectTopBar, cloudEditor, cloudPage, cloudController,
  disclosure, focusHook, localEditor, projectNav, tools, review, versions] = await Promise.all([
  file("./WorkspaceShell.tsx"), file("../../../cloud-workspace/presentation/components/CloudStudioShell.tsx"),
  file("./shell/StudioMobileDrawer.tsx"), file("./shell/StudioTopBar.tsx"),
  file("../../../cloud-workspace/presentation/components/CloudRecordEditor.tsx"),
  file("../../../cloud-workspace/presentation/pages/CloudWorkspacePage.tsx"),
  file("../../../cloud-workspace/presentation/hooks/useCloudWorkspaceController.ts"),
  file("./NavigationDisclosure.tsx"), file("../../../../shared/presentation/hooks/useNavigationDialogFocus.ts"),
  file("../../../authoring/presentation/pages/AuthorEditorTab.tsx"),
  file("./shell/StudioNavigation.tsx"), file("./ProjectToolsDirectory.tsx"),
  file("../../../reviews/presentation/pages/ReviewInboxPage.tsx"),
  file("../../../authoring/presentation/components/ChapterVersionsDrawer.tsx"),
]);
test("project and global mobile headers stay within viewport and expose menu trigger", () => {
  for (const shell of [workspace, cloudShell, projectTopBar]) {
    assert.match(shell, /max-w-\[100vw\] overflow-hidden border-b/u);
    assert.match(shell, /aria-label=\{t\("Mở điều hướng"/u);
    assert.match(shell, /lg:hidden/u);
  }
  for (const drawer of [workspace, projectDrawer]) {
    assert.match(drawer, /h-\[100dvh\] w-screen max-w-\[100vw\]/u);
    assert.match(drawer, /overflow-x-hidden overflow-y-auto overscroll-contain/u);
    assert.match(drawer, /safe-area-inset-bottom/u);
    assert.match(drawer, /ref=\{dialogRef\}/u);
    assert.match(drawer, /data-navigation-close/u);
  }
});
test("keyboard focus cannot enter hidden menu or collapsed disclosures", () => {
  assert.match(workspace, /inert=\{!navigation\.presence\.visible\}/u);
  assert.match(projectDrawer, /inert=\{!presence\.visible\}/u);
  assert.match(disclosure, /inert=\{!presence\.visible\}/u);
  assert.match(focusHook, /event\.key !== "Tab"/u);
  assert.match(focusHook, /event\.shiftKey/u);
  assert.match(focusHook, /opener\?\.isConnected/u);
  assert.match(focusHook, /opener\.focus\(\)/u);
});
test("Cloud tab and source navigation protects unfinished manuscript", () => {
  assert.match(cloudPage, /cloud\.dirty \|\| newRecordDraftDirty/u);
  assert.match(cloudPage, /Bỏ thay đổi chưa lưu/u);
  assert.match(cloudPage, /if \(cloud\.saving\)/u);
  assert.match(cloudEditor, /confirmDiscard\(/u);
  assert.match(cloudController, /if \(shouldRefreshCloudDraft\(base, key, draft\)\) setDraft\(body\)/u);
  assert.match(cloudController, /if \(shouldRefreshCloudDraft\(base, key, cloudDraft\)\) setCloudDraft\(body\)/u);
  assert.match(cloudEditor, /aria-controls=\{contextOpen \? contextId : undefined\}/u);
});
test("writer remains optional, with protected editing and explicit approval/publishing", () => {
  assert.match(localEditor, /<AuthorChapterEditor/u);
  assert.match(localEditor, /onSave=\{\(\) => void author\.saveNow\(\)\}/u);
  assert.match(cloudEditor, /<AuthorChapterEditor/u);
  assert.match(cloudEditor, /rawReviewOnly/u);
  assert.match(cloudEditor, /onSave=\{\(\) => \{ if \(!rawReviewOnly && !chapterReadOnly\) void cloud\.save\(\); \}\}/u);
  assert.match(cloudEditor, /disabled=\{cloud\.saving \|\| rawReviewOnly \|\| chapterReadOnly\}/u);
  assert.match(cloudEditor, /renderLinkedContext && !focusMode/u);
  assert.match(projectNav, /labelVi: "Công cụ nâng cao"/u);
  assert.match(tools, /onClick=\{\(\) => onSelectTab\(item\.tab\)\}/u);
  assert.match(review, /window\.confirm/u);
  assert.match(versions, /window\.confirm/u);
});
