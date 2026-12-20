export function resolveWorkspaceMode(state) {
  if (canPreviewWorkspaceSync(state)) {
    return {
      kind: "linked",
      localWorkspaceId: state.localWorkspaceId,
      cloudProjectId: state.cloudProjectId,
    };
  }
  if (state.localWorkspaceId && !state.cloudProjectId) {
    return { kind: "local", projectId: state.localWorkspaceId };
  }
  if (!state.localWorkspaceId && state.cloudProjectId) {
    return { kind: "cloud", projectId: state.cloudProjectId };
  }
  return null;
}

export function canPreviewWorkspaceSync(state) {
  return Boolean(
    state.localWorkspaceId &&
      state.cloudProjectId &&
      state.linkedCloudProjectId === state.cloudProjectId,
  );
}
