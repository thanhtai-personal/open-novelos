import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const source = await readFile(new URL("./CloudStoryGraphView.tsx", import.meta.url), "utf8");
const drawerSource = await readFile(new URL("../../../studio/presentation/components/StoryGraphNodeDrawer.tsx", import.meta.url), "utf8");
const reviewPageSource = await readFile(new URL("../../../reviews/presentation/pages/ReviewInboxPage.tsx", import.meta.url), "utf8");

test("Cloud outline list and graph select nodes and open the detail drawer", () => {
  assert.match(source, /interactive\s/u);
  assert.match(source, /onSelect=\{selectNode\}/u);
  assert.match(source, /selectedId=\{selectedNodeId\}/u);
  assert.match(source, /<StoryGraphNodeDrawer/u);
  assert.match(source, /readOnly=\{!canEditCloudGraph \|\| \(selectedNode !== null && !selectedNodeIsManual\)\}/u);
});

test("foreshadowing opens as a list and can switch to the causal graph", () => {
  assert.match(source, /\[foreshadowDisplayMode, setForeshadowDisplayMode\] = useState<"list" \| "graph">\("list"\)/u);
  assert.match(source, /tab === "foreshadowing"[\s\S]*?<GraphViewModeSwitch mode=\{foreshadowDisplayMode\} onChange=\{setForeshadowDisplayMode\}/u);
  assert.match(source, /tab === "foreshadowing" && foreshadowDisplayMode === "list"[\s\S]*?<CloudForeshadowList/u);
});

test("Cloud outline exposes a document editor backed by the Cloud record channel", () => {
  assert.match(source, /<CloudRecordEditor/u);
  assert.match(source, /cloudEditor/u);
  assert.match(source, /Chỉnh sửa nội dung dàn ý/u);
});

test("outline, chapter plans, and foreshadowing all expose their Cloud Markdown editors", () => {
  assert.match(source, /cloudGraphRecordEditorCopy\(tab, t\)/u);
  assert.match(source, /Chỉnh sửa nội dung kế hoạch chương/u);
  assert.match(source, /Chỉnh sửa nội dung phục bút/u);
  assert.match(source, /chapterListMode=\{tab === "plans"\}/u);
  assert.match(source, /onCreate=\{canEditCloudGraph \? cloud\.cloudEditor\.createRecord : undefined\}/u);
});

test("Cloud graph structure has a Cloud-only editor and never edits document projections", () => {
  assert.match(source, /mutateGraph=\{canEditCloudGraph \? cloud\.mutateCloudStoryGraph : undefined\}/u);
  assert.match(source, /manualNodeIds\.has\(selectedNode\.id\)/u);
  assert.match(source, /Thêm \$\{copy\.nodeLabel\}/u);
  assert.match(source, /Switch the data source to Cloud/u);
  assert.doesNotMatch(source, /Nâng version đồ thị/u);
  assert.doesNotMatch(source, /upgradeCloudStoryGraph/u);
  assert.match(source, /Node\/cạnh thủ công được lưu vào đồ thị Cloud đang active/u);
});

test("outline records without valid semantic units are marked for repair instead of masquerading as semantic graphs", () => {
  assert.match(source, /requiresStructure/u);
  assert.match(source, /legacy outline\(s\).*valid semantic structure/iu);
  assert.match(source, /repair its outline units/iu);
});

test("pending proposal details link directly to the selected review in the author inbox", () => {
  assert.match(source, /onOpenReview=\{onOpenReview\}/u);
  assert.match(drawerSource, /onOpenReview\(reviewId\)/u);
  assert.match(drawerSource, /Mở đề xuất trong hộp duyệt/u);
  assert.match(reviewPageSource, /useReviewInbox\(projectId, initialSelectedId\)/u);
});

test("story graph drawer portals above the workspace shell while retaining its callbacks", () => {
  assert.match(drawerSource, /createPortal\(/u);
  assert.match(drawerSource, /setPortalTarget\(document\.body\)/u);
  assert.match(drawerSource, /fixed inset-0 z-\[80\]/u);
  assert.match(drawerSource, /reload: \(\) => Promise<unknown>/u);
  assert.match(drawerSource, /onClose: \(\) => void/u);
});

const chapterListSource = await readFile(new URL("./CloudChapterListManager.tsx", import.meta.url), "utf8");

test("selecting a Cloud chapter from the chapter list opens that exact chapter in the editor", () => {
  assert.ok(source.includes('onOpenChapter={(documentId) => { cloud.select(documentId); onSelectTab("editor", documentId); }}'));
  assert.ok(chapterListSource.includes("onOpenChapter: (documentId: string) => void"));
  assert.ok(chapterListSource.includes("onClick={() => onOpenChapter(chapter.documentId)}"));
  assert.ok(chapterListSource.includes("Mở trình soạn thảo Chương"));
});
