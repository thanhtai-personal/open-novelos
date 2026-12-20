import { CloudApiError } from "@/modules/workspace-sync/domain/cloud-api-error";
import {
  authenticatedApiRequest,
  clearAuthSession,
  loadAuthSession,
} from "@/modules/auth/infrastructure/auth.gateway";
import type {
  CloudSession,
  CloudSnapshot,
  CloudRecordPage,
  ResourceExplorerPage,
  ResourceExplorerPageInput,
  CloudBrowseRecordType,
  CloudWorkspaceSummary,
  WorkspaceAssignableAuthor,
  WorkspaceSyncRecord,
  WorkspaceOwnerTransferRequest,
  WorkspaceRecordVersionHistory,
  WorkspaceRecordVersionSnapshot,
  VersionedSyncRecordType,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { CloudTimelinePage, CloudTimelineDetail } from "@/modules/cloud-workspace/domain/cloud-chapter-timeline";
import type { StoryGraphView } from "@/modules/studio/domain/studio.types";
import {
  encodeSyncPayloadChunks,
  shouldChunkSyncPayload,
  shouldRetrySyncUpload,
} from "@/modules/workspace-sync/domain/sync-upload-chunks.mjs";
import {
  storyGraphUploadBatches,
  storyGraphViewMeta,
} from "@/modules/workspace-sync/domain/story-graph-upload.mjs";

const DIRECT_SYNC_PAYLOAD_MAX_BYTES = 80_000;
const SYNC_CHUNK_BYTES = 48_000;
const SYNC_CHUNK_MAX_ATTEMPTS = 3;

export function loadCloudSession(): CloudSession | null {
  return loadAuthSession();
}

export function clearCloudSession(): void {
  clearAuthSession();
}

export async function listCloudWorkspaces(): Promise<CloudWorkspaceSummary[]> {
  return authenticatedCloudRequest<CloudWorkspaceSummary[]>(
    "/workspaces/cloud",
  );
}

export async function listAdminCloudWorkspaces(): Promise<
  CloudWorkspaceSummary[]
> {
  return authenticatedCloudRequest<CloudWorkspaceSummary[]>(
    "/workspaces/cloud/admin-registry",
  );
}

export async function createCloudWorkspace(input: {
  name: string;
  slug: string;
  syncId?: string;
}): Promise<CloudWorkspaceSummary> {
  return authenticatedCloudRequest<CloudWorkspaceSummary>("/workspaces/cloud", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function claimLegacyCloudWorkspace(
  projectRef: string,
  ownerUserId: string,
): Promise<CloudWorkspaceSummary> {
  return authenticatedCloudRequest<CloudWorkspaceSummary>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/claim`,
    { method: "POST", body: JSON.stringify({ ownerUserId }) },
  );
}

export async function listWorkspaceAssignableAuthors(): Promise<
  WorkspaceAssignableAuthor[]
> {
  return authenticatedCloudRequest<WorkspaceAssignableAuthor[]>(
    "/workspaces/cloud/assignable-authors",
  );
}

export async function requestWorkspaceOwnerTransfer(
  projectRef: string,
  requestedOwnerUserId: string,
): Promise<{ status: "PENDING"; projectId: string }> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/owner-transfer-requests`,
    { method: "POST", body: JSON.stringify({ requestedOwnerUserId }) },
  );
}

export async function listWorkspaceOwnerTransferRequests(): Promise<
  WorkspaceOwnerTransferRequest[]
> {
  return authenticatedCloudRequest("/workspaces/cloud/owner-transfer-requests");
}

export async function listAdminWorkspaceOwnerTransferRequests(): Promise<
  WorkspaceOwnerTransferRequest[]
> {
  return authenticatedCloudRequest(
    "/workspaces/cloud/admin-owner-transfer-requests",
  );
}

export async function decideWorkspaceOwnerTransfer(
  requestId: string,
  decision: "APPROVE" | "REJECT",
): Promise<{ id: string; status: "APPROVED" | "REJECTED" }> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/owner-transfer-requests/${encodeURIComponent(requestId)}/decision`,
    { method: "POST", body: JSON.stringify({ decision }) },
  );
}

export async function getCloudManifest(projectRef: string): Promise<CloudSnapshot> {
  const manifest = await authenticatedCloudRequest<CloudSnapshot>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/manifest?includeDeleted=true`,
  );
  if (!manifest?.project || !Array.isArray(manifest.records)) {
    throw new CloudApiError({
      code: "CLOUD_MANIFEST_UNAVAILABLE",
      message: "Cloud project manifest is unavailable.",
      status: 502,
    });
  }
  return manifest;
}

