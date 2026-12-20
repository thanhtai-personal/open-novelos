import { createStorageProviderRegistry } from "@story-markdown/storage-provider-registry.mjs";
import type {
  StorageProviderSyncAdapter,
  StorageProviderRegistry,
} from "@story-markdown/storage-provider-registry.mjs";
import type {
  GithubSyncDirection,
  GithubSyncPreview,
} from "@/modules/github-sync/domain/github-sync.types";
import {
  previewGithubSync,
  runGithubSync,
} from "@/modules/github-sync/services/github-sync.service";
import type {
  SyncDirection,
  SyncExecutionProgress,
  SyncPreparation,
} from "@/modules/workspace-sync/domain/workspace-sync.types";
import type { LocalWorkspace } from "@/modules/workspace-sync/api/local-workspace.api";
import { executePreparedSync } from "@/modules/workspace-sync/services/sync-execution.service";
import { prepareWorkspaceSync } from "@/modules/workspace-sync/services/workspace-sync-prepare.service";
import { STORAGE_PROVIDER_DEFINITIONS } from "@/modules/storage-providers/domain/storage-provider-definitions";
import type {
  NotionSyncDirection,
  NotionSyncPreview,
} from "@/modules/notion-sync/domain/notion-sync.types";
import {
  previewNotionSync,
  runNotionSync,
} from "@/modules/notion-sync/services/notion-sync.service";

type LocalCloudPreviewInput = {
  workspace: LocalWorkspace;
  projectId: string;
  direction: SyncDirection;
  force?: boolean;
};

type LocalCloudExecuteInput = {
  workspace: LocalWorkspace;
  preparation: SyncPreparation;
  onProgress?: (progress: SyncExecutionProgress) => void;
  options?: {
    localSaveSourceRefs?: string[];
    includeStoryGraph?: boolean;
    upgradeVersion?: boolean;
    revalidateBeforeExecute?: boolean;
  };
};

type GithubPreviewInput = {
  projectId: string;
  direction: GithubSyncDirection;
};

type GithubExecuteInput = {
  projectId: string;
  preview: GithubSyncPreview;
};

type NotionPreviewInput = {
  projectId: string;
  direction: NotionSyncDirection;
};

type NotionExecuteInput = {
  projectId: string;
  preview: NotionSyncPreview;
};

const syncAdapters = {
  "local-cloud": {
    id: "local-cloud",
    sourceProviderId: "local",
    targetProviderId: "cloud",
    preview: ({ workspace, projectId, direction, force }: LocalCloudPreviewInput) =>
      prepareWorkspaceSync(workspace, projectId, direction, force),
    execute: ({ workspace, preparation, onProgress, options }: LocalCloudExecuteInput) =>
      executePreparedSync(workspace, preparation, onProgress, options),
  },
  "cloud-github": {
    id: "cloud-github",
    sourceProviderId: "cloud",
    targetProviderId: "github",
    preview: ({ projectId, direction }: GithubPreviewInput) =>
      previewGithubSync(projectId, direction),
    execute: ({ projectId, preview }: GithubExecuteInput) =>
      runGithubSync(projectId, preview.direction),
  },
  "cloud-notion": {
    id: "cloud-notion",
    sourceProviderId: "cloud",
    targetProviderId: "notion",
    preview: ({ projectId, direction }: NotionPreviewInput) =>
      previewNotionSync(projectId, direction),
    execute: ({ projectId, preview }: NotionExecuteInput) =>
      runNotionSync(projectId, preview.direction),
  },
} satisfies Record<string, StorageProviderSyncAdapter>;

export type WorkspaceStorageSyncAdapters = typeof syncAdapters;

export const workspaceStorageProviderRegistry: StorageProviderRegistry<WorkspaceStorageSyncAdapters> =
  createStorageProviderRegistry({
    providers: STORAGE_PROVIDER_DEFINITIONS,
    adapters: syncAdapters,
  });

export function getWorkspaceStorageSyncAdapter<TKey extends keyof WorkspaceStorageSyncAdapters>(
  id: TKey,
): WorkspaceStorageSyncAdapters[TKey] {
  const adapter = workspaceStorageProviderRegistry.getAdapter(id);
  if (!adapter) throw new Error(`Storage sync adapter is not registered: ${String(id)}`);
  return adapter as WorkspaceStorageSyncAdapters[TKey];
}
