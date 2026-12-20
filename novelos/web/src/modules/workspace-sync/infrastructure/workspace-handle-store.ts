import { ensureDirectoryReadWritePermission } from "@/modules/workspace-sync/domain/workspace-permission.mjs";
import {
  readActiveLocalWorkspace,
  rememberActiveLocalWorkspace,
  type ActiveLocalWorkspace,
} from "@/modules/workspace-sync/domain/local-workspace-memory.mjs";
import type { PersistedSyncOutcome } from "@/modules/workspace-sync/domain/workspace-sync-persistence.mjs";

const DB_NAME = "novelos-local-workspaces";
const DB_VERSION = 1;
const STORE_NAME = "handles";

type StoredHandle = {
  workspaceId: string;
  name: string;
  handle: FileSystemDirectoryHandle;
  savedAt: string;
  remoteProjectId?: string;
  lastSyncAt?: string;
  lastSyncState?: PersistedSyncOutcome["lastSyncState"];
  lastSyncCompleted?: number;
  lastSyncConflictCount?: number;
  lastSyncPartialCount?: number;
};

export function supportsLocalWorkspace(): boolean {
  return (
    typeof window !== "undefined" &&
    window.isSecureContext &&
    typeof window.showDirectoryPicker === "function"
  );
}

export async function chooseLocalDirectory(): Promise<FileSystemDirectoryHandle> {
  if (!window.showDirectoryPicker) {
    throw new Error("Browser này chưa hỗ trợ chọn thư mục Local Workspace.");
  }
  return window.showDirectoryPicker({
    id: "novelos-workspace",
    mode: "readwrite",
  });
}

export async function ensureReadWritePermission(
  handle: FileSystemDirectoryHandle,
  request = true,
): Promise<boolean> {
  return ensureDirectoryReadWritePermission(handle, request);
}

export async function saveWorkspaceHandle(
  workspaceId: string,
  name: string,
  handle: FileSystemDirectoryHandle,
): Promise<void> {
  const db = await openDatabase();
  const savedAt = new Date().toISOString();
  const existing = await requestPromise<StoredHandle | undefined>(
    db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(workspaceId),
  );
  await transactionPromise(db, "readwrite", (store) =>
    store.put({
      ...existing,
      workspaceId,
      name,
      handle,
      savedAt,
    } satisfies StoredHandle),
  );
  db.close();
  if (typeof window !== "undefined") {
    rememberActiveLocalWorkspace(window.localStorage, { workspaceId, name, savedAt });
  }
}

export function loadActiveWorkspaceMetadata(): ActiveLocalWorkspace | null {
  return typeof window === "undefined"
    ? null
    : readActiveLocalWorkspace(window.localStorage);
}

export async function rememberWorkspaceCloudProject(
  workspaceId: string,
  remoteProjectId: string,
): Promise<void> {
  const db = await openDatabase();
  const store = db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME);
  const existing = await requestPromise<StoredHandle | undefined>(store.get(workspaceId));
  if (existing) {
    await transactionPromise(db, "readwrite", (writeStore) =>
      writeStore.put({ ...existing, remoteProjectId }),
    );
  }
  db.close();
}

export async function rememberWorkspaceSyncOutcome(
  workspaceId: string,
  outcome: PersistedSyncOutcome,
): Promise<void> {
  const db = await openDatabase();
  const existing = await requestPromise<StoredHandle | undefined>(
    db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(workspaceId),
  );
  if (existing) {
    await transactionPromise(db, "readwrite", (store) =>
      store.put({ ...existing, ...outcome }),
    );
  }
  db.close();
}

export async function loadWorkspaceHandle(
  workspaceId: string,
): Promise<FileSystemDirectoryHandle | null> {
  const db = await openDatabase();
  const row = await requestPromise<StoredHandle | undefined>(
    db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).get(workspaceId),
  );
  db.close();
  return row?.handle ?? null;
}

export async function listRecentWorkspaceHandles(): Promise<
  Array<Omit<StoredHandle, "handle">>
> {
  const db = await openDatabase();
  const rows = await requestPromise<StoredHandle[]>(
    db.transaction(STORE_NAME, "readonly").objectStore(STORE_NAME).getAll(),
  );
  db.close();
  return rows
    .sort((left, right) => right.savedAt.localeCompare(left.savedAt))
    .map(({ handle: _handle, ...row }) => row);
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "workspaceId" });
      }
    };
    request.onerror = () => reject(request.error ?? new Error("Không mở được IndexedDB."));
    request.onsuccess = () => resolve(request.result);
  });
}

function requestPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB request failed."));
  });
}

function transactionPromise(
  db: IDBDatabase,
  mode: IDBTransactionMode,
  operation: (store: IDBObjectStore) => IDBRequest,
): Promise<void> {
  return new Promise((resolve, reject) => {
    const transaction = db.transaction(STORE_NAME, mode);
    operation(transaction.objectStore(STORE_NAME));
    transaction.oncomplete = () => resolve();
    transaction.onerror = () =>
      reject(transaction.error ?? new Error("IndexedDB transaction failed."));
  });
}
