const activeRuns = new Set();

export async function withWorkspaceSyncLock(
  key,
  operation,
  lockManager = globalThis.navigator?.locks ?? null,
) {
  if (activeRuns.has(key)) throw alreadyRunningError();
  activeRuns.add(key);
  try {
    if (!lockManager?.request) return await operation();
    return await lockManager.request(
      `novelos-workspace-sync:${key}`,
      { ifAvailable: true, mode: "exclusive" },
      async (lock) => {
        if (!lock) throw alreadyRunningError();
        return operation();
      },
    );
  } finally {
    activeRuns.delete(key);
  }
}

function alreadyRunningError() {
  return new Error(
    "WORKSPACE_SYNC_ALREADY_RUNNING: Đang có một lượt Sync khác cho Local Workspace và Cloud project này.",
  );
}
