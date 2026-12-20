import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { cloudTabNeedsWorkspaceSnapshot } from "../../cloud-workspace/domain/cloud-studio-capabilities.mjs";

const cloudStudio = await readFile(
  new URL("../../cloud-workspace/presentation/components/CloudStudioContent.tsx", import.meta.url), "utf8",
);
const manager = await readFile(
  new URL("../presentation/components/CloudApprovedPublicationManager.tsx", import.meta.url), "utf8",
);
const panel = await readFile(
  new URL("../presentation/components/PublicStoryPublicationPanel.tsx", import.meta.url), "utf8",
);

test("PERF-02 Cloud Publishing never requests a full workspace snapshot on entry", () => {
  assert.equal(cloudTabNeedsWorkspaceSnapshot("publishing"), false);
  assert.match(cloudStudio, /cloudPaged=\{cloud\.dataSource === "cloud"\}/u);
  assert.match(cloudStudio, /cloud\.dataSource === "local" \? publicChaptersFromCloudRecords\(cloud\.tabRecords\) : undefined/u);
});

test("PERF-02 Cloud Publishing uses bounded approved metadata and retains local publication", () => {
  assert.match(manager, /approvedChapterPageQuery\(/u);
  assert.match(manager, /listApprovedChapterPage\(/u);
  assert.doesNotMatch(manager, /getCloudSnapshot|cloudWorkspaceSnapshotQuery|content_md/u);
  assert.match(panel, /cloudPaged\s*\?/u);
  assert.match(panel, /ChapterPublicationManager publication=\{publication\}/u);
});
