import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const localStudio = await readFile(
  new URL("../../studio/presentation/components/StudioTabContent.tsx", import.meta.url),
  "utf8",
);
const cloudStudio = await readFile(
  new URL("../../cloud-workspace/presentation/components/CloudStudioContent.tsx", import.meta.url),
  "utf8",
);
const inbox = await readFile(new URL("./pages/ReviewInboxPage.tsx", import.meta.url), "utf8");
const inboxHook = await readFile(new URL("./hooks/useReviewInbox.ts", import.meta.url), "utf8");
const detailPanel = await readFile(new URL("./components/ReviewDetailPanel.tsx", import.meta.url), "utf8");

test("Local Studio resolves pending GPT reviews through its linked Cloud project ID", () => {
  assert.match(localStudio, /reviewCloudProjectId\(data\.cloudSync\.remoteProjectId\)/u);
  assert.match(localStudio, /localSyncStatus=\{data\.cloudSync\}/u);
  assert.doesNotMatch(localStudio, /<ReviewInboxPage projectId=\{data\.project\.id\}/u);
});

test("Cloud Studio renders the Cloud review inbox instead of a Local-only permission card", () => {
  assert.match(cloudStudio, /capability\.kind === "cloud-review"[\s\S]*?<ReviewInboxPage[\s\S]*?projectId=\{cloud\.project\.id\}/u);
});

test("review inbox compares connected Local source with Cloud current and GPT proposal", () => {
  assert.match(inbox, /Đề xuất GPT được tải từ đám mây/u);
  assert.match(inbox, /localSyncStatus\.unsyncedCount/u);
  assert.match(detailPanel, /Bản cục bộ so với nội dung hiện tại trên đám mây/u);
  assert.match(inboxHook, /loadLocalReviewSource\(projectId!, detailQuery\.data!\.targetId\)/u);
  assert.match(inbox, /localSource=\{review\.localSource\}/u);
  assert.match(detailPanel, /Local source vs current Cloud content/u);
  assert.match(detailPanel, /Local source vs GPT proposal/u);
});

test("review mutations invalidate every cache that can render the activated version", () => {
  assert.match(inboxHook, /workspaceSyncQueryKeys\.all/u);
  assert.match(inboxHook, /cloudWorkspaceQueryKeys\.all/u);
  assert.match(inboxHook, /studioQueryKeys\.all/u);
  assert.match(
    inboxHook,
    /Promise\.all\(\[[\s\S]*reviewQueryKeys\.all[\s\S]*workspaceSyncQueryKeys\.all[\s\S]*cloudWorkspaceQueryKeys\.all[\s\S]*studioQueryKeys\.all[\s\S]*\]\)/u,
  );
});
