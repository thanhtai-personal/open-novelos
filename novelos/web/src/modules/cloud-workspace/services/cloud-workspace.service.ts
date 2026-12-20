import type { WorkspaceSyncRecord } from "@/modules/workspace-sync/domain/workspace-sync.types";
import { cloudWorkspaceApi } from "@/modules/workspace-sync/api/cloud-workspace.api";
import type { StoryGraphMutation } from "@/modules/studio/domain/story-graph-editor.types";
import { applyCloudStoryGraphMutation, emptyCloudStoryGraph } from "@/modules/cloud-workspace/domain/cloud-story-graph-edit.mjs";
import { buildNewCloudRecord } from "@/modules/cloud-workspace/domain/cloud-record-create.mjs";
import { persistThenCommitCloudMutation } from "@/modules/cloud-workspace/domain/cloud-record-mutation.mjs";

export const cloudWorkspaceService = {
  snapshot(projectId: string) {
    return cloudWorkspaceApi.snapshot(projectId);
  },

  recordPage: cloudWorkspaceApi.recordPage,
  recordStats: cloudWorkspaceApi.recordStats,
  recordIndex: cloudWorkspaceApi.recordIndex,
  resourceExplorerPage: cloudWorkspaceApi.resourceExplorerPage,
  recordDetail: cloudWorkspaceApi.recordDetail,
  findDocumentBySource: cloudWorkspaceApi.findDocumentBySource,

  timelinePage(projectId: string, before: number | null = null) {
    return cloudWorkspaceApi.timelinePage(projectId, before);
  },

  timelineDetail(projectId: string, chapter: number) {
    return cloudWorkspaceApi.timelineDetail(projectId, chapter);
  },

  storyGraphPage: cloudWorkspaceApi.storyGraphPage,

  storyGraphMetadata: cloudWorkspaceApi.storyGraphMetadata,

  storyGraph(projectId: string) {
    return cloudWorkspaceApi.storyGraph(projectId);
  },

  async mutateStoryGraph(projectId: string, expectedSnapshotId: string | null, mutation: StoryGraphMutation) {
    const current = await cloudWorkspaceApi.storyGraph(projectId);
    if ((current?.snapshotId ?? null) !== expectedSnapshotId) {
      throw new Error("CLOUD_GRAPH_CHANGED_REFRESH_BEFORE_EDIT");
    }
    const next = applyCloudStoryGraphMutation(current ?? emptyCloudStoryGraph(), mutation);
    const contentHash = await cloudGraphContentHash(next);
    await cloudWorkspaceApi.uploadStoryGraph(projectId, next, contentHash);
    return {
      ok: true as const,
      action: mutation.action,
      sourceFile: "Cloud story graph snapshot",
      knowledgeVersion: null,
    };
  },

  async saveRecord(
    projectId: string,
    record: WorkspaceSyncRecord,
    options: { upgradeVersion?: boolean } = {},
  ) {
    return persistThenCommitCloudMutation(
      () => cloudWorkspaceApi.upsertRecord(
        projectId,
        record,
        record.revision,
        options,
      ),
      () => cloudWorkspaceApi.commit(projectId, 1),
    );
  },

  async createRecord(projectId: string, tab: string, title: string, body: string, existingRecords: WorkspaceSyncRecord[]) {
    const record = await buildNewCloudRecord(tab, title, body, existingRecords);
    const result = await this.saveRecord(projectId, record);
    return { record, commitError: result.commitError };
  },

  async deleteRecord(projectId: string, record: WorkspaceSyncRecord) {
    if (
      typeof record.revision !== "number" ||
      !Number.isInteger(record.revision) ||
      record.revision < 1
    ) {
      throw new Error("CLOUD_RECORD_REVISION_MISSING");
    }
    return persistThenCommitCloudMutation(
      () => cloudWorkspaceApi.deleteRecord(
        projectId,
        record,
        record.revision,
      ),
      () => cloudWorkspaceApi.commit(projectId, 1),
    );
  },
};

async function cloudGraphContentHash(graph: Awaited<ReturnType<typeof cloudWorkspaceApi.storyGraph>>) {
  if (!graph) throw new Error("CLOUD_GRAPH_NOT_FOUND");
  const hashInput = JSON.stringify({
    ...graph,
    contentHash: undefined,
    snapshotId: undefined,
    versionNumber: undefined,
    versionKind: undefined,
  });
  const digest = await globalThis.crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(hashInput),
  );
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
