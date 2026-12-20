export async function persistThenCommitCloudMutation(persist, commit) {
  const persisted = await persist();
  try {
    return {
      persisted,
      committed: await commit(),
      commitError: null,
    };
  } catch (cause) {
    return {
      persisted,
      committed: null,
      commitError: cause instanceof Error ? cause.message : String(cause),
    };
  }
}