export async function getCloudSnapshot(
  projectRef: string,
): Promise<CloudSnapshot> {
  const snapshot = await authenticatedCloudRequest<CloudSnapshot | null>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/snapshot`,
  );
  if (!snapshot?.project || !Array.isArray(snapshot.records)) {
    throw new CloudApiError({
      code: "CLOUD_SNAPSHOT_UNAVAILABLE",
      message: "Cloud project snapshot is unavailable.",
      status: 502,
    });
  }
  return snapshot;
}

/** Only metadata for a bounded page; unlike /snapshot this does not load manuscript bodies. */
export async function getCloudRecordIndex(projectRef: string): Promise<CloudRecordPage> {
  return authenticatedCloudRequest<CloudRecordPage>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/record-index`,
  );
}

export async function getCloudResourceExplorerPage(
  projectRef: string,
  input: ResourceExplorerPageInput,
): Promise<ResourceExplorerPage> {
  const params = new URLSearchParams({
    view: input.view,
    page: String(input.page),
    pageSize: String(input.pageSize),
  });
  if (input.q) params.set("q", input.q);
  if (input.recordType) params.set("recordType", input.recordType);
  if (input.category) params.set("category", input.category);
  if (input.status) params.set("status", input.status);
  if (input.tag) params.set("tag", input.tag);
  if (input.format) params.set("format", input.format);
  if (input.scope) params.set("scope", input.scope);
  if (input.group) params.set("group", input.group);
  if (input.sort) params.set("sort", input.sort);
  if (input.selectedSyncId) params.set("selectedSyncId", input.selectedSyncId);
  return authenticatedCloudRequest<ResourceExplorerPage>(
    "/workspaces/cloud/" + encodeURIComponent(projectRef) + "/resource-explorer?" + params.toString(),
  );
}

export async function getCloudRecordStats(projectRef: string): Promise<{
  totalRecords: number;
  groups: Array<{ recordType: CloudBrowseRecordType; count: number }>;
}> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/record-stats`,
  );
}

export async function listCloudRecordPage(
  projectRef: string,
  input: { recordType: CloudBrowseRecordType; subtype?: string; status?: string; tag?: string; sceneType?: string; q?: string; limit?: number; cursor?: string | null; sort?: "chapter-asc" | "chapter-desc"; branch?: "RAW" },
): Promise<CloudRecordPage> {
  const params = new URLSearchParams({
    recordType: input.recordType,
    limit: String(input.limit ?? 10),
  });
  if (input.subtype) params.set("subtype", input.subtype);
  if (input.status) params.set("status", input.status);
  if (input.tag) params.set("tag", input.tag);
  if (input.sceneType) params.set("sceneType", input.sceneType);
  if (input.q?.trim()) params.set("q", input.q.trim());
  if (input.cursor) params.set("cursor", input.cursor);
  if (input.sort) params.set("sort", input.sort);
  if (input.branch) params.set("branch", input.branch);
  return authenticatedCloudRequest<CloudRecordPage>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records?${params.toString()}`,
  );
}

/** An exact owner read; branch must not silently fall back to another manuscript branch. */
export async function findCloudDocumentBySource(
  projectRef: string,
  sourceRef: string,
): Promise<{ recordType: "DOCUMENT"; syncId: string; cloudId: string; title: string; sourceRef: string } | null> {
  const params = new URLSearchParams({ sourceRef });
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/by-source?${params.toString()}`,
  );
}

export async function getCloudRecordDetail(
  projectRef: string,
  recordType: CloudBrowseRecordType,
  syncId: string,
  branch: "CURRENT" | "RAW" | "EDIT" | "APPROVED" | "PUBLIC" | "WORKING" = "CURRENT",
): Promise<WorkspaceSyncRecord> {
  const params = new URLSearchParams({ branch });
  return authenticatedCloudRequest<WorkspaceSyncRecord>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/${encodeURIComponent(recordType)}/${encodeURIComponent(syncId)}?${params.toString()}`,
  );
}

