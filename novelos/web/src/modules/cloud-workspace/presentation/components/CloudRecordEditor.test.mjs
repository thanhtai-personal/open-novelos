import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./CloudRecordEditor.tsx", import.meta.url), "utf8");
const stateSource = await readFile(new URL("../hooks/useCloudRecordEditorState.ts", import.meta.url), "utf8");
const unitEditor = await readFile(new URL("./CloudOutlineUnitsEditor.tsx", import.meta.url), "utf8");
const versionPanel = await readFile(new URL("./CloudRecordVersionPanel.tsx", import.meta.url), "utf8");
const saveSource = await readFile(new URL("../hooks/useCloudWorkspaceRecordSave.ts", import.meta.url), "utf8");

test("Cloud ARC_OUTLINE editor saves semantic units with Markdown and blocks invalid units", () => {
  assert.match(source, /isCloudArcOutline/u);
  assert.match(source, /CloudOutlineUnitsEditor/u);
  assert.match(source, /contentJsonOverride: outlineContentJsonOverride/u);
  assert.match(source, /outlineUnitsResult\.units/u);
  assert.match(unitEditor, /Stable ID/u);
  assert.match(unitEditor, /Parent unit/u);
  assert.match(unitEditor, /Title/u);
  assert.match(unitEditor, /Summary/u);
  assert.match(unitEditor, /Remove unit/u);
});

test("Cloud ARC_OUTLINE editor lets authors assign and save semantic resolution", () => {
  assert.match(source, /resolutionLevelDraft/u);
  assert.match(stateSource, /macro_story_direction/u);
  assert.match(source, /graph depth and parentId do not determine L1–L7/u);
  assert.match(stateSource, /outlineResolutionMetadataOverride/u);
  assert.match(stateSource, /currentResolutionLevel <= 7/u);
});

test("outline unit changes participate in dirty and unsaved-navigation state", () => {
  assert.match(stateSource, /const recordDirty = cloudDirty \|\| outlineUnitsDirty/u);
  assert.match(source, /recordDirty \|\| newRecordDirty/u);
  assert.match(source, /!recordDirty \|\| cloud\.saving/u);
});

test("explicit release includes valid unsaved outline units and is disabled for invalid drafts", () => {
  assert.match(source, /onUpgrade=\{\(\) => cloud\.upgradeVersion\(\{ contentJsonOverride: outlineContentJsonOverride \}\)\}/u);
  assert.match(source, /disabled=\{cloud\.saving \|\| \(isCloudArcOutline && !outlineUnitsResult\.units\)\}/u);
  assert.match(versionPanel, /disabled=\{disabled\}/u);
});

test("the editor distinguishes in-place edits from creating a new version and viewing history", () => {
  assert.match(source, /Save current version/u);
  assert.match(versionPanel, /Create new version/u);
  assert.match(versionPanel, /Version history/u);
  assert.match(versionPanel, /including content that was previously approved/u);
});

test("chapter history identifies the current Raw, Approved, and Public branch pointers", () => {
  assert.match(versionPanel, /branchVersionIds/u);
  assert.match(versionPanel, /Raw hiện hành/u);
  assert.match(versionPanel, /Approved hiện hành/u);
  assert.match(versionPanel, /Public hiện hành/u);
});

test("saving an EDIT in the chapter editor uses EDIT RPC instead of legacy workspace sync", () => {
  assert.match(saveSource, /selected\.versionKind === "EDIT"/u);
  assert.match(saveSource, /storyPublicationApi\.getContentVersion/u);
  assert.match(saveSource, /storyPublicationApi\.saveEdit/u);
  assert.match(saveSource, /base\.updated_at/u);
  assert.match(saveSource, /refreshAfterCloudWrite\(selected, "save"\)/u);
  assert.match(source, /chapterReadOnly/u);
});

test("Cloud Raw-only chapters open for review without ordinary save promoting them", () => {
  assert.match(source, /rawReviewOnly/u);
  assert.match(source, /versionKind === "RAW"/u);
  assert.match(source, /disabled=\{cloud\.saving \|\| rawReviewOnly \|\| chapterReadOnly\}/u);
  assert.match(source, /if \(!rawReviewOnly && !chapterReadOnly\) void cloud\.save\(\)/u);
  assert.match(source, /rawReviewOnly && !cloud\.authorWorkingExists/u);
  assert.match(source, /startAuthorWorking: true/u);
  assert.match(source, /cloud\.save\(\{ startAuthorWorking: true \}\)/u);
});
