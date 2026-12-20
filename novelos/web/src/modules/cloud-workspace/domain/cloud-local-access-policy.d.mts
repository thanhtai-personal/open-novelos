import type { WorkspaceRestoreIssue } from "@/modules/workspace-sync/domain/workspace-session-restore.mjs";

export type CloudLocalAccessAction = "OPEN_SYNC" | "RESTORE_SAVED" | "CHOOSE_FOLDER";

export function resolveCloudLocalAccess(input?: {
  activeWorkspace?: boolean;
  rememberedWorkspace?: boolean;
  restoreIssueCode?: WorkspaceRestoreIssue["code"] | null;
}): CloudLocalAccessAction;