export async function getCloudTimelinePage(projectRef: string, before: number | null = null): Promise<CloudTimelinePage> {
  const params = new URLSearchParams({ limit: "40" });
  if (before !== null) params.set("before", String(before));
  return authenticatedCloudRequest<CloudTimelinePage>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/chapter-timeline?${params.toString()}`,
  );
}

export async function getCloudTimelineDetail(projectRef: string, chapter: number): Promise<CloudTimelineDetail> {
  return authenticatedCloudRequest<CloudTimelineDetail>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/chapter-timeline/${chapter}`,
  );
}

export async function listCloudRecordVersions(
  projectRef: string,
  recordType: VersionedSyncRecordType,
  syncId: string,
): Promise<WorkspaceRecordVersionHistory> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/${recordType}/${encodeURIComponent(syncId)}/versions`,
  );
}

export async function getCloudRecordVersion(
  projectRef: string,
  recordType: VersionedSyncRecordType,
  syncId: string,
  versionId: string,
): Promise<WorkspaceRecordVersionSnapshot> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/${recordType}/${encodeURIComponent(syncId)}/versions/${encodeURIComponent(versionId)}`,
  );
}

/** Only the active snapshot identity is needed to decide whether to sync. */
export async function getCloudStoryGraphMetadata(
  projectRef: string,
): Promise<{ snapshotId: string; contentHash: string } | null> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/story-graph/metadata`,
  );
}

export type CloudStoryGraphPage = {
  snapshotId: string | null;
  contentHash: string | null;
  nodes: StoryGraphView["nodes"];
  edges: StoryGraphView["edges"];
  nextCursor: string | null;
};

/** At most 50 persisted graph nodes. No workspace or full graph snapshot. */
export async function getCloudStoryGraphPage(
  projectRef: string,
  kind: "outline" | "chapter" | "foreshadow",
  cursor: string | null = null,
  snapshotId: string | null = null,
): Promise<CloudStoryGraphPage> {
  const params = new URLSearchParams({ kind, limit: "30" });
  if (cursor) params.set("cursor", cursor);
  if (snapshotId) params.set("snapshotId", snapshotId);
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/story-graph/page?${params.toString()}`,
  );
}

export async function getCloudStoryGraph(
  projectRef: string,
): Promise<StoryGraphView | null> {
  return authenticatedCloudRequest<StoryGraphView | null>(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/story-graph`,
  );
}

export async function uploadCloudStoryGraph(
  projectRef: string,
  graph: StoryGraphView,
  contentHash: string,
  options: { expectedActiveSnapshotId?: string | null } = {},
): Promise<{
  changed: boolean;
  snapshotId: string;
  nodeCount: number;
  edgeCount: number;
  outlineGraphSync?: { synced: boolean; code?: string; warning?: string };
}> {
  const prefix = `/workspaces/cloud/${encodeURIComponent(projectRef)}/story-graph/snapshots`;
  const begun = await authenticatedCloudRequest<{
    snapshotId: string;
    status: string;
    nodeCount: number;
    edgeCount: number;
  }>(prefix, {
    method: "POST",
    body: JSON.stringify({
      schemaVersion: graph.schemaVersion,
      generatedAt: graph.generatedAt,
      knowledgeVersion: null,
      contentHash,
      expectedNodeCount: graph.nodes.length,
      // Relations are stored on graph nodes; visual edges are derived on read.
      expectedEdgeCount: 0,
      viewMeta: storyGraphViewMeta(graph),
    }),
  });

  if (begun.status === "ACTIVE") {
    return {
      changed: false,
      snapshotId: begun.snapshotId,
      nodeCount: begun.nodeCount,
      edgeCount: begun.edgeCount,
    };
  }

  const batches = storyGraphUploadBatches(graph);
  for (const nodes of batches.nodes) {
    await authenticatedCloudRequest(
      `${prefix}/${encodeURIComponent(begun.snapshotId)}/nodes`,
      { method: "POST", body: JSON.stringify({ nodes }) },
    );
  }
  const activated = await authenticatedCloudRequest<{
    snapshotId: string;
    nodeCount: number;
    edgeCount: number;
    outlineGraphSync?: { synced: boolean; code?: string; warning?: string };
  }>(`${prefix}/${encodeURIComponent(begun.snapshotId)}/finalize`, {
    method: "POST",
    body: JSON.stringify({
      expectedActiveSnapshotId: options.expectedActiveSnapshotId ?? null,
    }),
  });
  return { changed: true, ...activated };
}

export async function upsertCloudRecord(
  projectRef: string,
  record: WorkspaceSyncRecord,
  expectedRevision?: number,
  options: { upgradeVersion?: boolean } = {},
): Promise<{
  syncId: string;
  cloudId: string;
  revision: number;
  versionId?: string;
  versionNumber?: number;
  contentHash: string;
  outlineGraphSync?: { synced: boolean; code?: string; warning?: string };
}> {
  const body = JSON.stringify({
    syncId: record.syncId,
    recordType: record.recordType,
    subtype: record.subtype,
    title: record.title,
    sourceRef: record.sourceRef,
    status: record.status,
    contentMd: record.contentMd,
    contentJson: record.contentJson,
    expectedRevision,
    upgradeVersion: options.upgradeVersion ?? false,
  });
  if (!shouldChunkSyncPayload(body, DIRECT_SYNC_PAYLOAD_MAX_BYTES)) {
    return authenticatedCloudRequest(
      `/workspaces/cloud/${encodeURIComponent(projectRef)}/records`,
      { method: "POST", body },
    );
  }

  const uploadId = crypto.randomUUID();
  const upload = await encodeSyncPayloadChunks(body, SYNC_CHUNK_BYTES);
  for (const [chunkIndex, chunkBase64] of upload.chunks.entries()) {
    await uploadSyncChunkWithRetry(projectRef, {
      uploadId,
      syncId: record.syncId,
      chunkIndex,
      totalChunks: upload.chunks.length,
      payloadHash: upload.payloadHash,
      chunkBase64,
    });
  }

  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/chunks/finalize`,
    {
      method: "POST",
      body: JSON.stringify({ uploadId, syncId: record.syncId }),
    },
  );
}

