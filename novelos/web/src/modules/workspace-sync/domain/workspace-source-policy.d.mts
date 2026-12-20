export const DEFAULT_WORKSPACE_SOURCE_PREFERENCE: "cloud";
export function resolveWorkspaceDataSource(input: {
  preference?: "local" | "cloud";
  localWorkspaceReady: boolean;
  localContentAvailable?: boolean;
  cloudContentAvailable?: boolean;
}): "local" | "cloud";
export function shouldLoadCloudWorkspaceContent(input?: {
  preference?: "local" | "cloud";
  localRestoreComplete?: boolean;
  localWorkspaceReady?: boolean;
  localContentResolved?: boolean;
  localContentAvailable?: boolean;
}): boolean;
