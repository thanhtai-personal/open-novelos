export function persistThenCommitCloudMutation<TPersisted, TCommitted>(
  persist: () => Promise<TPersisted>,
  commit: () => Promise<TCommitted>,
): Promise<{
  persisted: TPersisted;
  committed: TCommitted | null;
  commitError: string | null;
}>;
