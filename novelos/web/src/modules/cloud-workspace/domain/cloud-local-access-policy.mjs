export function resolveCloudLocalAccess({
  activeWorkspace = false,
  rememberedWorkspace = false,
  restoreIssueCode = null,
} = {}) {
  if (activeWorkspace) return "OPEN_SYNC";
  if (rememberedWorkspace && restoreIssueCode !== "HANDLE_MISSING") {
    return "RESTORE_SAVED";
  }
  return "CHOOSE_FOLDER";
}
