export function shouldSyncStoryGraph({
  direction,
  localSaveSourceRefs,
  includeStoryGraph = false,
  hasConflicts = false,
  hasPartial = false,
}) {
  if (direction !== "LOCAL_TO_CLOUD") return false;
  if (includeStoryGraph) return true;
  if (localSaveSourceRefs) return false;
  return !hasConflicts && !hasPartial;
}
