export function shouldTrackManualDirtySource(sourceRef) {
  const path = String(sourceRef ?? "").replaceAll("\\", "/").replace(/^\.\//u, "");
  return !/^manuscript\/(?:raw|drafts|ready)\//iu.test(path);
}

export function createDirtySourceVersion({
  sourceRef,
  syncId = null,
  baselineContent = null,
  currentContent,
  markedAt = new Date().toISOString(),
}) {
  return {
    schemaVersion: 1,
    sourceRef: String(sourceRef ?? "").replaceAll("\\", "/"),
    syncId,
    baselineContent,
    currentContent: String(currentContent ?? ""),
    markedAt,
    status: "DIRTY",
  };
}

export function updateDirtySourceVersionCurrent(existing, currentContent, markedAt = new Date().toISOString()) {
  return {
    ...existing,
    currentContent: String(currentContent ?? ""),
    markedAt,
    status: "DIRTY",
  };
}

export function shouldClearDirtySourceAfterAiSync({
  dirty,
  consumedCurrentContent,
  currentSourceContent,
  syncedCloudContent,
  cloudSaveConfirmed,
}) {
  return cloudSaveConfirmed === true
    && dirty?.status === "DIRTY"
    && dirty.currentContent === String(consumedCurrentContent ?? "")
    && typeof currentSourceContent === "string"
    && currentSourceContent === syncedCloudContent;
}

export function shouldClearDirtySourceAfterAuthorResolution(resolutionStatus) {
  return resolutionStatus === "RESOLVED";
}
