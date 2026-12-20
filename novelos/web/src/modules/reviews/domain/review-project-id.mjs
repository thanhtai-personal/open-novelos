export function reviewCloudProjectId(remoteProjectId) {
  if (typeof remoteProjectId !== "string") return null;
  const normalized = remoteProjectId.trim();
  return normalized || null;
}
