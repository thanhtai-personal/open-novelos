export const DEFAULT_WORKSPACE_SOURCE_PREFERENCE = "cloud";

export function resolveWorkspaceDataSource({
  preference = DEFAULT_WORKSPACE_SOURCE_PREFERENCE,
  localWorkspaceReady,
  cloudContentAvailable = true,
}) {
  const localAvailable = Boolean(localWorkspaceReady);
  const cloudAvailable = Boolean(cloudContentAvailable);

  if (preference === "cloud") {
    if (cloudAvailable) return "cloud";
    if (localAvailable) return "local";
    return "cloud";
  }

  if (localAvailable) return "local";
  if (cloudAvailable) return "cloud";
  return "local";
}

export function shouldLoadCloudWorkspaceContent() {
  return true;
}
