import type { CloudWorkspaceSummary } from "@/modules/workspace-sync/domain/workspace-sync.types";

export type NotionSyncDirection = "CLOUD_TO_NOTION" | "NOTION_TO_CLOUD";

export type NotionConnectionStatus = {
  configured: boolean;
  connected: boolean;
  workspaceId: string | null;
  workspaceName: string | null;
  workspaceIcon: string | null;
  connectedAt: string | null;
};

export type NotionPageReference = {
  id: string;
  title: string;
  url: string | null;
  lastEditedAt: string | null;
};

export type NotionProjectBinding = {
  projectId: string;
  pageId: string;
  pageTitle: string;
  pageUrl: string | null;
  lastSyncedKnowledgeVersion: number | null;
  lastSyncedAt: string | null;
};

export type NotionBindingResponse = {
  project: CloudWorkspaceSummary;
  binding: NotionProjectBinding | null;
};

export type NotionSyncPreview = {
  direction: NotionSyncDirection;
  project: CloudWorkspaceSummary;
  pageTitle: string;
  pageUrl: string | null;
  knowledgeVersion: number;
  counts: Record<"CREATE" | "UPDATE" | "DELETE" | "NOOP" | "CONFLICT", number>;
  actions: Array<{
    action: "CREATE" | "UPDATE" | "DELETE" | "NOOP" | "CONFLICT";
    syncId: string;
    title: string;
  }>;
  conflicts: Array<{ syncId: string; reason: string }>;
  unmanagedPages: number;
};

export type NotionSyncResult = {
  status: "SYNCED" | "UP_TO_DATE";
  changedCount: number;
  counts: NotionSyncPreview["counts"];
};
