export interface WorkspaceSyncLockManager {
  request<T>(
    name: string,
    options: { ifAvailable: true; mode: "exclusive" },
    callback: (lock: unknown | null) => Promise<T>,
  ): Promise<T>;
}

export function withWorkspaceSyncLock<T>(
  key: string,
  operation: () => Promise<T>,
  lockManager?: WorkspaceSyncLockManager | null,
): Promise<T>;