async function uploadSyncChunkWithRetry(
  projectRef: string,
  chunk: {
    uploadId: string;
    syncId: string;
    chunkIndex: number;
    totalChunks: number;
    payloadHash: string;
    chunkBase64: string;
  },
): Promise<void> {
  for (let attempt = 0; attempt < SYNC_CHUNK_MAX_ATTEMPTS; attempt += 1) {
    try {
      await authenticatedCloudRequest(
        `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/chunks`,
        { method: "POST", body: JSON.stringify(chunk) },
      );
      return;
    } catch (error) {
      const status = error instanceof CloudApiError ? error.status : 0;
      if (!shouldRetrySyncUpload(status, attempt, SYNC_CHUNK_MAX_ATTEMPTS)) {
        throw error;
      }
      await new Promise((resolve) => setTimeout(resolve, 250 * 2 ** attempt));
    }
  }
}

export async function deleteCloudRecord(
  projectRef: string,
  record: Pick<WorkspaceSyncRecord, "syncId" | "recordType">,
  expectedRevision?: number,
): Promise<Record<string, unknown>> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/records/delete`,
    {
      method: "POST",
      body: JSON.stringify({
        syncId: record.syncId,
        recordType: record.recordType,
        expectedRevision,
      }),
    },
  );
}

export async function commitCloudSync(
  projectRef: string,
  changedCount: number,
): Promise<Record<string, unknown>> {
  return authenticatedCloudRequest(
    `/workspaces/cloud/${encodeURIComponent(projectRef)}/commit`,
    {
      method: "POST",
      body: JSON.stringify({ changedCount }),
    },
  );
}

export async function authenticatedCloudRequest<T>(
  pathname: string,
  init: RequestInit = {},
  retry = true,
): Promise<T> {
  try {
    return await authenticatedApiRequest<T>(pathname, init, retry);
  } catch (error) {
    if (error instanceof CloudApiError) throw error;
    const status =
      typeof error === "object" && error && "status" in error
        ? Number(error.status)
        : 0;
    throw new CloudApiError({
      code:
        typeof error === 'object' && error && 'code' in error && typeof error.code === 'string'
          ? error.code
          : undefined,
      message:
        error instanceof Error ? error.message : "NovelOS Cloud request failed",
      status,
    });
  }
}
